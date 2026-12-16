import { memo, type ReactNode, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData, useSearchParams } from 'react-router-dom'
import {
  CheckCircleFilled,
  DownloadOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FileExclamationOutlined,
  HistoryOutlined,
  SwapOutlined,
  SyncOutlined,
  TruckOutlined,
} from '@ant-design/icons'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import type { TableColumnsType, TableProps } from 'antd'
import { Button, Space, Tooltip, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { ShippingSlaCell } from '@/features/portal/components/ShippingSlaCell'
import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import { vendorKeys } from '@/features/portal/vendors/api/vendorKeys'
import { canUseScopedPermission, useHasAnyPermission } from '@/shared/auth/permissions'
import {
  dateRangeToCalendarDays,
  resolveCalendarDateRange,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  FeedbackAlert,
  FormattedDateTime,
  getDefaultDateRange,
  type DateRangeValue,
  type PopupModalAnchor,
  StatusTag,
  UiTabLabel,
  UiTabs,
  useFeedbackToast,
} from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import { downloadOrdersCsv, type OrderWorkbenchRow } from '../api/orderApi'
import { orderKeys, orderWorkbenchDetailParams } from '../api/orderKeys'
import { ProductionRecheckBatchModal } from '../components/ProductionRecheckBatchModal'
import {
  buildProductionRecheckEntries,
  canRecheckOrderProduction,
  type ProductionRecheckEntry,
} from '../components/productionRecheckBatch'
import { CaseQueueDrawer } from '../components/cases/CaseQueueDrawer'
import { OrderActionModalsContainer } from '../components/OrderActionModalsContainer'
import { type OrderModal, useOrderActionStore } from '../hooks/useOrderActionStore'
import { useOrderSummaryQuery } from '../hooks/useOrderSummaryQuery'
import { useOrderWorkbenchQuery } from '../hooks/useOrderWorkbenchQuery'
import {
  caseIndicator,
  formatMinorMoney,
  formatOrderStatusLabel,
  getOrderBottleneckStage,
  type OrderBottleneckInfo,
  orderStatusTone,
} from './orderPresentation'
import { OrderWorkbenchExpandedRow } from './OrderWorkbenchExpandedRow'
import { OrderWorkbenchFilterBar } from './OrderWorkbenchFilterBar'
import styles from './OrderWorkbenchPage.module.scss'

const OrderWorkbenchTable = memo(CoreDataTable<OrderWorkbenchRow>)
const EMPTY_ORDER_ROWS: OrderWorkbenchRow[] = []
const TABLE_SCROLL = { x: 1188 }
const getOrderRowKey = (row: OrderWorkbenchRow) => row.order?.id ?? row.order?.externalOrderId ?? ''

const TABS = [
  'ALL',
  'NEW_ORDER',
  'NO_COST_CENTER',
  'NO_PSD',
  'IN_PROGRESS',
  'SHIPPED',
  'CANCELLED',
  'OPEN_CASE',
] as const
const STAGES = [
  'READY_FOR_SCALE',
  'IN_SCALE',
  'QC_PENDING',
  'QC_REJECTED',
  'READY_TO_SEND_VENDOR',
  'SENT_TO_VENDOR',
  'TRACKING_PENDING',
  'SHIPPED',
  'DELIVERED',
  'NEED_ADDRESS',
  'NEED_PSD',
  'NEED_CUSTOMIZATION',
  'OPEN_CASE',
  'CANCELLED',
] as const
type TabKey = (typeof TABS)[number]
type OrderUrlFilter = 'tab' | 'stage' | 'shopId' | 'vendorId' | 'sort' | keyof DateRangeValue
const SALES_CHANNEL_BY_QUERY = {
  amazon: 'AMAZON',
  etsy: 'ETSY',
  shopify: 'SHOPIFY',
} as const

const ORDER_URL_DATE =
  /^((?:\d{4}|[+-]\d{6})(?:-\d{2}(?:-\d{2})?)?)(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/

function readOrderUrlDate(value: string | null) {
  if (!value) return undefined
  const [matched, calendarDate] = value.match(ORDER_URL_DATE) ?? []
  if (matched !== value || !calendarDate || !Number.isFinite(Date.parse(value))) return undefined

  const calendar = new Date(calendarDate)
  return Number.isFinite(calendar.getTime()) && calendar.toISOString().startsWith(calendarDate)
    ? value
    : undefined
}

const TERMINAL_ORDER_STATUSES = new Set(['SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED', 'FAILED'])

function OrderItemBreakdown({ bottleneck }: { bottleneck: OrderBottleneckInfo }) {
  const { t } = useTranslation()
  return (
    <div style={{ maxWidth: 320, padding: '2px 0' }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>
        {t('orders.itemBreakdownTitle', { count: bottleneck.totalItems })}
      </div>
      {bottleneck.itemsBreakdown.map((item) => (
        <div key={item.id} style={{ fontSize: 12, lineHeight: '18px' }}>
          • <span style={{ fontWeight: 500 }}>{item.sku}</span>: {item.stageLabel}
          {item.isBottleneck && (
            <span
              style={{ color: 'var(--ant-color-warning)', marginLeft: 4 }}
              title={t('orders.bottleneck')}
            >
              ⚠️
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

export const OrderWorkbenchPage = () => {
  const { t, i18n } = useTranslation()
  const toast = useFeedbackToast()
  const account = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const [caseShop, setCaseShop] = useState<string>()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [searchParams, setSearchParams] = useSearchParams()
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [pageSelection, setPageSelection] = useState({ scope: searchParams, timeZone, page: 1 })
  const page =
    pageSelection.scope === searchParams && pageSelection.timeZone === timeZone
      ? pageSelection.page
      : 1
  const setPage = useCallback(
    (page: number) => setPageSelection({ scope: searchParams, timeZone, page }),
    [searchParams, timeZone],
  )
  const recordId = searchParams.get('resourceId') || undefined
  const salesChannelCode =
    SALES_CHANNEL_BY_QUERY[
      searchParams.get('salesChannelCode')?.toLowerCase() as keyof typeof SALES_CHANNEL_BY_QUERY
    ]
  const requestedTab = searchParams.get('tab')
  const tab: TabKey = TABS.includes(requestedTab as TabKey) ? (requestedTab as TabKey) : 'ALL'
  const [search, setSearch] = useState('')
  const shopId = searchParams.get('shopId') || undefined
  const vendorId = searchParams.get('vendorId') || undefined
  const stage = searchParams.get('stage') || undefined
  const canSortBySla = !recordId
  const defaultSort = stage === 'TRACKING_PENDING' ? 'shipByDate' : undefined
  const requestedSort = searchParams.get('sort')
  const sort = !canSortBySla
    ? undefined
    : requestedSort === 'shipByDate' || requestedSort === '-shipByDate'
      ? requestedSort
      : defaultSort
  const dateFrom = searchParams.get('dateFrom')
  const dateTo = searchParams.get('dateTo')
  const dates = useMemo(() => {
    const validFrom = readOrderUrlDate(dateFrom)
    const validTo = readOrderUrlDate(dateTo)
    const explicitlyUnbounded = !dateFrom && !dateTo && (dateFrom === '' || dateTo === '')

    return validFrom || validTo || explicitlyUnbounded || sort
      ? resolveCalendarDateRange({ dateFrom: validFrom, dateTo: validTo }, timeZone)
      : getDefaultDateRange(7, undefined, timeZone)
  }, [dateFrom, dateTo, sort, timeZone])
  const canWriteOrder = useCallback(
    (row: OrderWorkbenchRow) =>
      canUseScopedPermission(account, 'ORDERS:WRITE', {
        scopeType: 'shop',
        scopeId: row.order?.shopId ?? row.order?.shop?.id,
      }),
    [account],
  )
  const filters = { stage, search, shopId, vendorId, salesChannelCode, ...dates }
  const params = { ...filters, page, limit: pageSize, tab }
  const selectionScope = JSON.stringify({ ...params, recordId, sort })
  const [selection, setSelection] = useState<{ scope: string; keys: string[] }>({
    scope: '',
    keys: [],
  })
  const selectedKeys = selection.scope === selectionScope ? selection.keys : []
  const [batchEntries, setBatchEntries] = useState<ProductionRecheckEntry[] | null>(null)
  const orders = useOrderWorkbenchQuery(
    recordId ? orderWorkbenchDetailParams(recordId) : { ...params, sort, view: 'table' },
  )
  const summary = useOrderSummaryQuery(
    { ...filters, page: 1, limit: 1 },
    {
      placeholderData: keepPreviousData,
    },
  )
  const shops = useActiveShops()
  const vendorParams = useMemo(() => ({ page: 1, limit: 100, status: 'ACTIVE' as const }), [])
  const canReadVendors = useHasAnyPermission(['VENDORS:READ'], { globalOnly: true })
  const vendors = useQuery({
    enabled: canReadVendors,
    queryKey: vendorKeys.vendors(vendorParams),
    queryFn: () => listVendors(vendorParams),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const exportOrders = useMutation({
    mutationFn: () => downloadOrdersCsv(params),
    onSuccess: () => toast('success', t('orders.export.success')),
    onError: () => toast('error', t('orders.export.error')),
  })
  const shopOptions = useMemo(
    () => (shops.data?.items ?? []).map((shop) => ({ value: shop.id, label: shop.name })),
    [shops.data],
  )
  const vendorOptions = useMemo(
    () =>
      canReadVendors
        ? (vendors.data?.items ?? []).map((vendor) => ({ value: vendor.id, label: vendor.name }))
        : [],
    [canReadVendors, vendors.data],
  )
  const updateUrlFilters = useCallback(
    (patch: Partial<Record<OrderUrlFilter, string | undefined>>) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined) next.delete(key)
            else next.set(key, value)
          }
          return next
        },
        { replace: true },
      )
      setPage(1)
      setSelection({ scope: '', keys: [] })
    },
    [setPage, setSearchParams, setSelection],
  )
  const onSearchChange = useCallback(
    (value: string) => {
      setSearch(value)
      setPage(1)
      setSelection({ scope: '', keys: [] })
    },
    [setPage, setSearch, setSelection],
  )
  const onTabChange = useCallback(
    (value: string) => {
      if (!TABS.includes(value as TabKey)) return
      updateUrlFilters({ tab: value === 'ALL' ? undefined : value })
    },
    [updateUrlFilters],
  )
  const onShopChange = useCallback(
    (shopId?: string) => updateUrlFilters({ shopId }),
    [updateUrlFilters],
  )
  const onVendorChange = useCallback(
    (vendorId?: string) => updateUrlFilters({ vendorId }),
    [updateUrlFilters],
  )
  const onStageChange = useCallback(
    (stage?: string) => updateUrlFilters({ stage }),
    [updateUrlFilters],
  )
  const onDatesChange = useCallback(
    // Explicit empty bounds preserve a cleared date range across reloads.
    (range: DateRangeValue) => {
      const { dateFrom, dateTo } = dateRangeToCalendarDays(range, timeZone)
      updateUrlFilters({ dateFrom: dateFrom ?? '', dateTo: dateTo ?? '' })
    },
    [timeZone, updateUrlFilters],
  )
  const renderOrderAction = useCallback(
    (
      orderId: string | undefined,
      modal: OrderModal,
      label: string,
      icon: ReactNode,
      className?: string,
      tooltip = label,
    ) => (
      <Tooltip title={tooltip}>
        <Button
          type="text"
          size="small"
          aria-label={label}
          icon={icon}
          className={className}
          onClick={(event) => {
            if (!orderId) return
            const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
            const anchor: PopupModalAnchor = {
              x: left + width / 2,
              y: top + height / 2,
              width,
              height,
            }
            useOrderActionStore.getState().openOrderModal(orderId, modal, anchor)
          }}
        />
      </Tooltip>
    ),
    [],
  )
  const handleClearFilters = useCallback(() => {
    updateUrlFilters({
      shopId: undefined,
      vendorId: undefined,
      stage: undefined,
      sort: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    })
  }, [updateUrlFilters])
  const orderItems = useMemo(() => {
    const items = orders.data?.items ?? EMPTY_ORDER_ROWS
    if (tab === 'NO_COST_CENTER') {
      return items.filter((row) => row.order?.status !== 'CANCELLED')
    }
    return items
  }, [orders.data?.items, tab])
  const canBatchRecheck = orderItems.some(
    (row) => row.items?.length && canRecheckOrderProduction(row, account),
  )
  const workbenchTotal =
    tab === 'NO_COST_CENTER' && orderItems.length < (orders.data?.items.length ?? 0)
      ? orderItems.length
      : (orders.data?.pagination.total ?? orders.data?.items.length)
  const activeTabCount = recordId || orders.isPlaceholderData ? undefined : workbenchTotal
  const summaryCounts = summary.isPlaceholderData ? undefined : summary.data?.tabCounts

  // R2: memoize tab items — avoids recreating array on every render
  const tabItems = useMemo(
    () =>
      TABS.map((key) => {
        const count = (key === tab ? activeTabCount : undefined) ?? summaryCounts?.[key]
        return {
          key,
          label: (
            <UiTabLabel count={count} active={tab === key}>
              {t(`orders.tabs.${key}`)}
            </UiTabLabel>
          ),
        }
      }),
    [activeTabCount, summaryCounts, t, tab],
  )
  const hasActiveFilters = Boolean(
    shopId || vendorId || stage || sort || dates.dateFrom || dates.dateTo,
  )

  const stageOptions = useMemo(
    () => STAGES.map((value) => ({ value, label: t(`orders.statuses.${value}`) })),
    [t],
  )
  const handlePageChange = useCallback(
    (nextPage: number, nextPageSize: number) => {
      setPage(nextPageSize === pageSize ? nextPage : 1)
      setPageSize(nextPageSize)
      setSelection({ scope: '', keys: [] })
    },
    [pageSize, setPage, setSelection],
  )
  const handleOrderSort = useCallback<NonNullable<TableProps<OrderWorkbenchRow>['onChange']>>(
    (_, __, sorter, { action }) => {
      if (!canSortBySla || action !== 'sort' || Array.isArray(sorter)) return
      const nextSort =
        sorter.order === 'ascend'
          ? 'shipByDate'
          : sorter.order === 'descend'
            ? '-shipByDate'
            : undefined
      updateUrlFilters({ sort: nextSort })
    },
    [canSortBySla, updateUrlFilters],
  )
  const pagination = useMemo(
    () => ({
      current: page,
      pageSize,
      total: workbenchTotal ?? 0,
      onChange: handlePageChange,
    }),
    [handlePageChange, page, pageSize, workbenchTotal],
  )
  const renderExpandedRow = useCallback(
    (row: OrderWorkbenchRow) => {
      const canWrite = canWriteOrder(row)
      return (
        <OrderWorkbenchExpandedRow
          row={row}
          loadDetail={!recordId}
          canWrite={canWrite}
          canOperate={canWrite && row.order?.status !== 'CANCELLED'}
        />
      )
    },
    [canWriteOrder, recordId],
  )
  const expandable = useMemo(
    () => ({
      expandedRowKeys: orderItems.map((row) => row.order?.id).filter(Boolean) as string[],
      showExpandColumn: false,
      expandedRowRender: renderExpandedRow,
    }),
    [orderItems, renderExpandedRow],
  )

  const columns = useMemo<TableColumnsType<OrderWorkbenchRow>>(
    () => [
      {
        title: t('orders.columns.order'),
        width: 168,
        render: (_, row) => (
          <CopyableOrderId
            value={row.order?.externalOrderId}
            className={styles.orderIdChip}
            fallback="—"
          />
        ),
      },
      {
        title: t('orders.columns.status'),
        width: 152,
        render: (_, row) => {
          const status = row.order?.status ?? ''
          const isMacroTerminalOrHold = TERMINAL_ORDER_STATUSES.has(status) || status === 'ON_HOLD'

          const bottleneck =
            !isMacroTerminalOrHold && row.items?.length
              ? getOrderBottleneckStage(row.items, t)
              : null

          const tagStatus = bottleneck ? bottleneck.tone : orderStatusTone(row.order?.status)
          const tagLabel = bottleneck
            ? bottleneck.displayLabel
            : formatOrderStatusLabel(row.order?.status, t)

          const statusTag = (
            <StatusTag status={tagStatus}>
              <span className={styles.statusText} title={tagLabel}>
                {tagLabel}
              </span>
            </StatusTag>
          )

          return (
            <span className={styles.statusCell}>
              {bottleneck && bottleneck.totalItems > 1 ? (
                <Tooltip
                  title={<OrderItemBreakdown bottleneck={bottleneck} />}
                  trigger={['hover', 'focus', 'click']}
                >
                  <button className={styles.statusTrigger} type="button">
                    {statusTag}
                  </button>
                </Tooltip>
              ) : (
                statusTag
              )}
              {renderOrderAction(
                row.order?.id,
                'timeline',
                t('orders.actions.viewHistory'),
                <HistoryOutlined />,
              )}
            </span>
          )
        },
      },
      {
        title: t('common.shippingSla.title'),
        key: 'shipByDate',
        width: 114,
        sorter: canSortBySla,
        sortDirections: defaultSort ? ['ascend', 'descend', 'ascend'] : ['ascend', 'descend'],
        sortOrder: !sort ? null : sort === 'shipByDate' ? 'ascend' : 'descend',
        render: (_, row) => (
          <ShippingSlaCell
            value={row.order?.shipByDate}
            active={!TERMINAL_ORDER_STATUSES.has(row.order?.status ?? '')}
          />
        ),
      },
      {
        title: t('orders.columns.orderedAt'),
        width: 104,
        render: (_, row) => <FormattedDateTime value={row.order?.orderedAt} />,
      },
      {
        title: t('orders.columns.importedAt'),
        width: 104,
        render: (_, row) => <FormattedDateTime value={row.order?.createdAt} />,
      },
      {
        title: t('orders.columns.customer'),
        width: 140,
        render: (_, row) => (
          <span className={styles.cellActions}>
            <span>{row.order?.buyer?.name ?? '—'}</span>
            {row.order?.addressValidationStatus === 'VALID' ? (
              <Tooltip title={t('orders.sections.shippingAddress')}>
                <CheckCircleFilled className={styles.validIcon} />
              </Tooltip>
            ) : null}
            {canWriteOrder(row) && row.order?.status !== 'CANCELLED' ? (
              <>
                {renderOrderAction(
                  row.order?.id,
                  'customer',
                  t('orders.actions.editCustomer'),
                  <EditOutlined />,
                )}
                {renderOrderAction(
                  row.order?.id,
                  'address',
                  t('orders.actions.editAddress'),
                  <EnvironmentOutlined />,
                )}
              </>
            ) : null}
          </span>
        ),
      },
      {
        title: t('orders.columns.shipping'),
        width: 103,
        render: (_, row) => (
          <span className={styles.cellActions}>
            <span>
              {row.order?.shippingService?.name || row.order?.shippingService?.level || '—'}
            </span>
            {canWriteOrder(row) && row.order?.status !== 'CANCELLED'
              ? renderOrderAction(
                  row.order?.id,
                  'shipping',
                  t('orders.actions.editShipping'),
                  <TruckOutlined />,
                )
              : null}
          </span>
        ),
      },
      {
        title: t('orders.columns.shop'),
        width: 107,
        render: (_, row) => row.order?.shop?.name ?? '—',
      },
      {
        title: t('orders.columns.totalCost'),
        width: 82,
        render: (_, row) => {
          const pricing = row.order?.pricing
          return (
            <>
              {formatMinorMoney(
                pricing?.totalCostAmount ?? pricing?.baseCostAmount,
                pricing?.currency ?? 'USD',
                i18n.language === 'vi' ? 'vi-VN' : 'en-US',
              )}
              {pricing?.costSource === 'ESTIMATED' && (
                <div>
                  <Typography.Text type="secondary">
                    {t('orders.fields.estimatedCostMarker')}
                  </Typography.Text>
                </div>
              )}
            </>
          )
        },
      },
      {
        title: t('orders.columns.case'),
        width: 64,
        align: 'center',
        render: (_, row) => {
          const { open, blocked, tone } = caseIndicator(row.order)
          if (
            tone === 'none' &&
            (!canWriteOrder(row) ||
              !canUseScopedPermission(account, 'ORDERS:CASE_MANAGE', {
                scopeType: 'shop',
                scopeId: row.order.shopId ?? row.order.shop?.id,
              }))
          )
            return '—'
          const label =
            tone === 'none'
              ? t('orders.actions.manageCase')
              : tone === 'legacy'
                ? t('orders.case.legacy')
                : t('orders.case.counts', { open, blocked })
          const color =
            tone === 'blocking'
              ? styles.blockingCaseIcon
              : tone === 'none'
                ? ''
                : styles.activeCaseIcon
          return renderOrderAction(
            row.order.id,
            'case',
            label,
            <span className={styles.caseIndicator}>
              <FileExclamationOutlined />
              {open || null}
            </span>,
            [styles.caseButton, color].join(' '),
            [
              label,
              row.order.caseReasonCode
                ? t('orders.case.reasons.' + row.order.caseReasonCode, {
                    defaultValue: row.order.caseReasonCode,
                  })
                : row.order.caseTitle,
            ]
              .filter(Boolean)
              .join(' · '),
          )
        },
      },
      {
        title: t('orders.sections.itemActions'),
        width: 64,
        align: 'center',
        render: (_, row) =>
          canWriteOrder(row)
            ? renderOrderAction(
                row.order?.id,
                'replacement',
                t('orders.actions.replaceOrder'),
                <SwapOutlined />,
              )
            : '—',
      },
    ],
    [account, canSortBySla, canWriteOrder, defaultSort, i18n.language, renderOrderAction, sort, t],
  )

  return (
    <section className={styles.page}>
      <WorkspaceRefresh queryKey={orderKeys.all} />
      <div className={styles.tabsRow}>
        <div className={styles.queueRail}>
          <div className={styles.tabs}>
            <UiTabs
              className={styles.orderTabs}
              activeKey={tab}
              onChange={onTabChange}
              items={tabItems}
            />
          </div>
        </div>

        {tab === 'OPEN_CASE' && orders.data?.caseFiltersSupported && !orders.isPlaceholderData && (
          <>
            <Tooltip title={!shopId ? t('orders.case.chooseShop') : undefined}>
              <Button disabled={!shopId} onClick={() => setCaseShop(shopId)}>
                {t('orders.case.queue')}
              </Button>
            </Tooltip>
            {shopId && caseShop === shopId && (
              <CaseQueueDrawer
                open
                onClose={() => setCaseShop(undefined)}
                shopId={shopId}
                vendors={vendorOptions}
                account={account}
              />
            )}
          </>
        )}
        {canBatchRecheck && (
          <Space>
            <Button
              icon={<SyncOutlined />}
              disabled={!selectedKeys.length || orders.isFetching}
              onClick={() =>
                setBatchEntries(
                  buildProductionRecheckEntries(
                    orderItems.filter((row) => selectedKeys.includes(row.order.id)),
                    account,
                  ),
                )
              }
            >
              {t('orders.productionBatch.button', { count: selectedKeys.length })}
            </Button>
            {selectedKeys.length > 0 && (
              <Button type="text" onClick={() => setSelection({ scope: selectionScope, keys: [] })}>
                {t('orders.productionBatch.clear')}
              </Button>
            )}
          </Space>
        )}
        <Button
          icon={<DownloadOutlined />}
          loading={exportOrders.isPending}
          onClick={() => exportOrders.mutate()}
        >
          {t('orders.export.button')}
        </Button>
      </div>
      <OrderWorkbenchFilterBar
        search={search}
        shopId={shopId}
        vendorId={vendorId}
        stage={stage}
        dates={dates}
        timeZone={timeZone}
        hasActiveFilters={hasActiveFilters}
        shopOptions={shopOptions}
        vendorOptions={vendorOptions}
        stageOptions={stageOptions}
        filtersLabel={t('orders.filters.label')}
        searchPlaceholder={t('orders.filters.search')}
        shopPlaceholder={t('orders.filters.shop')}
        vendorPlaceholder={t('orders.filters.vendor')}
        stagePlaceholder={t('orders.filters.stage', { defaultValue: 'Tất cả trạng thái' })}
        clearLabel={t('orders.filters.clear')}
        loadingShops={shops.isLoading}
        loadingVendors={vendors.isLoading}
        onSearchChange={onSearchChange}
        onShopChange={onShopChange}
        onVendorChange={onVendorChange}
        onStageChange={onStageChange}
        onDatesChange={onDatesChange}
        onClearFilters={handleClearFilters}
      />
      <div className={styles.tableArea}>
        {recordId ? (
          <FeedbackAlert
            type="info"
            title={t('notifications.openResource')}
            action={
              <Button
                type="link"
                onClick={() => {
                  const next = new URLSearchParams(searchParams)
                  next.delete('resourceId')
                  setSearchParams(next, { replace: true })
                }}
              >
                {t('orders.filters.clear')}
              </Button>
            }
          />
        ) : null}
        {recordId && !orders.isPending && !orders.data?.items.length ? (
          <FeedbackAlert type="warning" title={t('notifications.resourceUnavailable')} />
        ) : null}
        {orders.error ? (
          <FeedbackAlert
            type="error"
            title={t('orders.error')}
            action={
              <Button type="link" onClick={() => void orders.refetch()}>
                {t('orders.actions.retry')}
              </Button>
            }
          />
        ) : null}
        <OrderWorkbenchTable
          fillViewport
          className={styles.table}
          rowKey={getOrderRowKey}
          columns={columns}
          dataSource={orderItems}
          rowSelection={
            canBatchRecheck
              ? {
                  selectedRowKeys: selectedKeys,
                  onChange: (keys) =>
                    setSelection({ scope: selectionScope, keys: keys.map(String) }),
                  getCheckboxProps: (row) => ({
                    disabled:
                      orders.isFetching ||
                      !canRecheckOrderProduction(row, account) ||
                      !row.items?.length,
                  }),
                }
              : undefined
          }
          loading={orders.isFetching}
          scroll={TABLE_SCROLL}
          pagination={pagination}
          onChange={handleOrderSort}
          expandable={expandable}
        />
      </div>
      <OrderActionModalsContainer
        key={shopId}
        account={account}
        orderItems={orderItems}
        loadDetail={!recordId}
      />
      {batchEntries && (
        <ProductionRecheckBatchModal
          entries={batchEntries}
          onClose={() => {
            setBatchEntries(null)
            setSelection({ scope: selectionScope, keys: [] })
          }}
        />
      )}
    </section>
  )
}

export default OrderWorkbenchPage
