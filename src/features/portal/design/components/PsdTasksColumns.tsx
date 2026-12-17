import { useDesignTaskAccess } from '../useDesignTaskAccess'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  HourglassOutlined,
  RollbackOutlined,
  SolutionOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import type { MenuProps, TableColumnsType } from 'antd'
import { Button, Select, Space, Tooltip, Typography } from 'antd'
import { PsdTaskHistory } from './PsdTaskHistory'
import { DesignTaskProductImage } from './DesignTaskProductImage'
import { getStatusTagTone } from '../constants/designTaskStatus'
import { STATUS_TABS } from '../constants/psdTasksConstants'

import { downloadMediaAsset } from '@/shared/media'
import {
  DATA_COLORS,
  EmployeeIdentity,
  ProductInfoCell,
  ShopSellerCell,
  StatusPill,
  StatusTag,
  TableRowActions,
  useFeedbackToast,
} from '@/shared/ui'
import {
  type DesignTaskRow,
  type DesignTaskPriority,
  getTaskSellerIdentity,
} from '../api/designApi'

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
}: UsePsdTasksColumnsOptions): TableColumnsType<DesignTaskRow> {
  const { t } = useTranslation()
  const can = useDesignTaskAccess()
  const toast = useFeedbackToast()

  return useMemo<TableColumnsType<DesignTaskRow>>(() => {
    const baseColumns: TableColumnsType<DesignTaskRow> = [
      {
        title: t('portal.design.product'),
        key: 'product',
        width: 220,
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

          const asinType =
            record.asinType ||
            record.asin_type ||
            record.listing?.asinType ||
            record.listing?.asin_type ||
            'NORMAL'
          return (
            <ProductInfoCell
              image={
                <DesignTaskProductImage task={record} alt={record.listing?.title || record.title} />
              }
              title={
                url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('portal.design.openListing', { identifier })}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {identifier}
                  </a>
                ) : (
                  '-'
                )
              }
              details={t(`portal.catalog.designTypes.${asinType.toUpperCase()}`, {
                defaultValue: asinType,
              })}
            />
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
        width: 170,
        render: (_, record) => {
          const statusTab = STATUS_TABS.find(
            (tab) => tab.status && (tab.status === record.status || tab.key === record.status),
          )
          const label = statusTab
            ? t(statusTab.titleKey)
            : t(`portal.design.statuses.${record.status}`, { defaultValue: record.status || '-' })
          const isAvailable =
            record.listing?.psdStatus === 'Available' ||
            record.listing?.psdStatus === 'PRESENT' ||
            record.status === 'APPROVED'
          return (
            <Space orientation="vertical" size={2}>
              <Space size={4}>
                <StatusTag status={getStatusTagTone(statusTab?.status ?? record.status)}>
                  {label}
                </StatusTag>
                <PsdTaskHistory taskId={record.id} />
              </Space>
              <Typography.Text type={isAvailable ? 'success' : 'secondary'}>
                {t(isAvailable ? 'portal.design.psdAvailable' : 'portal.design.psdUnavailable')}
              </Typography.Text>
            </Space>
          )
        },
      },
      {
        title: t('portal.design.assignedTo'),
        key: 'assignedDesigner',
        width: 170,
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
              {can(record, 'DESIGN:ASSIGN', canWrite) && record.status === 'ASSIGNED' ? (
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
        width: 120,
        align: 'center',
        render: (priority: DesignTaskPriority, record) => {
          const priorityKey = (priority || 'NORMAL').toUpperCase()
          const label = t(`portal.design.priorities.${priorityKey}`, { defaultValue: priority })
          if (
            ['REQUESTED', 'OPEN', 'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED'].includes(
              record.status,
            ) &&
            can(record, 'DESIGN:UPDATE_PRIORITY', canReprioritize)
          ) {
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
        title: t('portal.design.shopSeller'),
        key: 'shopSeller',
        width: 190,
        render: (_, record) => (
          <ShopSellerCell shop={record.shop?.name} seller={getTaskSellerIdentity(record)} />
        ),
      },
    ]

    if (activeTabKey !== 'all') {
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
      width: 150,
      align: 'center',
      render: (_, record) => {
        const latestAsset = record.latestSubmission?.assets?.[0]
        const approvedId = record.approvedAssetId || record.latestSubmission?.approvedAssetId
        const isAssignedDesigner = String(record.assignedDesignerId) === String(currentAccountId)
        const replace = can(record, 'DESIGN:REPLACE_PSD', canWrite)
        const canSubmitTask = can(record, 'DESIGN:SUBMIT', canWork) && isAssignedDesigner
        const downloadAsset =
          record.status === 'APPROVED'
            ? record.latestSubmission?.assets?.find((asset) => asset.id === approvedId)
            : canWork
              ? latestAsset
              : null

        const reviewing =
          (can(record, 'DESIGN:APPROVE', canReview) || can(record, 'DESIGN:REJECT', canReview)) &&
          record.status === 'SUBMITTED'
        const canUpload =
          can(record, 'DESIGN:UPLOAD_ASSET', true) &&
          ((replace && record.status !== 'CANCELLED') ||
            (canSubmitTask && ['IN_PROGRESS', 'REJECTED'].includes(record.status)))
        const more: MenuProps['items'] = []
        if (reviewing && canUpload) {
          more.push({
            key: 'replace',
            label: t('portal.design.directPsdUpload'),
            icon: <UploadOutlined aria-hidden />,
            onClick: () => onOpenUploadModal(record.id),
          })
        }
        if (can(record, 'DESIGN:DELETE', canWrite) && !approvedId && record.status !== 'APPROVED') {
          more.push({
            key: 'delete',
            label: t('portal.design.psdDialogs.deleteTitle'),
            icon: <DeleteOutlined aria-hidden />,
            danger: true,
            onClick: () => onOpenDeleteModal(record.id),
          })
        }
        return (
          <TableRowActions more={more}>
            {canUpload && !reviewing ? (
              <Tooltip
                title={t(
                  replace ? 'portal.design.directPsdUpload' : 'portal.design.finishedPsdUpload',
                )}
              >
                <Button
                  size="small"
                  aria-label={t(
                    replace ? 'portal.design.directPsdUpload' : 'portal.design.psdFile',
                  )}
                  icon={<UploadOutlined />}
                  onClick={() => onOpenUploadModal(record.id)}
                />
              </Tooltip>
            ) : null}

            {/* Download button */}
            {can(record, 'MEDIA:DOWNLOAD', true) ? (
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
            ) : null}

            {/* Requested: Assign */}
            {can(record, 'DESIGN:ASSIGN', canWrite) && record.status === 'REQUESTED' ? (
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
            {can(record, 'DESIGN:START', canWork) &&
            isAssignedDesigner &&
            record.status === 'ASSIGNED' ? (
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
            {reviewing && can(record, 'DESIGN:APPROVE', canReview) ? (
              <Tooltip title={t('portal.design.approve')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.approve')}
                  icon={<CheckCircleOutlined style={{ color: DATA_COLORS.success }} />}
                  disabled={!latestAsset?.id}
                  onClick={() => {
                    if (latestAsset?.id)
                      onApproveTask({ taskId: record.id, assetId: latestAsset.id })
                  }}
                  loading={approvingTaskId === record.id}
                />
              </Tooltip>
            ) : null}
            {reviewing && can(record, 'DESIGN:REJECT', canReview) ? (
              <Tooltip title={t('portal.design.reject')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.reject')}
                  icon={<RollbackOutlined style={{ color: DATA_COLORS.cancelled }} />}
                  onClick={() => onOpenRejectModal(record.id)}
                />
              </Tooltip>
            ) : null}

            {can(record, 'DESIGN:REOPEN', canWrite || canReview) && record.status === 'APPROVED' ? (
              <Tooltip title={t('portal.design.reopenForRevision')}>
                <Button
                  size="small"
                  aria-label={t('portal.design.reopenForRevision')}
                  icon={<RollbackOutlined />}
                  onClick={() => onOpenReopenModal(record.id)}
                />
              </Tooltip>
            ) : null}
          </TableRowActions>
        )
      },
    })

    return baseColumns
  }, [
    activeTabKey,
    can,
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
    onOpenUploadModal,
    onStartTask,
    salesChannelCode,
    t,
    toast,
  ])
}
