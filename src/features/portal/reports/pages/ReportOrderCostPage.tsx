import { emptyTableFeedback } from '@/shared/ui/useBatchSearch'
import { canAccessTogether, useActionAccess } from '@/shared/auth/permissions'
import { useUrlFilters } from '@/shared/hooks/useUrlFilters'
import { OrderCostSummary } from '../components/OrderCostSummary'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useRouteLoaderData } from 'react-router-dom'
import {
  DownloadOutlined,
  EyeOutlined,
  InfoCircleOutlined,
  PictureOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Alert, Button, Popover, Select, Space, Tag, Tooltip, Typography } from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { FinanceItemSnapshotModal } from '@/features/portal/finance/components/FinanceItemSnapshotModal'
import { FinanceOrderDetailModal } from '@/features/portal/finance/components/FinanceOrderDetailModal'
import { useFinanceMutations } from '@/features/portal/finance/hooks/useFinanceMutations'
import {
  dateRangeToCalendarDays,
  getDefaultCalendarRange,
  normalizeCalendarRange,
  resolveCalendarDateRange,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import {
  BulkActionBar,
  CopyableOrderId,
  DateRangePicker,
  FilterBar,
  FeedbackAlert,
  SearchInput,
  useBatchSearch,
  SectionCard,
  StatusTag,
  ZoomableImage,
} from '@/shared/ui'

import {
  exportOrderCostCsv,
  getReportFilterOptions,
  listFinanceOrderProfitability,
  type OrderProfitability,
  type ReportFilters,
} from '../api/reportApi'
import { formatReportMoney } from '../components/reportFormatters'
import { ReportLoadError } from '../components/ReportLoadError'
import styles from './ReportOrderCostPage.module.scss'

const EMPTY_ORDERS: OrderProfitability[] = []

function evidenceClass(sources: string[]) {
  const unique = [...new Set(sources)]
  if (unique.length !== 1) return styles.evidenceMixed
  if (unique[0] === 'ACTUAL') return styles.evidenceActual
  if (unique[0] === 'ESTIMATED' || unique[0] === 'ALLOCATED') return styles.evidenceEstimated
  if (unique[0] === 'MISSING') return styles.evidenceMissing
  return styles.evidenceMixed
}

export function ReportOrderCostPage({
  fixedSalesChannelCode,
}: {
  fixedSalesChannelCode?: 'AMAZON' | 'ETSY'
}) {
  const { t } = useTranslation()
  const account = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const permissions = account
    ? [...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)]
    : []
  const can = useActionAccess()
  const canWrite = permissions.includes('FINANCE:WRITE') || permissions.includes('REPORTS:WRITE')
  const timeZone = useReportTimeZone((s) => s.timeZone)

  const [filters, setFilters] = useUrlFilters<ReportFilters>(
    {
      ...getDefaultCalendarRange(7, timeZone),
      salesChannelCode: fixedSalesChannelCode,
    },
    [
      'externalOrderId',
      'shopId',
      'salesChannelCode',
      'marketplaceCode',
      'currency',
      'sellerEmployeeCode',
      'teamId',
      'departmentId',
      'financialStatus',
      'costCoverage',
      'dateFrom',
      'dateTo',
    ],
  )
  const {
    financialStatus,
    salesChannelCode,
    shopId,
    sellerEmployeeCode,
    teamId,
    departmentId,
    costCoverage,
    marketplaceCode,
    currency,
  } = filters
  const search = filters.externalOrderId || ''
  const dates = normalizeCalendarRange(filters, timeZone)
  const setFilter = <K extends keyof ReportFilters>(key: K, value: ReportFilters[K]) => {
    setSelectedRowKeys([])
    setFilters((current) => ({ ...current, [key]: value }))
  }
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const filterScope = JSON.stringify([filters, timeZone])
  const [pageSelection, setPageSelection] = useState({ scope: filterScope, page: 1 })
  const page = pageSelection.scope === filterScope ? pageSelection.page : 1
  const setPage = useCallback(
    (page: number) => setPageSelection({ scope: filterScope, page }),
    [filterScope],
  )

  // Selected row keys for bulk actions
  const [selection, setSelection] = useState<{ scope: string; keys: React.Key[] }>({
    scope: filterScope,
    keys: [],
  })
  const selectedRowKeys = useMemo(
    () => (selection.scope === filterScope ? selection.keys : []),
    [selection, filterScope],
  )
  const setSelectedRowKeys = useCallback(
    (keys: React.Key[]) => setSelection({ scope: filterScope, keys }),
    [filterScope],
  )
  const advancedCount = [
    !fixedSalesChannelCode && salesChannelCode,
    marketplaceCode,
    currency,
    sellerEmployeeCode,
    teamId,
    departmentId,
  ].filter(Boolean).length

  // Selected order & item for detail modals
  const [selectedOrder, setSelectedOrder] = useState<{
    orderId: string
    shopId?: string | null
    currency?: string
  } | null>(null)
  const [selectedItemId, setSelectedItemId] = useState<string>()

  const filterOptions = useQuery({
    queryKey: ['reports', 'filter-options'],
    enabled: can('REPORTS:LIST_FILTERS', true),
    queryFn: ({ signal }) => getReportFilterOptions(signal),
  })

  const shopNameById = useMemo(
    () =>
      new Map(
        (filterOptions.data?.shops || []).map((shop) => [
          shop.id,
          shop.name || shop.code || t('finance.filters.unnamed'),
        ]),
      ),
    [filterOptions.data?.shops, t],
  )

  const effectiveChannel = fixedSalesChannelCode || salesChannelCode

  const onSearchChange = (value: string) => {
    setSelectedRowKeys([])
    setFilter('externalOrderId', value)
    setPage(1)
  }
  const batch = useBatchSearch({ search, onSearchChange })
  const reportFilters: ReportFilters = {
    ...batch.params,
    ...(batch.allTime ? {} : resolveCalendarDateRange(dates, timeZone)),
    dateBasis: 'ORDERED_AT',
    timeZone,
    search: search.trim() || undefined,
    shopId,
    marketplaceCode,
    currency,
    sellerEmployeeCode,
    teamId,
    departmentId,
    costCoverage,
    salesChannelCode: effectiveChannel,
    financialStatus,
  }
  const scope = shopId ? { scopeType: 'shop', scopeId: shopId } : undefined
  const query = useQuery({
    enabled: can('REPORTS:READ_ORDER_PROFIT', true, scope),
    queryKey: ['reports', 'order-cost', reportFilters, page, pageSize],
    queryFn: ({ signal }) =>
      listFinanceOrderProfitability({ ...reportFilters, page, limit: pageSize }, signal),
  })
  const exportCsv = useMutation({ mutationFn: () => exportOrderCostCsv(reportFilters) })

  const rows = query.data?.items ?? EMPTY_ORDERS
  const summaries = query.data?.summaryByCurrency || []
  const canExport = canAccessTogether(
    account,
    ['REPORTS:READ_ORDER_PROFIT', 'REPORTS:EXPORT', 'REPORTS:READ_PROFIT'],
    true,
    scope,
  )
  const canRecalculateBulk = canAccessTogether(
    account,
    ['FINANCE_SNAPSHOTS:BULK_RECALCULATE', 'FINANCE_SNAPSHOTS:RECALCULATE_ORDER'],
    canWrite,
    scope,
  )
  // Finance mutations for recalculate
  const { recalculate, recalculateBulk, recalculateItem } = useFinanceMutations()

  const handleInspectOrder = useCallback(
    (row: OrderProfitability) => {
      if (
        row.orderId &&
        can(
          'FINANCE_SNAPSHOTS:READ_SUMMARY',
          true,
          row.shopId ? { scopeType: 'shop', scopeId: row.shopId } : undefined,
        )
      ) {
        setSelectedOrder({
          orderId: row.orderId,
          shopId: row.shopId,
          currency: row.currency || undefined,
        })
      }
    },
    [can, setSelectedOrder],
  )

  const handleCloseOrderDetail = useCallback(() => {
    setSelectedOrder(null)
  }, [setSelectedOrder])

  const handleInspectItem = useCallback(
    (itemId: string) => {
      setSelectedOrder(null)
      setSelectedItemId(itemId)
    },
    [setSelectedOrder, setSelectedItemId],
  )

  const handleCloseItemSnapshot = useCallback(() => {
    setSelectedItemId(undefined)
  }, [setSelectedItemId])

  const handleRecalculateOrder = useCallback(
    (orderId: string) => recalculate.mutate(orderId),
    [recalculate],
  )

  const handleBulkRecalculate = () => {
    if (!canRecalculateBulk || query.isError) return

    const orderIds = [
      ...new Set(
        selectedRowKeys.map((key) => String(key).split('|')[0]).filter((id) => id.length === 24),
      ),
    ]
    if (!orderIds.length) return
    recalculateBulk.mutate(orderIds, {
      onSuccess: () => setSelectedRowKeys([]),
    })
  }

  const handleRecalculateItem = useCallback(
    (itemId: string) => recalculateItem.mutate(itemId),
    [recalculateItem],
  )

  const columns: TableColumnsType<OrderProfitability> = useMemo(
    () => [
      {
        title: t('finance.orderCost.orderProduct'),
        dataIndex: 'externalOrderId',
        width: 250,
        render: (_: unknown, row: OrderProfitability) => {
          const hasMultipleItems = (row.itemThumbnails?.length || 0) > 1 || row.itemCount > 1
          const mainImage = row.productImageUrl || row.itemThumbnails?.[0]?.imageUrl
          const mainTitle = row.productTitle || row.itemThumbnails?.[0]?.title || 'Custom Product'

          const thumbnailElement = (
            <div style={{ position: 'relative', width: 42, height: 42, flexShrink: 0 }}>
              {mainImage ? (
                <ZoomableImage
                  src={mainImage}
                  fallback="/assets/images/favicon.svg"
                  alt={mainTitle}
                  width={42}
                  height={42}
                  style={{
                    objectFit: 'cover',
                    borderRadius: 6,
                    border: '1px solid var(--ant-color-border-secondary)',
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 6,
                    background: 'var(--ant-color-fill-tertiary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--ant-color-text-tertiary)',
                    fontSize: 18,
                    border: '1px solid var(--ant-color-border-secondary)',
                  }}
                >
                  <PictureOutlined />
                </div>
              )}
              {hasMultipleItems && (
                <Tag
                  data-tone="accent"
                  style={{
                    position: 'absolute',
                    bottom: -4,
                    right: -6,
                    margin: 0,
                    padding: '0 4px',
                    fontSize: 10,
                    lineHeight: '16px',
                    borderRadius: 8,
                    fontWeight: 700,
                  }}
                >
                  +{Math.max(1, (row.itemThumbnails?.length || row.itemCount) - 1)}
                </Tag>
              )}
            </div>
          )

          const multiItemsPopover =
            hasMultipleItems && (row.itemThumbnails?.length || 0) > 0 ? (
              <div style={{ display: 'grid', gap: 8, maxWidth: 300, padding: '4px 0' }}>
                <Typography.Text
                  strong
                  style={{
                    borderBottom: '1px solid var(--ant-color-border-secondary)',
                    paddingBottom: 4,
                  }}
                >
                  Order Items ({row.itemThumbnails!.length})
                </Typography.Text>
                {row.itemThumbnails!.map((t, idx) => (
                  <div
                    key={t.orderItemId || idx}
                    style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                  >
                    {t.imageUrl ? (
                      <img
                        src={t.imageUrl}
                        onError={(event) => {
                          event.currentTarget.onerror = null
                          event.currentTarget.src = '/assets/images/favicon.svg'
                        }}
                        alt={t.title || ''}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 4,
                          objectFit: 'cover',
                          border: '1px solid var(--ant-color-border-secondary)',
                          flexShrink: 0,
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 4,
                          background: 'var(--ant-color-fill-tertiary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <PictureOutlined
                          style={{ color: 'var(--ant-color-text-tertiary)', fontSize: 12 }}
                        />
                      </div>
                    )}
                    <div style={{ overflow: 'hidden', flex: 1, minWidth: 0 }}>
                      <Typography.Text ellipsis style={{ fontSize: 12, display: 'block' }}>
                        {t.title || 'Product'}
                      </Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        {t.sku ? `SKU: ${t.sku}` : ''}{' '}
                        {t.quantity > 1 ? `· Qty: ${t.quantity}` : ''}
                      </Typography.Text>
                    </div>
                  </div>
                ))}
              </div>
            ) : null

          return (
            <Space align="start" size={10}>
              {multiItemsPopover ? (
                <Popover content={multiItemsPopover} trigger="hover" placement="right">
                  <div>{thumbnailElement}</div>
                </Popover>
              ) : (
                thumbnailElement
              )}
              <Space orientation="vertical" size={2} style={{ minWidth: 0 }}>
                {row.externalOrderId ? <CopyableOrderId strong value={row.externalOrderId} /> : '—'}
                <Typography.Text ellipsis style={{ fontSize: 12, maxWidth: 160 }} title={mainTitle}>
                  {mainTitle}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                  <Tag>{t('finance.orderCost.items', { count: row.itemCount })}</Tag>
                  {row.orderedAt
                    ? dayjs(row.orderedAt).tz(timeZone).format('YYYY-MM-DD HH:mm')
                    : '—'}
                </Typography.Text>
              </Space>
            </Space>
          )
        },
      },
      {
        title: t('finance.orderCost.channelShop'),
        width: 150,
        ellipsis: true,
        render: (_: unknown, row: OrderProfitability) => (
          <Space orientation="vertical" size={2}>
            <Typography.Text strong>
              {`${row.salesChannelCode || '—'} · ${row.marketplaceCode || '—'}`}
            </Typography.Text>
            <Typography.Text type="secondary" ellipsis style={{ fontSize: 12 }}>
              {(row.shopId ? shopNameById.get(row.shopId) : undefined) || '—'}
            </Typography.Text>
          </Space>
        ),
      },
      {
        title: t('finance.orderCost.sellerTeam'),
        width: 160,
        ellipsis: true,
        render: (_: unknown, row: OrderProfitability) => (
          <Space orientation="vertical" size={2}>
            <Typography.Text ellipsis>
              {row.sellerName || row.sellerEmployeeCode || '—'}
            </Typography.Text>
            <Typography.Text type="secondary" ellipsis style={{ fontSize: 12 }}>
              {row.teamName || '—'}
            </Typography.Text>
          </Space>
        ),
      },
      {
        title: t('finance.orderCost.grossSales'),
        dataIndex: 'revenueAmount',
        width: 150,
        align: 'right',
        render: (value: number, row: OrderProfitability) => (
          <Space orientation="vertical" size={0} align="end">
            <Popover
              trigger={['hover', 'focus', 'click']}
              content={
                <Space orientation="vertical">
                  <Typography.Text>
                    {t('finance.orderCost.discount')}:{' '}
                    {formatReportMoney(row.discountAmount, row.currency || 'USD')}
                  </Typography.Text>
                  <Typography.Text>
                    {t('finance.breakdown.refund')}:{' '}
                    {formatReportMoney(row.refundAmount, row.currency || 'USD')}
                  </Typography.Text>
                  <Typography.Text>
                    {t('finance.orderCost.recognizedRevenue')}:{' '}
                    {row.netRevenueAmount == null
                      ? '—'
                      : formatReportMoney(row.netRevenueAmount, row.currency || 'USD')}
                  </Typography.Text>
                </Space>
              }
            >
              <Button
                type="text"
                size="small"
                className={styles.moneyRevenue}
                onClick={(event) => event.stopPropagation()}
              >
                {formatReportMoney(value, row.currency || 'USD')} <InfoCircleOutlined />
              </Button>
            </Popover>
            {row.refundAmount > 0 && (
              <Tooltip title={t('finance.orderCost.recognizedRevenue')}>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {t('finance.orderCost.afterRefund')}{' '}
                  {row.netRevenueAmount == null
                    ? '—'
                    : formatReportMoney(row.netRevenueAmount, row.currency || 'USD')}
                </Typography.Text>
              </Tooltip>
            )}
          </Space>
        ),
      },
      {
        title: t('finance.orderCost.fee'),
        dataIndex: 'marketplaceFeeAmount',
        width: 90,
        align: 'right',
        render: (value: number, row: OrderProfitability) => (
          <Tooltip
            title={(row.feeConfidences?.length ? row.feeConfidences : ['UNKNOWN'])
              .map((source) =>
                t('finance.orderCost.feeSources.' + source, {
                  defaultValue: t('finance.orderCost.feeSources.UNKNOWN'),
                }),
              )
              .join(' · ')}
            trigger={['hover', 'focus', 'click']}
          >
            <Button type="text" size="small" onClick={(event) => event.stopPropagation()}>
              {formatReportMoney(value, row.currency || 'USD')}
              <span
                aria-hidden="true"
                className={`${styles.evidenceDot} ${evidenceClass(row.feeConfidences?.length ? row.feeConfidences : ['UNKNOWN'])}`}
              />
              <InfoCircleOutlined />
            </Button>
          </Tooltip>
        ),
      },
      {
        title: t('finance.metrics.effectiveCost'),
        dataIndex: 'totalCostAmount',
        width: 185,
        align: 'right',
        render: (value: number | null, row: OrderProfitability) => {
          if (value == null) {
            return (
              <Tooltip title={t('finance.orderCost.missingItemCost')}>
                <Typography.Text type="danger" strong>
                  <span
                    aria-hidden="true"
                    className={`${styles.evidenceDot} ${styles.evidenceMissing}`}
                  />{' '}
                  Missing cost
                </Typography.Text>
              </Tooltip>
            )
          }

          const currency = row.currency || 'USD'
          const breakdownContent = (
            <Space orientation="vertical" size={4}>
              <Typography.Text>
                {t('finance.breakdown.baseCost')}:{' '}
                {formatReportMoney(row.costBreakdown?.productAmount, currency)}
              </Typography.Text>
              <Typography.Text>
                {t('reports.orderCost.shipping')}:{' '}
                {formatReportMoney(row.costBreakdown?.shippingAmount, currency)}
              </Typography.Text>
              {(
                [
                  ['estimatedFulfillmentCostAmount', 'estimatedCost'],
                  ['actualVendorTotalAmount', 'actualVendorCost'],
                  ['costVarianceAmount', 'costVariance'],
                ] as const
              ).map(([field, label]) => (
                <Typography.Text key={field}>
                  {t('finance.metrics.' + label)}: {formatReportMoney(row[field], currency)}
                </Typography.Text>
              ))}
              <Typography.Text type="secondary">
                {t('finance.metrics.costEvidence')}
              </Typography.Text>
              <Typography.Text>
                {t('finance.orderCost.sources.' + (row.costSource || 'UNKNOWN'))}
              </Typography.Text>
            </Space>
          )

          return (
            <Popover
              content={breakdownContent}
              trigger={['hover', 'focus', 'click']}
              placement="left"
            >
              <Button
                type="text"
                size="small"
                className={styles.moneyCost}
                onClick={(event) => event.stopPropagation()}
              >
                {formatReportMoney(value, row.currency || 'USD')}{' '}
                <span
                  aria-hidden="true"
                  className={`${styles.evidenceDot} ${evidenceClass([row.costSource || 'UNKNOWN'])}`}
                />
                <InfoCircleOutlined />
              </Button>
            </Popover>
          )
        },
      },
      {
        title: t('finance.metrics.profit'),
        dataIndex: 'profitAmount',
        width: 110,
        align: 'right',
        render: (value: number | null, row: OrderProfitability) => (
          <Space orientation="vertical" size={2} align="end">
            <Tooltip title={t('finance.orderCost.profitHelp')} trigger={['hover', 'focus']}>
              <Button
                type="text"
                size="small"
                onClick={(event) => event.stopPropagation()}
                className={value != null && value < 0 ? styles.moneyNegative : styles.moneyPositive}
              >
                {value == null ? '—' : formatReportMoney(value, row.currency || 'USD')}
              </Button>
            </Tooltip>
            {row.cancelledCount || row.refundedCount || row.partiallyRefundedCount ? (
              <StatusTag status={row.cancelledCount ? 'cancelled' : 'warning'}>
                {t(
                  'finance.orderCost.' +
                    (row.cancelledCount
                      ? 'cancelled'
                      : row.refundedCount
                        ? 'refunded'
                        : 'partialRefund'),
                )}
              </StatusTag>
            ) : null}
            {row.missingCostCount ? (
              <StatusTag status="critical">{t('finance.orderCost.sources.MISSING')}</StatusTag>
            ) : null}
          </Space>
        ),
      },
      {
        title: '',
        key: 'actions',
        width: 60,
        align: 'center',
        render: (_: unknown, row: OrderProfitability) =>
          row.orderId ? (
            <Tooltip title={t('finance.orderCost.viewDetail')}>
              <Button
                type="text"
                size="small"
                icon={<EyeOutlined />}
                aria-label={t('finance.orderCost.viewDetail')}
                onClick={(e) => {
                  e.stopPropagation()
                  handleInspectOrder(row)
                }}
              />
            </Tooltip>
          ) : null,
      },
    ],
    [handleInspectOrder, shopNameById, t, timeZone],
  )

  const pagination = query.data?.pagination
  const { isError, isFetching, isLoading, refetch } = query
  const handlePageChange = useCallback(
    (nextPage: number, nextPageSize: number) => {
      setPage(nextPageSize === pageSize ? nextPage : 1)
      setPageSize(nextPageSize)
    },
    [pageSize, setPage, setPageSize],
  )
  const feedback = emptyTableFeedback(rows, { control: batch, query: query })
  const orderTable = useMemo(
    () => (
      <CoreDataTable
        feedback={feedback}
        fillViewport
        rowKey={(row) => `${row.orderId || row.externalOrderId || ''}|${row.currency}`}
        columns={columns}
        dataSource={rows}
        loading={isLoading}
        error={
          isError ? (
            <FeedbackAlert
              type="error"
              title={t('finance.orderCost.loadError')}
              action={
                <Button type="link" loading={isFetching} onClick={() => void refetch()}>
                  {t('finance.orderCost.retry')}
                </Button>
              }
            />
          ) : undefined
        }
        rowSelection={
          canRecalculateBulk
            ? {
                selectedRowKeys,
                onChange: setSelectedRowKeys,
                preserveSelectedRowKeys: true,
                getCheckboxProps: (row) => ({
                  disabled:
                    !row.orderId ||
                    !can('FINANCE_SNAPSHOTS:BULK_RECALCULATE', true, {
                      scopeType: 'shop',
                      scopeId: row.shopId,
                    }) ||
                    !can('FINANCE_SNAPSHOTS:RECALCULATE_ORDER', true, {
                      scopeType: 'shop',
                      scopeId: row.shopId,
                    }),
                }),
              }
            : undefined
        }
        onRow={(row) => ({
          className: styles.interactiveRow,
          onClick: (event) => {
            const target = event.target as HTMLElement | null
            if (target?.closest('.ant-checkbox-wrapper') || target?.closest('.ant-btn')) {
              return
            }
            handleInspectOrder(row)
          },
        })}
        pagination={
          !isError && pagination
            ? {
                current: pagination.page,
                pageSize: pagination.limit,
                total: pagination.total,
                onChange: handlePageChange,
              }
            : false
        }
        scroll={{ x: 1160 }}
      />
    ),
    [
      feedback,
      can,
      canRecalculateBulk,
      columns,
      handleInspectOrder,
      handlePageChange,
      pagination,
      isError,
      isFetching,
      isLoading,
      refetch,
      rows,
      selectedRowKeys,
      setSelectedRowKeys,
      t,
    ],
  )

  return (
    <div className={styles.page}>
      {!query.isError && summaries.some((row) => row.missingSnapshotCount) && (
        <Alert
          type="warning"
          showIcon
          title={t('finance.missingSnapshots', {
            count: summaries.reduce((total, row) => total + (row.missingSnapshotCount || 0), 0),
          })}
        />
      )}
      {!query.isError && <OrderCostSummary summaries={summaries} loading={query.isFetching} />}

      <SectionCard
        title={t('finance.orderCost.title')}
        extra={
          <Space wrap>
            {!query.isError && query.data && (
              <Typography.Text type="secondary">
                {t('finance.orderCost.orderCount', { count: query.data.pagination?.total ?? 0 })}
              </Typography.Text>
            )}
            {canExport && (
              <Button
                icon={<DownloadOutlined />}
                title={t('finance.orderCost.exportAll')}
                loading={exportCsv.isPending}
                disabled={query.isError || !query.data?.pagination?.total}
                onClick={() => exportCsv.mutate()}
              >
                {t('reports.exportCsv')}
              </Button>
            )}
          </Space>
        }
      >
        {filterOptions.isError && (
          <ReportLoadError
            title={t('reports.filters.loadError')}
            onRetry={() => void filterOptions.refetch()}
            isRetrying={filterOptions.isFetching}
          />
        )}
        <FilterBar label={t('finance.orderCost.filters')} contentClassName={styles.filters}>
          <SearchInput
            value={search}
            batch={batch}
            batchMatched={query.data?.batchMatched}
            onSearchChange={onSearchChange}
            placeholder={t('finance.orderCost.search')}
          />
          <Select
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            placeholder={t('finance.orderCost.shop')}
            value={shopId}
            onChange={(value) => {
              setFilter('shopId', value)
              setPage(1)
            }}
            options={(filterOptions.data?.shops || []).map((shop) => ({
              value: shop.id,
              label: shop.name || shop.code || t('finance.filters.unnamed'),
            }))}
          />
          <Select
            allowClear
            placeholder={t('finance.orderCost.financialStatus')}
            value={financialStatus}
            onChange={(value) => {
              setFilter('financialStatus', value)
              setPage(1)
            }}
            options={['ACTIVE', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].map((value) => ({
              value,
              label: value.replaceAll('_', ' '),
            }))}
          />
          <Select
            allowClear
            placeholder={t('finance.orderCost.costStatus')}
            value={costCoverage}
            onChange={(value) => {
              setFilter('costCoverage', value)
              setPage(1)
            }}
            options={[
              { value: 'COMPLETE', label: t('finance.orderCost.costAvailable') },
              { value: 'MISSING', label: t('finance.orderCost.sources.MISSING') },
            ]}
          />
          <DateRangePicker
            timeZone={timeZone}
            value={batch.allTime ? {} : dates}
            onChange={(value) => {
              batch.selectDate()
              setSelectedRowKeys([])
              setFilters((current) => ({
                ...current,
                ...dateRangeToCalendarDays(value, timeZone),
              }))
              setPage(1)
            }}
          />
          <Button onClick={() => setAdvancedOpen(!advancedOpen)} aria-expanded={advancedOpen}>
            {t('finance.orderCost.advanced')} {advancedCount > 0 ? '(' + advancedCount + ')' : ''}
          </Button>
          <Button
            onClick={() => {
              setSelectedRowKeys([])
              batch.clear()
              setFilters({
                ...getDefaultCalendarRange(7, timeZone),
                salesChannelCode: fixedSalesChannelCode,
              })
              setPage(1)
            }}
          >
            {t('finance.orderCost.clearFilters')}
          </Button>
        </FilterBar>

        {advancedOpen && (
          <FilterBar label={t('finance.orderCost.advanced')} contentClassName={styles.filters}>
            {!fixedSalesChannelCode ? (
              <Select
                allowClear
                placeholder={t('finance.orderCost.channel')}
                value={salesChannelCode}
                onChange={(value) => {
                  setFilter('salesChannelCode', value)
                  setPage(1)
                }}
                options={(filterOptions.data?.channels || []).map((ch) => ({
                  value: ch,
                  label: ch,
                }))}
              />
            ) : null}
            <Select
              allowClear
              showSearch={{ optionFilterProp: 'label' }}
              placeholder={t('finance.orderCost.seller')}
              value={sellerEmployeeCode}
              onChange={(value) => {
                setFilter('sellerEmployeeCode', value)
                setPage(1)
              }}
              options={(filterOptions.data?.sellers || []).map((seller) => ({
                value: seller.employeeCode,
                label: `${seller.employeeCode} · ${seller.name || t('finance.filters.unnamed')}`,
              }))}
            />
            <Select
              allowClear
              showSearch={{ optionFilterProp: 'label' }}
              placeholder={t('finance.orderCost.team')}
              value={teamId}
              onChange={(value) => {
                setFilter('teamId', value)
                setPage(1)
              }}
              options={(filterOptions.data?.teams || []).map((team) => ({
                value: team.id,
                label: team.name || team.code || t('finance.filters.unnamed'),
              }))}
            />
            <Select
              allowClear
              showSearch={{ optionFilterProp: 'label' }}
              placeholder={t('finance.orderCost.department')}
              value={departmentId}
              onChange={(value) => {
                setFilter('departmentId', value)
                setPage(1)
              }}
              options={(filterOptions.data?.departments || []).map((dept) => ({
                value: dept.id,
                label: dept.name || dept.code || t('finance.filters.unnamed'),
              }))}
            />
            <Select
              allowClear
              aria-label={t('finance.filters.marketplace')}
              placeholder={t('finance.filters.marketplace')}
              value={marketplaceCode}
              onChange={(value) => {
                setFilter('marketplaceCode', value)
                setPage(1)
              }}
              options={(filterOptions.data?.marketplaces || []).map((value) => ({
                value,
                label: value,
              }))}
            />
            <Select
              allowClear
              aria-label={t('finance.filters.currency')}
              placeholder={t('finance.filters.currency')}
              value={currency}
              onChange={(value) => {
                setFilter('currency', value)
                setPage(1)
              }}
              options={['USD', 'CAD', 'EUR', 'GBP', 'VND'].map((value) => ({
                value,
                label: value,
              }))}
            />
          </FilterBar>
        )}

        {canRecalculateBulk && (
          <BulkActionBar
            selectedCount={selectedRowKeys.length}
            selectedLabel={t('finance.bulk.selectedCount', { count: selectedRowKeys.length })}
            clearLabel={t('common.clearSelection', { defaultValue: 'Bỏ chọn' })}
            onClear={() => setSelectedRowKeys([])}
          >
            <Button
              type="primary"
              icon={<ReloadOutlined />}
              disabled={query.isError}
              loading={recalculateBulk.isPending}
              onClick={handleBulkRecalculate}
            >
              {t('finance.actions.recalculateBulk', {
                count: selectedRowKeys.length,
                defaultValue: `Tính lại tài chính (${selectedRowKeys.length})`,
              })}
            </Button>
          </BulkActionBar>
        )}

        {orderTable}
      </SectionCard>

      <FinanceOrderDetailModal
        filters={{
          ...(batch.allTime ? {} : dates),
          marketplaceCode,
          currency,
          shopId,
          sellerEmployeeCode,
          teamId,
          departmentId,
          financialStatus,
          salesChannelCode: effectiveChannel,
        }}
        selectedOrder={selectedOrder}
        canWrite={canWrite}
        isRecalculatingOrder={recalculate.isPending}
        isRecalculatingItem={recalculateItem.isPending}
        onClose={handleCloseOrderDetail}
        onInspectItem={handleInspectItem}
        onRecalculateOrder={handleRecalculateOrder}
        onRecalculateItem={handleRecalculateItem}
      />

      <FinanceItemSnapshotModal
        selectedItemId={selectedItemId}
        canWrite={canWrite}
        isRecalculatingItem={recalculateItem.isPending}
        onClose={handleCloseItemSnapshot}
        onRecalculateItem={handleRecalculateItem}
      />
    </div>
  )
}
