import { useActionAccess } from '@/shared/auth/permissions'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData } from 'react-router-dom'
import {
  CloseCircleOutlined,
  CopyOutlined,
  DownloadOutlined,
  FileOutlined,
  LinkOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { App, Button, Select, Tooltip } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { AuthenticatedMediaImage, downloadMediaAsset } from '@/shared/media'
import {
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  ProductInfoCell,
  SearchInput,
  useSearchDates,
  SectionCard,
  StatusTag,
  TableRowActions,
  useDebouncedValue,
} from '@/shared/ui'
import { copyText } from '@/shared/ui/copyText'

import {
  getMediaAssetUrl,
  type MediaAsset,
  type MediaAssetListParams,
  type MediaAssetStatus,
  type MediaMimeGroup,
} from '../api/mediaApi'
import { useMediaAssetsQuery, useUploadMediaAssetMutation } from '../hooks'
import { MediaAssetDetailModal } from './MediaAssetDetailModal'
import { MediaUploadModal } from './MediaUploadModal'

const MIME_GROUPS: MediaMimeGroup[] = ['IMAGE', 'DOCUMENT', 'ARCHIVE', 'OTHER']
const PROVIDERS = ['local', 'cloudinary'] as const
const RESOURCE_TYPES = ['image', 'video', 'raw'] as const
const OWNER_TYPES = [
  'ORDER_ITEM',
  'CUSTOMIZATION_PAYLOAD',
  'PRODUCTION_TASK',
  'EMPLOYEE_PROFILE',
] as const
const MEDIA_STATUSES: MediaAssetStatus[] = ['ACTIVE', 'DISCARDED']
const filterStyle = { flex: '1 1 150px', minWidth: 0 }
const formatSize = (size: number | null) =>
  size === null ? '-' : `${(size / 1024 / 1024).toFixed(2)} MB`

export function MediaWorkspacePage() {
  const can = useActionAccess()
  const canDownload = can('MEDIA:DOWNLOAD', true)
  const { t } = useTranslation()
  const { message } = App.useApp()
  const account = useRouteLoaderData('workspace') as CurrentAccount
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const q = search ? debouncedSearch : ''
  const [mimeGroup, setMimeGroup] = useState<MediaMimeGroup>()
  const [provider, setProvider] = useState<string>()
  const [resourceType, setResourceType] = useState<string>()
  const [ownerType, setOwnerType] = useState<string>()
  const [status, setStatus] = useState<MediaAssetStatus>()
  const { dates: calendarDates, setDates: setCalendarDates, timeZone } = useZonedDateRange(7)
  const { allTime, selectDate } = useSearchDates(Boolean(q.trim()))
  const dates = allTime ? undefined : calendarDates
  const setDates = (range?: Parameters<typeof setCalendarDates>[0]) => {
    selectDate()
    setCalendarDates(range)
  }
  const [selected, setSelected] = useState<MediaAsset | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)

  const params: MediaAssetListParams = useMemo(
    () => ({
      page,
      limit: pageSize,
      q: q || undefined,
      mimeGroup,
      provider,
      resourceType,
      ownerType,
      status,
      ...dates,
    }),
    [page, pageSize, q, mimeGroup, provider, resourceType, ownerType, status, dates],
  )

  const assets = useMediaAssetsQuery(params)
  const upload = useUploadMediaAssetMutation()

  const updateFilter = useCallback(
    <T,>(setter: (value: T) => void) =>
      (value: T) => {
        setter(value)
        setPage(1)
      },
    [setPage],
  )

  function resetFilters() {
    setSearch('')
    setMimeGroup(undefined)
    setProvider(undefined)
    setResourceType(undefined)
    setOwnerType(undefined)
    setStatus(undefined)
    setDates(undefined)
    setPage(1)
  }

  const columns = useMemo<TableColumnsType<MediaAsset>>(
    () => [
      {
        title: t('media.columns.file'),
        width: 310,
        render: (_, asset) => (
          <ProductInfoCell
            image={
              canDownload && asset.mimeType?.startsWith('image/') && asset.downloadUrl ? (
                <AuthenticatedMediaImage
                  alt={asset.originalFilename ?? ''}
                  downloadUrl={asset.downloadUrl}
                  width={40}
                  height={40}
                  style={{ objectFit: 'cover', borderRadius: 6 }}
                />
              ) : (
                <FileOutlined />
              )
            }
            title={asset.originalFilename ?? t('media.unknownFile')}
            details={[asset.mimeType, formatSize(asset.size)].filter(Boolean).join(' · ')}
          />
        ),
      },
      {
        title: t('media.columns.source'),
        width: 210,
        render: (_, asset) => (
          <ProductInfoCell
            title={[asset.provider, asset.resourceType].filter(Boolean).join(' · ') || '—'}
            details={asset.ownerType}
          />
        ),
      },
      {
        title: t('media.columns.createdAt'),
        dataIndex: 'createdAt',
        width: 160,
        render: (value) => <FormattedDateTime value={value} />,
      },
      {
        title: t('media.columns.status'),
        dataIndex: 'status',
        width: 110,
        render: (value) => (
          <StatusTag status={value === 'ACTIVE' ? 'operational' : 'cancelled'}>
            {t(`media.statuses.${value}`, { defaultValue: value })}
          </StatusTag>
        ),
      },
      {
        title: t('media.columns.actions'),
        width: 120,
        align: 'center',
        fixed: 'right',
        render: (_, asset) => {
          const url = canDownload && getMediaAssetUrl(asset)
          return (
            <TableRowActions>
              {url && (
                <Tooltip title={t('media.actions.copyLink')}>
                  <Button
                    size="small"
                    type="text"
                    icon={<CopyOutlined />}
                    aria-label={t('media.actions.copyLink')}
                    onClick={async () => {
                      if (await copyText(url)) void message.success(t('media.actions.copiedLink'))
                      else void message.error(t('common.copyFailed'))
                    }}
                  />
                </Tooltip>
              )}
              {url && (
                <Tooltip title={t('media.actions.openLink')}>
                  <Button
                    aria-label={t('media.actions.openLink')}
                    type="text"
                    size="small"
                    icon={<LinkOutlined />}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  />
                </Tooltip>
              )}
              {canDownload && asset.downloadUrl && (
                <Tooltip title={t('media.actions.download')}>
                  <Button
                    aria-label={t('media.actions.download')}
                    type="text"
                    size="small"
                    icon={<DownloadOutlined />}
                    onClick={() => {
                      void downloadMediaAsset(
                        asset.downloadUrl!,
                        asset.originalFilename ?? undefined,
                      ).catch(() => message.error(t('common.downloadFailed')))
                    }}
                  />
                </Tooltip>
              )}
            </TableRowActions>
          )
        },
      },
    ],
    [canDownload, message, t],
  )
  return (
    <>
      <WorkspaceRefresh queries={[assets]} disabled={search !== q} />
      <SectionCard>
        <CoreDataTable
          fillViewport
          rowKey="id"
          columns={columns}
          dataSource={assets.data?.items ?? []}
          loading={assets.isLoading}
          error={
            assets.isError ? (
              <FeedbackAlert
                type="error"
                title={t('media.loadError')}
                action={
                  <Button type="link" onClick={() => void assets.refetch()}>
                    {t('media.actions.retry')}
                  </Button>
                }
              />
            ) : undefined
          }
          emptyText={t('media.empty')}
          onRow={(asset) => ({ onClick: () => setSelected(asset), style: { cursor: 'pointer' } })}
          pagination={
            assets.isError
              ? false
              : {
                  current: page,
                  pageSize,
                  total: assets.data?.pagination.total,
                  onChange: (nextPage, nextPageSize) => {
                    setPage(nextPageSize === pageSize ? nextPage : 1)
                    setPageSize(nextPageSize)
                  },
                }
          }
          toolbar={
            <FilterBar
              label={t('media.filters.label')}
              actions={
                <>
                  <Button
                    type="text"
                    icon={<CloseCircleOutlined aria-hidden />}
                    onClick={resetFilters}
                  >
                    {t('portal.design.clearFilters')}
                  </Button>
                  {can('MEDIA:UPLOAD', account.permissions.includes('MEDIA:WRITE')) ? (
                    <Button
                      type="primary"
                      icon={<UploadOutlined />}
                      onClick={() => setUploadOpen(true)}
                    >
                      {t('media.upload.action')}
                    </Button>
                  ) : null}
                </>
              }
            >
              <SearchInput
                aria-label={t('media.filters.search')}
                placeholder={t('media.filters.search')}
                delay={0}
                style={{ flex: '1 1 220px', maxWidth: 'none' }}
                value={search}
                onSearchChange={updateFilter(setSearch)}
              />
              <Select
                allowClear
                aria-label={t('media.filters.mime')}
                placeholder={t('media.filters.mime')}
                style={filterStyle}
                value={mimeGroup}
                onChange={updateFilter(setMimeGroup)}
                options={MIME_GROUPS.map((value) => ({
                  value,
                  label: t(`media.mimeGroups.${value}`),
                }))}
              />
              <Select
                allowClear
                aria-label={t('media.filters.provider')}
                placeholder={t('media.filters.provider')}
                style={filterStyle}
                value={provider}
                onChange={updateFilter(setProvider)}
                options={PROVIDERS.map((value) => ({
                  value,
                  label: t(`media.providers.${value}`),
                }))}
              />
              <Select
                allowClear
                aria-label={t('media.filters.resourceType')}
                placeholder={t('media.filters.resourceType')}
                style={filterStyle}
                value={resourceType}
                onChange={updateFilter(setResourceType)}
                options={RESOURCE_TYPES.map((value) => ({
                  value,
                  label: t(`media.resourceTypes.${value}`),
                }))}
              />
              <Select
                allowClear
                aria-label={t('media.filters.ownerType')}
                placeholder={t('media.filters.ownerType')}
                style={{ flex: '1 1 190px', minWidth: 0 }}
                value={ownerType}
                onChange={updateFilter(setOwnerType)}
                options={OWNER_TYPES.map((value) => ({
                  value,
                  label: t(`media.ownerTypes.${value}`),
                }))}
              />
              <Select
                allowClear
                aria-label={t('media.filters.status')}
                placeholder={t('media.filters.status')}
                style={filterStyle}
                value={status}
                onChange={updateFilter(setStatus)}
                options={MEDIA_STATUSES.map((value) => ({
                  value,
                  label: t(`media.statuses.${value}`),
                }))}
              />
              <DateRangePicker
                timeZone={timeZone}
                aria-label={t('foundation.controls.dateRange')}
                style={{ flex: '1 1 240px', maxWidth: 'none', minWidth: 0 }}
                value={dates ?? {}}
                placeholder={
                  allTime
                    ? [t('batchSearch.allTime'), '']
                    : [t('media.filters.startDate'), t('media.filters.endDate')]
                }
                onChange={updateFilter(setDates)}
              />
            </FilterBar>
          }
        />
      </SectionCard>
      <MediaAssetDetailModal asset={selected} onClose={() => setSelected(null)} />
      <MediaUploadModal
        open={uploadOpen}
        submitting={upload.isPending}
        onClose={() => setUploadOpen(false)}
        onSubmit={async (file) => {
          await upload.mutateAsync(file)
        }}
      />
    </>
  )
}
