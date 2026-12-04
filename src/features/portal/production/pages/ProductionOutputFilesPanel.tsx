import { useState } from 'react'
import { ClearOutlined, DownloadOutlined, SearchOutlined } from '@ant-design/icons'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { Button, Input, Select, Tooltip, Typography, type TableColumnsType } from 'antd'
import { useTranslation } from 'react-i18next'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { downloadMediaAsset } from '@/shared/media'
import {
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  useDebouncedValue,
  useFeedbackToast,
} from '@/shared/ui'
import {
  downloadProductionOutputFilesCsv,
  listProductionOutputFiles,
  type OutputFileFilters,
  type ProductionOutputFile,
} from '../api/productionApi'
import { productionKeys } from '../api/productionKeys'
import styles from './ProductionWorkbenchPage.module.scss'

const taskStatuses = [
  'BLOCKED',
  'NEED_SCALE',
  'QC_PENDING',
  'QC_REJECTED',
  'READY_TO_SEND_VENDOR',
  'SENT_TO_VENDOR',
  'CANCELLED',
] as const
const qcStatuses = ['NOT_READY', 'PENDING', 'PASSED', 'REJECTED'] as const

export function ProductionOutputFilesPanel({
  salesChannelCode,
}: {
  readonly salesChannelCode?: OutputFileFilters['salesChannelCode']
}) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const [filters, setFilters] = useState<OutputFileFilters>({})
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const search = useDebouncedValue(filters.search?.trim(), 250)
  const activeFilters = {
    ...filters,
    salesChannelCode: salesChannelCode ?? filters.salesChannelCode,
    search: search || undefined,
  }
  const params = { ...activeFilters, page, limit }
  const files = useQuery({
    queryKey: productionKeys.outputFiles(params),
    queryFn: ({ signal }) => listProductionOutputFiles(params, signal),
    placeholderData: keepPreviousData,
  })
  const exportFiles = useMutation({
    mutationFn: downloadProductionOutputFilesCsv,
    onError: () => toast('error', t('common.downloadFailed')),
  })
  const tooManyFiles = (files.data?.total ?? 0) > 5000
  function changeFilters(next: OutputFileFilters) {
    setFilters((previous) => ({ ...previous, ...next }))
    setPage(1)
  }
  const statusLabel = (status: string | null) =>
    status ? t(`portal.production.statuses.${status}`) : '—'

  const columns: TableColumnsType<ProductionOutputFile> = [
    {
      title: t('portal.production.outputFileName'),
      key: 'asset',
      width: 240,
      ellipsis: true,
      render: (_, row) => (
        <Typography.Text ellipsis={{ tooltip: true }}>
          {row.asset.filename || row.asset.id}
        </Typography.Text>
      ),
    },
    {
      title: t('portal.production.outputFileOrder'),
      key: 'orderId',
      width: 205,
      render: (_, row) => (
        <>
          <div>{row.orderId || '—'}</div>
          <Typography.Text type="secondary">
            {[row.sku, row.listingCode].filter(Boolean).join(' · ')}
          </Typography.Text>
        </>
      ),
    },
    {
      title: t('portal.production.salesChannel'),
      key: 'channel',
      width: 130,
      render: (_, row) => (
        <>
          <div>
            {row.salesChannelCode === 'AMAZON'
              ? 'Amazon'
              : row.salesChannelCode === 'ETSY'
                ? 'Etsy'
                : row.salesChannelCode || '—'}
          </div>
          <Typography.Text type="secondary">{row.shop}</Typography.Text>
        </>
      ),
    },
    {
      title: t('portal.production.outputFileWorker'),
      key: 'worker',
      width: 155,
      render: (_, row) => row.worker?.name || row.worker?.id || '—',
    },
    {
      title: t('portal.production.outputFileSlot'),
      dataIndex: 'slot',
      width: 120,
      render: (slot: string | null) => slot || '—',
    },
    {
      title: t('portal.production.outputFileTaskStatus'),
      dataIndex: 'status',
      width: 145,
      render: statusLabel,
    },
    {
      title: t('portal.production.outputFileQc'),
      dataIndex: 'qcStatus',
      width: 115,
      render: statusLabel,
    },
    {
      title: t('portal.production.outputFileUpdatedAt'),
      key: 'updatedAt',
      width: 165,
      render: (_, row) => (row.updatedAt ? <FormattedDateTime value={row.updatedAt} /> : '—'),
    },
    {
      title: t('common.actions'),
      key: 'download',
      width: 90,
      render: (_, row) =>
        row.asset.downloadUrl ? (
          <Button
            type="text"
            icon={<DownloadOutlined />}
            aria-label={t('portal.production.downloadOriginal')}
            onClick={() =>
              void downloadMediaAsset(row.asset.downloadUrl!, row.asset.filename ?? undefined)
            }
          />
        ) : null,
    },
  ]

  return (
    <section className={styles.workspace} aria-label={t('portal.production.outputFiles')}>
      <FilterBar label={t('portal.production.filters')} contentClassName={styles.filters}>
        <Input
          allowClear
          className={styles.search}
          prefix={<SearchOutlined />}
          aria-label={t('portal.production.outputFileSearch')}
          placeholder={t('portal.production.outputFileSearch')}
          value={filters.search ?? ''}
          maxLength={80}
          onChange={(event) => changeFilters({ search: event.target.value })}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          className={styles.filter}
          aria-label={t('portal.production.outputFileWorker')}
          placeholder={t('portal.production.allOutputFileWorkers')}
          value={filters.workerId}
          options={files.data?.workers?.map((worker) => ({
            value: worker.id,
            label: worker.name || worker.id,
          }))}
          onChange={(workerId) => changeFilters({ workerId })}
        />
        <Select
          allowClear
          className={styles.filter}
          aria-label={t('portal.production.salesChannel')}
          placeholder={t('portal.production.allChannels')}
          disabled={Boolean(salesChannelCode)}
          value={activeFilters.salesChannelCode}
          options={[
            { value: 'AMAZON', label: 'Amazon' },
            { value: 'ETSY', label: 'Etsy' },
          ]}
          onChange={(salesChannelCode) => changeFilters({ salesChannelCode })}
        />
        <Select
          allowClear
          className={styles.filter}
          aria-label={t('portal.production.outputFileTaskStatus')}
          placeholder={t('portal.production.outputFileTaskStatus')}
          value={filters.status}
          options={taskStatuses.map((value) => ({ value, label: statusLabel(value) }))}
          onChange={(status) => changeFilters({ status })}
        />
        <Select
          allowClear
          className={styles.filter}
          aria-label={t('portal.production.outputFileQc')}
          placeholder={t('portal.production.outputFileQc')}
          value={filters.fileQcStatus}
          options={qcStatuses.map((value) => ({ value, label: statusLabel(value) }))}
          onChange={(fileQcStatus) => changeFilters({ fileQcStatus })}
        />
        <DateRangePicker
          allowClear
          className={styles.dateRange}
          aria-label={t('portal.production.outputFileUpdatedAt')}
          value={{ dateFrom: filters.dateFrom, dateTo: filters.dateTo }}
          onChange={({ dateFrom, dateTo }) => changeFilters({ dateFrom, dateTo })}
        />
        <Tooltip title={tooManyFiles ? t('common.exportFileRowLimit') : undefined}>
          <span>
            <Button
              icon={<DownloadOutlined aria-hidden="true" />}
              loading={exportFiles.isPending}
              disabled={
                files.isError ||
                files.isFetching ||
                tooManyFiles ||
                search !== filters.search?.trim()
              }
              onClick={() => exportFiles.mutate(activeFilters)}
            >
              {t('portal.production.exportCsv')}
            </Button>
          </span>
        </Tooltip>
        {Object.values(filters).some(Boolean) ? (
          <Button
            type="text"
            icon={<ClearOutlined aria-hidden="true" />}
            onClick={() => {
              setFilters({})
              setPage(1)
            }}
          >
            {t('portal.design.clearFilters')}
          </Button>
        ) : null}
      </FilterBar>
      {files.isError ? (
        <FeedbackAlert type="error" title={t('portal.production.outputFilesLoadFailed')} />
      ) : null}
      <CoreDataTable
        fillViewport
        rowKey="id"
        columns={columns}
        dataSource={files.data?.items ?? []}
        loading={files.isLoading}
        scroll={{ x: 1365 }}
        pagination={{
          current: page,
          pageSize: limit,
          total: files.data?.total,
          showSizeChanger: true,
          pageSizeOptions: [20, 50, 100],
          onChange: (nextPage, nextLimit) => {
            setPage(nextLimit === limit ? nextPage : 1)
            setLimit(nextLimit)
          },
        }}
      />
    </section>
  )
}
