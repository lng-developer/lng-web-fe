import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  HourglassOutlined,
  PlayCircleOutlined,
  RollbackOutlined,
  SolutionOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Button, Select, Space, Tooltip, Typography } from 'antd'
import { PsdTaskHistory } from './PsdTaskHistory'
import { PsdTaskProductImage } from './PsdTaskProductImage'
import { STATUS_TABS } from '../constants/psdTasksConstants'

import { downloadMediaAsset } from '@/shared/media'
import { DATA_COLORS, EmployeeIdentity, StatusPill, useFeedbackToast } from '@/shared/ui'
import {
  type DesignTask,
  type DesignTaskPriority,
  formatTaskSeller,
  getTaskSellerIdentity,
} from '../api/designApi'

function getStatusColor(status?: string) {
  switch (status) {
    case 'NEW':
    case 'SUBMITTED':
    case 'APPROVED':
      return DATA_COLORS.success
    case 'REQUESTED':
    case 'ASSIGNED':
    case 'IN_PROGRESS':
      return DATA_COLORS.process
    case 'REJECTED':
      return DATA_COLORS.cancelled
    default:
      return DATA_COLORS.default
  }
}

const PSD_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const

function getPriorityColor(priority: string) {
  switch (priority) {
    case 'LOW':
      return DATA_COLORS.yellow
    case 'NORMAL':
    case 'HIGH':
      return DATA_COLORS.process
    case 'URGENT':
    case 'EXTREMELY':
      return DATA_COLORS.purple
    case 'EASY':
      return DATA_COLORS.success
    case 'HARD':
      return DATA_COLORS.pink
    default:
      return DATA_COLORS.default
  }
}

export interface UsePsdTasksColumnsOptions {
  activeTabKey: string
  salesChannelCode?: 'AMAZON' | 'ETSY'
  currentAccountId: string
  canWrite: boolean
  canWork: boolean
  canReview: boolean
  canReprioritize: boolean
  onOpenUploadModal: (taskId: string) => void
  onOpenRequestModal: (taskId: string) => void
  onOpenAssignModal: (taskId: string, currentDesignerId?: string) => void
  onStartTask: (taskId: string) => void
  startingTaskId?: string
  onApproveTask: (input: { taskId: string; assetId: string }) => void
  approvingTaskId?: string
  onOpenRejectModal: (taskId: string) => void
  onOpenReopenModal: (taskId: string) => void
  onOpenDeleteModal: (taskId: string) => void
  onChangePriority: (input: { taskId: string; priority: DesignTaskPriority }) => void
  changingPriorityTaskId?: string
}

