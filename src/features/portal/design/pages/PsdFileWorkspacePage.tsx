import { useActionAccess } from '@/shared/auth/permissions'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  DownloadOutlined,
  EyeOutlined,
  FileOutlined,
  FileZipOutlined,
  FolderOpenOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { Button, Select, Space, Tooltip, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { downloadMediaAsset } from '@/shared/media'
import {
  DateRangePicker,
  EmployeeIdentity,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  MetricCard,
  ProductInfoCell,
  SearchInput,
  StatusTag,
  TableRowActions,
  useBatchSearch,
  useDebouncedValue,
  useFeedbackToast,
  ZoomableImage,
} from '@/shared/ui'

import {
  downloadDesignFilesCsv,
  type DesignFileListParams,
  listDesignFiles,
  listPsdFiles,
  type PsdFileListItem,
} from '../api/designApi'
import { designKeys } from '../api/designKeys'
import { getStatusTagTone } from '../constants/designTaskStatus'
import { useDesignAssigneesQuery } from '../hooks'
import styles from './PsdFileWorkspacePage.module.scss'

function formatEnumLabel(val?: string | null): string {
  if (!val) return ''
  return val
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return ''
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

function getFileExtension(filename?: string | null): string {
  if (!filename) return ''
  const parts = filename.split('.')
  return parts.length > 1 ? parts.pop()!.toUpperCase() : ''
}

function renderFileThumbnail(asset: NonNullable<PsdFileListItem['asset']>, fallback: string) {
  if (
    asset.downloadUrl &&
    asset.mimeType?.startsWith('image/') &&
    !asset.mimeType.includes('photoshop')
  ) {
    return (
      <ZoomableImage
        alt={asset.originalFilename ?? fallback}
        downloadUrl={asset.downloadUrl}
        width={36}
        height={36}
        style={{ borderRadius: 6, objectFit: 'cover' }}
      />
    )
  }

  const ext = getFileExtension(asset.originalFilename)
  const isArchive = ['RAR', 'ZIP', '7Z', 'TAR', 'GZ'].includes(ext)
  const isPsd = ext === 'PSD'

  return (
    <div className={styles.thumbnail} data-file={isArchive ? 'archive' : isPsd ? 'psd' : undefined}>
      {isArchive ? <FileZipOutlined /> : <FileOutlined />}
      {ext && <span>{ext.slice(0, 4)}</span>}
    </div>
  )
}

export function PsdFileWorkspacePage() {
  const can = useActionAccess()
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 300)
  const debouncedSearch = search ? debounced : ''
  const [role, setRole] = useState<'REFERENCE' | 'SUBMISSION' | 'APPROVED'>()
  const [designerId, setDesignerId] = useState<string>()
  const [submitterId, setSubmitterId] = useState<string>()
  const [salesChannelCode, setSalesChannelCode] = useState<'AMAZON' | 'ETSY'>()
  const [taskStatus, setTaskStatus] = useState<string>()
  const [taskType, setTaskType] = useState<DesignFileListParams['taskType']>()
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const onSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }
  const batch = useBatchSearch({
    search: search && debouncedSearch,
    onSearchChange,
    fields: ['sku', 'asin', 'listingId'],
  })

  const canListFiles = can('DESIGN:LIST_FILES', true)
  const canListPsd = can('DESIGN:LIST_PSD', false)
  const selectedType = canListFiles ? taskType : 'PSD_TEMPLATE'
  const usePsdEndpoint = canListPsd && selectedType === 'PSD_TEMPLATE'
  const filters = {
    ...batch.params,
    search: batch.params.batchSearch || !search ? undefined : debouncedSearch || undefined,
    role,
    designerId,
    submitterId,
    salesChannelCode,
    taskStatus,
    ...(batch.allTime ? {} : dates),
  }
  const params = { ...filters, page, limit: pageSize }
  const allFileParams = { ...params, taskType: selectedType }
  const searching = search !== debouncedSearch
  const files = useQuery({
    queryKey: usePsdEndpoint ? designKeys.psdFiles(params) : designKeys.files(allFileParams),
    enabled: (canListFiles || canListPsd) && !searching,
    queryFn: ({ signal }) =>
      usePsdEndpoint ? listPsdFiles(params) : listDesignFiles(allFileParams, signal),
    placeholderData: canListFiles ? keepPreviousData : undefined,
    staleTime: 20_000,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const canDownload = can('MEDIA:DOWNLOAD', true)
  const canListAssignees = can('DESIGN:LIST_ASSIGNEES', true)
  const assignees = useDesignAssigneesQuery({ enabled: canListAssignees })

  const exportFiles = useMutation({
    mutationFn: downloadDesignFilesCsv,
    onError: () => toast('error', t('common.downloadFailed')),
  })
  const roleCounts = files.data?.byRole
  const loading = files.isPending || files.isPlaceholderData || searching
  const totalFiles = roleCounts
    ? Object.values(roleCounts).reduce((sum, count) => sum + count, 0)
    : (files.data?.total ?? 0)
  const tooManyFiles = (files.data?.total ?? 0) > 5000

  const roleOptions = useMemo(
    () =>
      ['REFERENCE', 'SUBMISSION', 'APPROVED'].map((value) => ({
        value,
        label: t(`portal.design.psdRoles.${value}`, { defaultValue: formatEnumLabel(value) }),
      })),
    [t],
  )

  const designerOptions = useMemo(
    () =>
      (assignees.data ?? []).map((item) => ({
        value: item.id,
        label: item.fullName ?? item.name ?? item.id,
      })),
    [assignees.data],
  )

  const taskStatusOptions = useMemo(
    () =>
      [
        'REQUESTED',
        'OPEN',
        'ASSIGNED',
        'IN_PROGRESS',
        'SUBMITTED',
        'APPROVED',
        'REJECTED',
        'CANCELLED',
      ].map((value) => ({
        value,
        label: t(`portal.design.statuses.${value}`, { defaultValue: formatEnumLabel(value) }),
      })),
    [t],
  )

  const handleResetFilters = () => {
    batch.clear()
    setSearch('')
    setRole(undefined)
    setDesignerId(undefined)
    setSubmitterId(undefined)
    setSalesChannelCode(undefined)
    setTaskStatus(undefined)
    setTaskType(undefined)
    setDates(undefined)
    setPage(1)
  }

  const columns: TableColumnsType<PsdFileListItem> = useMemo(
    () => [
      {
        title: t('portal.design.designFile'),
        key: 'asset',
        width: 300,
        render: (_, { asset, role, submission }) => {
          const filename = asset?.originalFilename ?? t('media.unknownFile')
          const details = [
            t(`portal.design.psdRoles.${role}`, { defaultValue: formatEnumLabel(role) }),
            submission.version != null && `v${submission.version}`,
            formatFileSize(asset?.size),
          ]
            .filter(Boolean)
            .join(' · ')
          return (
            <ProductInfoCell
              image={canDownload && asset && renderFileThumbnail(asset, filename)}
              title={filename}
              details={details}
            />
          )
        },
      },
      {
        title: t('portal.design.sku', { defaultValue: 'SKU' }),
        dataIndex: 'listing',
        key: 'listing',
        width: 182,
        render: (value: PsdFileListItem['listing'], { task }) => (
          <Space orientation="vertical" size={1} style={{ width: '100%' }}>
            <Typography.Text
              strong
              copyable={value.code ? { text: value.code } : false}
              style={{ fontSize: 13 }}
            >
              {value.code ?? '-'}
            </Typography.Text>
            {value.salesChannelCode ? (
              <Typography.Text type="secondary">
                {value.salesChannelCode === 'AMAZON'
                  ? t('legacyMenu.amazon')
                  : value.salesChannelCode === 'ETSY'
                    ? t('legacyMenu.etsy')
                    : value.salesChannelCode}
              </Typography.Text>
            ) : null}
            {value.title || task.title ? (
              <Typography.Text
                type="secondary"
                ellipsis={{ tooltip: value.title || task.title }}
                style={{ fontSize: 11, display: 'block', maxWidth: 170 }}
              >
                {value.title || task.title}
              </Typography.Text>
            ) : null}
          </Space>
        ),
      },
      {
        title: t('portal.design.taskStatus', { defaultValue: 'Task status' }),
        dataIndex: 'task',
        key: 'task',
        width: 140,
        align: 'center',
        render: (value: PsdFileListItem['task']) => {
          const label = t(`portal.design.statuses.${value.status}`, {
            defaultValue: formatEnumLabel(value.status),
          })
          return (
            <Space orientation="vertical" size={2}>
              <StatusTag status={getStatusTagTone(value.status)}>{label}</StatusTag>
              <Typography.Text type="secondary">
                {t(`portal.design.taskTypes.${value.taskType}`)}
              </Typography.Text>
            </Space>
          )
        },
      },
      {
        title: t('portal.design.designer', { defaultValue: 'Designer' }),
        dataIndex: 'designer',
        key: 'designer',
        width: 145,
        render: (value) => {
          const assignee = (assignees.data ?? []).find(({ id }) => id === value.id)
          const name =
            value.name ?? assignee?.fullName ?? assignee?.name ?? t('portal.design.unassigned')
          return (
            <EmployeeIdentity
              size="small"
              mode="code"
              name={name}
              employeeCode={
                (assignee as { employeeCode?: string | null } | undefined)?.employeeCode
              }
              avatarUrl={assignee?.avatarUrl}
            />
          )
        },
      },
      {
        title: t('portal.design.submittedBy'),
        key: 'submitter',
        width: 190,
        render: (_, { submission, linkedAt }) => (
          <ProductInfoCell
            title={submission.submitter?.name || submission.submitter?.id || '—'}
            details={
              <FormattedDateTime value={linkedAt || submission.submittedAt} showRelative={false} />
            }
          />
        ),
      },
      {
        title: t('portal.design.actions', { defaultValue: 'Actions' }),
        key: 'actions',
        width: 100,
        align: 'center',
        fixed: 'right',
        render: (_, record) => {
          const asset = record.asset
          return canDownload && asset?.downloadUrl ? (
            <TableRowActions>
              <Tooltip title={t('portal.design.open', { defaultValue: 'Open in new tab' })}>
                <Button
                  type="text"
                  size="small"
                  icon={<EyeOutlined />}
                  onClick={() => window.open(asset.downloadUrl!, '_blank', 'noopener,noreferrer')}
                  aria-label={`${t('portal.design.open')} ${asset.originalFilename ?? t('media.unknownFile')}`}
                />
              </Tooltip>
              <Tooltip title={t('portal.design.download', { defaultValue: 'Download' })}>
                <Button
                  type="text"
                  size="small"
                  icon={<DownloadOutlined />}
                  onClick={() =>
                    void downloadMediaAsset(
                      asset.downloadUrl!,
                      asset.originalFilename ?? undefined,
                    ).catch(() => toast('error', t('common.downloadFailed')))
                  }
                  aria-label={`${t('portal.design.download')} ${asset.originalFilename ?? t('media.unknownFile')}`}
                />
              </Tooltip>
            </TableRowActions>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              -
            </Typography.Text>
          )
        },
      },
    ],
    [assignees.data, canDownload, t, toast],
  )

  return (
    <section className={styles.page}>
      <WorkspaceRefresh
        queries={canListAssignees ? [files, assignees] : [files]}
        disabled={searching}
      />
      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<FileOutlined />}
          variant="primary"
          label={t('portal.design.totalFiles')}
          value={files.isError ? '—' : totalFiles}
          loading={loading}
          onClick={() => {
            setRole(undefined)
            setPage(1)
          }}
          className={!role ? styles.metricCardActive : undefined}
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          variant="success"
          label={t('portal.design.approvedFiles', { defaultValue: 'Approved Files' })}
          value={files.isError ? '—' : (roleCounts?.APPROVED ?? 0)}
          loading={loading}
          onClick={() => {
            setRole(role === 'APPROVED' ? undefined : 'APPROVED')
            setPage(1)
          }}
          className={role === 'APPROVED' ? styles.metricCardActive : undefined}
        />
        <MetricCard
          icon={<UploadOutlined />}
          variant="info"
          label={t('portal.design.submissionFiles', { defaultValue: 'Submissions' })}
          value={files.isError ? '—' : (roleCounts?.SUBMISSION ?? 0)}
          loading={loading}
          onClick={() => {
            setRole(role === 'SUBMISSION' ? undefined : 'SUBMISSION')
            setPage(1)
          }}
          className={role === 'SUBMISSION' ? styles.metricCardActive : undefined}
        />
        <MetricCard
          icon={<FolderOpenOutlined />}
          variant="warning"
          label={t('portal.design.referenceFiles', { defaultValue: 'Reference Files' })}
          value={files.isError ? '—' : (roleCounts?.REFERENCE ?? 0)}
          loading={loading}
          onClick={() => {
            setRole(role === 'REFERENCE' ? undefined : 'REFERENCE')
            setPage(1)
          }}
          className={role === 'REFERENCE' ? styles.metricCardActive : undefined}
        />
      </div>

      {canListAssignees && assignees.isError && (
        <FeedbackAlert
          type="warning"
          title={t('portal.design.assigneesLoadFailed')}
          action={
            <Button type="link" onClick={() => void assignees.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      )}
      <FilterBar
        label={t('portal.design.filters')}
        contentClassName={styles.filters}
        actions={
          <>
            <Button
              icon={<CloseCircleOutlined aria-hidden />}
              onClick={handleResetFilters}
              type="text"
            >
              {t('portal.design.clearFilters')}
            </Button>
            <Tooltip title={tooManyFiles ? t('common.exportFileRowLimit') : undefined}>
              <span>
                <Button
                  icon={<DownloadOutlined aria-hidden />}
                  loading={exportFiles.isPending}
                  disabled={
                    !canListFiles ||
                    !can('DESIGN:EXPORT_FILES', true) ||
                    tooManyFiles ||
                    files.isError ||
                    files.isFetching ||
                    loading
                  }
                  onClick={() => exportFiles.mutate({ ...filters, taskType: selectedType })}
                >
                  {t('portal.design.exportCsv')}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      >
        <SearchInput
          delay={0}
          aria-label={t('portal.design.searchFileOrSku')}
          maxLength={80}
          placeholder={t('portal.design.searchFileOrSku', {
            defaultValue: 'Search file or SKU...',
          })}
          value={search}
          batch={batch}
          batchMatched={files.isPlaceholderData ? undefined : files.data?.batchMatched}
          onSearchChange={onSearchChange}
        />
        <Select
          allowClear
          className={styles.roleFilter}
          aria-label={t('portal.design.allRoles')}
          placeholder={t('portal.design.allRoles', { defaultValue: 'All roles' })}
          value={role}
          onChange={(value) => {
            setRole(value)
            setPage(1)
          }}
          options={roleOptions}
        />
        {canListAssignees && (
          <Select
            allowClear
            className={styles.designerFilter}
            aria-label={t('portal.design.allDesigners')}
            placeholder={t('portal.design.allDesigners', { defaultValue: 'All designers' })}
            value={designerId}
            onChange={(value) => {
              setDesignerId(value)
              setPage(1)
            }}
            loading={assignees.isFetching}
            options={designerOptions}
            showSearch={{ optionFilterProp: 'label' }}
          />
        )}
        <Select
          allowClear
          className={styles.designerFilter}
          aria-label={t('portal.design.submittedBy')}
          placeholder={t('portal.design.submittedBy')}
          value={submitterId}
          onChange={(value) => {
            setSubmitterId(value)
            setPage(1)
          }}
          options={files.data?.submitters?.map(({ id, name }) => ({
            value: id,
            label: name || id,
          }))}
          showSearch={{ optionFilterProp: 'label' }}
        />
        <Select
          allowClear
          className={styles.roleFilter}
          aria-label={t('portal.production.salesChannel')}
          placeholder={t('portal.production.allChannels')}
          value={salesChannelCode}
          options={[
            { value: 'AMAZON', label: t('legacyMenu.amazon') },
            { value: 'ETSY', label: t('legacyMenu.etsy') },
          ]}
          onChange={(value) => {
            setSalesChannelCode(value)
            setPage(1)
          }}
        />
        <Select
          allowClear
          className={styles.statusFilter}
          aria-label={t('portal.design.allTaskStatuses')}
          placeholder={t('portal.design.allTaskStatuses', {
            defaultValue: 'All task statuses',
          })}
          value={taskStatus}
          onChange={(value) => {
            setTaskStatus(value)
            setPage(1)
          }}
          options={taskStatusOptions}
        />
        <Select
          allowClear
          className={styles.statusFilter}
          aria-label={t('portal.design.fileTaskType')}
          placeholder={t('portal.design.fileTaskType')}
          disabled={!canListFiles}
          value={selectedType}
          onChange={(value) => {
            setTaskType(value)
            setPage(1)
          }}
          options={(['PSD_TEMPLATE', 'IDEA', 'MOCKUP', 'PNG_ASSET', 'CLONE'] as const).map(
            (value) => ({
              value,
              label: t(`portal.design.taskTypes.${value}`),
            }),
          )}
        />
        <DateRangePicker
          timeZone={timeZone}
          aria-label={t('foundation.controls.dateRange')}
          style={{ maxWidth: 'none' }}
          className={styles.dateFilter}
          value={batch.allTime ? {} : dates}
          onChange={(value) => {
            batch.selectDate()
            setDates(value)
            setPage(1)
          }}
        />
      </FilterBar>
      <div className={styles.tableArea}>
        <CoreDataTable
          feedback={{ control: batch, query: files }}
          fillViewport
          rowKey="rowKey"
          columns={columns}
          dataSource={files.data?.items ?? []}
          loading={loading}
          error={
            files.isError ? (
              <FeedbackAlert
                type="error"
                title={t('portal.design.filesLoadFailed')}
                action={
                  <Button type="link" onClick={() => void files.refetch()}>
                    {t('common.retry')}
                  </Button>
                }
              />
            ) : undefined
          }
          emptyText={t('portal.design.filesEmpty')}
          pagination={
            files.isError
              ? false
              : {
                  current: page,
                  pageSize,
                  total: files.data?.total,
                  showSizeChanger: true,
                  pageSizeOptions: ['10', '20', '50', '100'],
                  onChange: (p, ps) => {
                    setPage(ps === pageSize ? p : 1)
                    setPageSize(ps)
                  },
                }
          }
        />
      </div>
    </section>
  )
}