export function usePsdTasksColumns({
  activeTabKey,
  salesChannelCode,
  currentAccountId,
  canWrite,
  canWork,
  canReview,
  canReprioritize,
  onOpenUploadModal,
  onOpenRequestModal,
  onOpenAssignModal,
  onStartTask,
  startingTaskId,
  onApproveTask,
  approvingTaskId,
  onOpenRejectModal,
  onOpenReopenModal,
  onOpenDeleteModal,
  onChangePriority,
  changingPriorityTaskId,
}: UsePsdTasksColumnsOptions): TableColumnsType<DesignTask> {
  const { t } = useTranslation()
  const toast = useFeedbackToast()

  return useMemo<TableColumnsType<DesignTask>>(() => {
    const baseColumns: TableColumnsType<DesignTask> = [
      {
        title: t('portal.design.productImage'),
        key: 'image',
        width: 120,
        align: 'center',
        render: (_, record) => {
          const candidates = [
            record.image,
            record.imageUrl,
            record.thumbnailAsset?.downloadUrl,
            record.listing?.productImageUrl,
            record.listing?.productImageFallbackUrl,
            record.latestSubmission?.assets?.find((asset) => asset.mimeType?.startsWith('image/'))
              ?.downloadUrl,
          ]
          const sources = [...new Set(candidates.filter((url): url is string => Boolean(url)))]
          return (
            <PsdTaskProductImage
              key={sources.join('\n')}
              sources={sources}
              alt={record.listing?.title || record.title || t('portal.design.productImage')}
            />
          )
        },
      },
      {
        title:
          salesChannelCode === 'ETSY'
            ? t('portal.design.listingId')
            : salesChannelCode === 'AMAZON'
              ? t('portal.design.asin')
              : `${t('portal.design.asin')} / ${t('portal.design.listingId')}`,
        key: 'asin',
        width: 130,
        align: 'center',
        render: (_, record) => {
          const rawChannel = String(
            record.listing?.salesChannelCode || salesChannelCode || '',
          ).toUpperCase()
          const isEtsy =
            rawChannel === 'ETSY' || Boolean(record.listing?.etsyListingId && !record.listing?.asin)
          const identifier = isEtsy
            ? record.listing?.etsyListingId ||
              record.listing?.asin ||
              (record as { asin?: string }).asin
            : record.listing?.asin ||
              (record as { asin?: string }).asin ||
              record.listing?.etsyListingId
          const url = identifier
            ? isEtsy
              ? `https://www.etsy.com/listing/${encodeURIComponent(identifier)}`
              : `https://www.amazon.com/dp/${encodeURIComponent(identifier)}`
            : null
          const pill = <StatusPill title={identifier || '-'} color={DATA_COLORS.pending} />

          return url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('portal.design.openListing', { identifier })}
              onClick={(event) => event.stopPropagation()}
              style={{ display: 'inline-flex', textDecoration: 'none' }}
            >
              {pill}
            </a>
          ) : (
            pill
          )
        },
      },
      {
        title: t('portal.design.scaleFileSummary.total'),
        key: 'scaleFileSummary',
        width: 140,
        align: 'center',
        render: (_, record) => {
          const summary = record.scaleFileSummary
          if (!summary) return '-'
          return (
            <Tooltip
              trigger={['hover', 'focus']}
              title={
                <div>
                  <div>
                    {t('portal.design.scaleFileSummary.scaled', {
                      count: summary.scaledFileCount,
                    })}
                  </div>
                  <div>
                    {t('portal.design.scaleFileSummary.pending', {
                      count: summary.pendingFileCount,
                    })}
                  </div>
                </div>
              }
            >
              <Button type="text" size="small">
                {summary.totalFileCount}
              </Button>
            </Tooltip>
          )
        },
      },
      {
        title: t('portal.design.statusTask'),
        key: 'status',
        width: 150,
        align: 'center',
        render: (_, record) => {
          const statusTab = STATUS_TABS.find(
            (tab) => tab.status && (tab.status === record.status || tab.key === record.status),
          )
          const label = statusTab
            ? t(statusTab.titleKey)
            : t(`portal.design.statuses.${record.status}`, { defaultValue: record.status || '-' })
          return (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <StatusPill title={label} color={getStatusColor(statusTab?.status)} />
              <PsdTaskHistory taskId={record.id} />
            </div>
          )
        },
      },
      {
        title: t('portal.design.assignedTo'),
        key: 'assignedDesigner',
        width: 150,
        render: (_, record) => {
          const assignedName =
            record.assignedDesigner?.fullName ||
            (record.assignedDesigner as { name?: string })?.name ||
            (record.assignedDesigner as { full_name?: string })?.full_name ||
            null
          return (
            <Space orientation="vertical" size={2}>
              {assignedName ? (
                <EmployeeIdentity
                  size="small"
                  mode="code"
                  name={assignedName}
                  employeeCode={
                    (record.assignedDesigner as { employeeCode?: string | null })?.employeeCode
                  }
                  avatarUrl={(record.assignedDesigner as { avatarUrl?: string | null })?.avatarUrl}
                />
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {t('portal.design.unassigned')}
                </Typography.Text>
              )}
              {canWrite && record.status === 'ASSIGNED' ? (
                <Button
                  size="small"
                  type="link"
                  onClick={() => {
                    onOpenAssignModal(record.id, record.assignedDesignerId || undefined)
                  }}
                >
                  {t('portal.design.reassignDesigner')}
                </Button>
              ) : null}
            </Space>
          )
        },
      },
      {
        title: t('common.priority'),
        dataIndex: 'priority',
        key: 'priority',
        width: 110,
        align: 'center',
        render: (priority: DesignTaskPriority, record) => {
          const priorityKey = (priority || 'NORMAL').toUpperCase()
          const label = t(`portal.design.priorities.${priorityKey}`, { defaultValue: priority })
          if (canReprioritize) {
            return (
              <Select
                aria-label={t('common.priority')}
                size="small"
                popupMatchSelectWidth={124}
                value={priority}
                loading={changingPriorityTaskId === record.id}
                onChange={(priority) => onChangePriority({ taskId: record.id, priority })}
                options={PSD_PRIORITIES.map((value) => ({
                  value,
                  label: t(`portal.design.priorities.${value}`),
                }))}
              />
            )
          }
          return <StatusPill title={label} color={getPriorityColor(priorityKey)} />
        },
      },
      {
        title: t('portal.design.psdStatus'),
        key: 'psdStatus',
        width: 130,
        align: 'center',
        render: (_, record) => {
          const isAvailable =
            record.listing?.psdStatus === 'Available' ||
            record.listing?.psdStatus === 'PRESENT' ||
            record.status === 'APPROVED'
          return (
            <StatusPill
              title={t(isAvailable ? 'portal.design.psdAvailable' : 'portal.design.psdUnavailable')}
              color={isAvailable ? DATA_COLORS.success : DATA_COLORS.cancelled}
            />
          )
        },
      },
      {
        title: t('portal.design.shop'),
        key: 'shop',
        width: 140,
        align: 'center',
        render: (_, record) => (
          <StatusPill title={record.shop?.name || '-'} color={DATA_COLORS.pending} />
        ),
      },
      {
        title: t('portal.design.seller'),
        key: 'seller',
        width: 160,
        align: 'center',
        render: (_, record) => {
          const seller = getTaskSellerIdentity(record)
          if (seller?.name || seller?.employeeCode) {
            return (
              <EmployeeIdentity
                size="small"
                mode="code"
                name={seller.name}
                employeeCode={seller.employeeCode}
                avatarUrl={seller.avatarUrl}
              />
            )
          }
          const sellerName = formatTaskSeller(record)
          return <StatusPill title={sellerName} color={DATA_COLORS.process} />
        },
      },
      {
        title: t('portal.design.asinType'),
        key: 'asinType',
        width: 120,
        align: 'center',
        render: (_, record) => {
          const asinType =
            record.asinType ||
            record.asin_type ||
            record.listing?.asinType ||
            record.listing?.asin_type ||
            'NORMAL'
          return (
            <StatusPill
              title={t(`portal.catalog.designTypes.${asinType.toUpperCase()}`, {
                defaultValue: asinType,
              })}
              color={DATA_COLORS.asin}
            />
          )
        },
      },
    ]

    if (activeTabKey !== 'all' && activeTabKey !== 'New') {
      baseColumns.push({
        title: t('common.note'),
        dataIndex: 'note',
        key: 'note',
        width: 180,
        align: 'left',
        render: (_, record) => (
          <Typography.Paragraph
            ellipsis={{ rows: 2, tooltip: record.latestSubmission?.note }}
            style={{ margin: 0 }}
          >
            {record.latestSubmission?.note || '-'}
          </Typography.Paragraph>
        ),
      })
    }

    baseColumns.push({
      title: t('common.actions'),
      key: 'actions',
      width: 180,
      align: 'center',
      render: (_, record) => {
        const latestAsset = record.latestSubmission?.assets?.[0]
        const approvedId = record.approvedAssetId || record.latestSubmission?.approvedAssetId
        const isAssignedDesigner = String(record.assignedDesignerId) === String(currentAccountId)
        const canSubmitTask = canWork && isAssignedDesigner
        const downloadAsset =
          record.status === 'APPROVED'
            ? record.latestSubmission?.assets?.find((asset) => asset.id === approvedId)
            : canWork
              ? latestAsset
              : null

        return (
          <Space size={4} wrap align="center" style={{ justifyContent: 'center' }}>
            {/* Upload button (not for QC Passed) */}
            {canSubmitTask && ['IN_PROGRESS', 'REJECTED'].includes(record.status) ? (
              <Tooltip title={t('portal.design.finishedPsdUpload')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.psdFile')}
                  icon={<UploadOutlined />}
                  onClick={() => onOpenUploadModal(record.id)}
                />
              </Tooltip>
            ) : null}

            {/* Download button */}
            <Tooltip title={t('common.download')}>
              <Button
                size="small"
                aria-label={t('common.download')}
                disabled={!downloadAsset?.downloadUrl}
                icon={<DownloadOutlined />}
                onClick={() => {
                  if (downloadAsset?.downloadUrl) {
                    void downloadMediaAsset(
                      downloadAsset.downloadUrl,
                      downloadAsset.originalFilename ?? undefined,
                    ).catch(() => toast('error', t('common.downloadFailed')))
                  }
                }}
              />
            </Tooltip>

            {/* New: Request upload */}
            {record.status === 'NEW' ? (
              <Tooltip title={t('portal.design.requestUpload')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.requestUpload')}
                  icon={<PlayCircleOutlined />}
                  onClick={() => onOpenRequestModal(record.id)}
                />
              </Tooltip>
            ) : null}

            {/* Requested: Assign */}
            {canWrite && record.status === 'REQUESTED' ? (
              <Tooltip title={t('portal.design.assignDesigner')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.assignDesigner')}
                  icon={<SolutionOutlined />}
                  onClick={() => {
                    onOpenAssignModal(record.id, record.assignedDesignerId || undefined)
                  }}
                />
              </Tooltip>
            ) : null}

            {/* Assigned: Start doing */}
            {canSubmitTask && record.status === 'ASSIGNED' ? (
              <Tooltip title={t('portal.design.start')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.start')}
                  icon={<HourglassOutlined />}
                  onClick={() => onStartTask(record.id)}
                  loading={startingTaskId === record.id}
                />
              </Tooltip>
            ) : null}

            {/* Uploaded / SUBMITTED: Pass & Reject */}
            {(canWrite || canReview) && record.status === 'SUBMITTED' ? (
              <>
                <Tooltip title={t('portal.design.approve')}>
                  <Button
                    size="small"
                    aria-label={t('portal.design.approve')}
                    icon={<CheckCircleOutlined style={{ color: DATA_COLORS.success }} />}
                    onClick={() =>
                      onApproveTask({ taskId: record.id, assetId: latestAsset?.id || '' })
                    }
                    loading={approvingTaskId === record.id}
                  />
                </Tooltip>
                <Tooltip title={t('portal.design.reject')}>
                  <Button
                    size="small"
                    aria-label={t('portal.design.reject')}
                    icon={<RollbackOutlined style={{ color: DATA_COLORS.cancelled }} />}
                    onClick={() => onOpenRejectModal(record.id)}
                  />
                </Tooltip>
              </>
            ) : null}

            {(canWrite || canReview) && record.status === 'APPROVED' ? (
              <Tooltip title={t('portal.design.reopenForRevision')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.reopenForRevision')}
                  icon={<RollbackOutlined />}
                  onClick={() => onOpenReopenModal(record.id)}
                />
              </Tooltip>
            ) : null}

            {/* Delete */}
            {canWrite ? (
              <Tooltip title={t('portal.design.psdDialogs.deleteTitle')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.psdDialogs.deleteTitle')}
                  icon={<DeleteOutlined style={{ color: DATA_COLORS.cancelled }} />}
                  onClick={() => onOpenDeleteModal(record.id)}
                />
              </Tooltip>
            ) : null}
          </Space>
        )
      },
    })

    return baseColumns
  }, [
    activeTabKey,
    canReprioritize,
    canReview,
    canWork,
    canWrite,
    currentAccountId,
    approvingTaskId,
    changingPriorityTaskId,
    startingTaskId,
    onApproveTask,
    onChangePriority,
    onOpenAssignModal,
    onOpenDeleteModal,
    onOpenRejectModal,
    onOpenReopenModal,
    onOpenRequestModal,
    onOpenUploadModal,
    onStartTask,
    salesChannelCode,
    t,
    toast,
  ])
}
