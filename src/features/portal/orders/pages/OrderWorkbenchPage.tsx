import { memo, type MouseEvent, useCallback, useDeferredValue, useMemo, useState } from 'react'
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
import { Button, Space, Tooltip } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { ShippingSlaCell } from '@/features/portal/components/ShippingSlaCell'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import { vendorKeys } from '@/features/portal/vendors/api/vendorKeys'
import { canUseScopedPermission } from '@/shared/auth/permissions'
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
import { OrderActionModalsContainer } from '../components/OrderActionModalsContainer'
import { type OrderModal, useOrderActionStore } from '../hooks/useOrderActionStore'
import { useOrderSummaryQuery } from '../hooks/useOrderSummaryQuery'
import { useOrderWorkbenchQuery } from '../hooks/useOrderWorkbenchQuery'
import {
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
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [searchParams, setSearchParams] = useSearchParams()
  const [pageSelection, setPageSelection] = useState({ scope: searchParams, page: 1 })
  const page = pageSelection.scope === searchParams ? pageSelection.page : 1
  const setPage = useCallback(
    (page: number) => setPageSelection({ scope: searchParams, page }),
    [searchParams],
  )
  const recordId = searchParams.get('resourceId') || undefined
  const salesChannelCode =
    SALES_CHANNEL_BY_QUERY[
      searchParams.get('salesChannelCode')?.toLowerCase() as keyof typeof SALES_CHANNEL_BY_QUERY
    ]
  const requestedTab = searchParams.get('tab')
  const tab: TabKey = TABS.includes(requestedTab as TabKey) ? (requestedTab as TabKey) : 'ALL'
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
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
  const [defaultDates, setDefaultDates] = useState(getDefaultDateRange)
  const dateFrom = searchParams.get('dateFrom')
  const dateTo = searchParams.get('dateTo')
  const dates = useMemo(() => {
    const validFrom = readOrderUrlDate(dateFrom)
    const validTo = readOrderUrlDate(dateTo)
    const explicitlyUnbounded = !dateFrom && !dateTo && (dateFrom === '' || dateTo === '')

    return validFrom || validTo || explicitlyUnbounded || sort
      ? { dateFrom: validFrom, dateTo: validTo }
      : defaultDates
  }, [dateFrom, dateTo, defaultDates, sort])
  const canWriteOrder = useCallback(
    (row: OrderWorkbenchRow) =>
      canUseScopedPermission(account, 'ORDERS:WRITE', {
        scopeType: 'shop',
        scopeId: row.order?.shopId ?? row.order?.shop?.id,
      }),
    [account],
  )
  const params = useMemo(
    () => ({
      page,
      limit: pageSize,
      tab,
      stage,
      search: deferredSearch,
      shopId,
      vendorId,
      salesChannelCode,
      ...dates,
    }),
    [dates, page, pageSize, deferredSearch, salesChannelCode, shopId, stage, tab, vendorId],
  )
  const selectionScope = JSON.stringify({ ...params, recordId, search, sort })
  const [selection, setSelection] = useState<{ scope: string; keys: string[] }>({
    scope: '',
    keys: [],
  })
  const selectedKeys = selection.scope === selectionScope ? selection.keys : []
  const [batchEntries, setBatchEntries] = useState<ProductionRecheckEntry[] | null>(null)
  const summaryParams = useMemo(
    () => ({
      page: 1,
      limit: 1,
      stage,
      search: deferredSearch,
      shopId,
      vendorId,
      salesChannelCode,
      ...dates,
    }),
    [dates, deferredSearch, salesChannelCode, shopId, stage, vendorId],
  )
  const orders = useOrderWorkbenchQuery(
    recordId ? orderWorkbenchDetailParams(recordId) : { ...params, sort, view: 'table' },
  )
  const summary = useOrderSummaryQuery(summaryParams, {
    placeholderData: keepPreviousData,
  })
  const shopParams = useMemo(() => ({ page: 1, limit: 100, status: 'ACTIVE' as const }), [])
  const shops = useQuery({
    queryKey: shopKeys.list(shopParams),
    queryFn: () => listShops(shopParams),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const vendorParams = useMemo(() => ({ page: 1, limit: 100, status: 'ACTIVE' as const }), [])
  const vendors = useQuery({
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
    () => (vendors.data?.items ?? []).map((vendor) => ({ value: vendor.id, label: vendor.name })),
    [vendors.data],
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
    ({ dateFrom, dateTo }: DateRangeValue) =>
      updateUrlFilters({ dateFrom: dateFrom ?? '', dateTo: dateTo ?? '' }),
    [updateUrlFilters],
  )
  const openOrderModal = useCallback(
    (event: MouseEvent<HTMLElement>, orderId: string, modal: OrderModal) => {
      const target = event.currentTarget
      const rect = target.getBoundingClientRect()
      const anchor: PopupModalAnchor = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        width: rect.width,
        height: rect.height,
      }

      useOrderActionStore.getState().openOrderModal(orderId, modal, anchor)
    },
    [],
  )
  const handleClearFilters = useCallback(() => {
    setDefaultDates(getDefaultDateRange())
    updateUrlFilters({
      shopId: undefined,
      vendorId: undefined,
      stage: undefined,
      sort: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    })
  }, [setDefaultDates, updateUrlFilters])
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
    () => [
      {
        value: 'READY_FOR_SCALE',
        label: t('orders.statuses.READY_FOR_SCALE', { defaultValue: 'Ready for scale' }),
      },
      { value: 'IN_SCALE', label: t('orders.statuses.IN_SCALE', { defaultValue: 'In scale' }) },
      {
        value: 'QC_PENDING',
        label: t('orders.statuses.QC_PENDING', { defaultValue: 'QC pending' }),
      },
      {
        value: 'QC_REJECTED',
        label: t('orders.statuses.QC_REJECTED', { defaultValue: 'QC rejected' }),
      },
      {
        value: 'READY_TO_SEND_VENDOR',
        label: t('orders.statuses.READY_TO_SEND_VENDOR', { defaultValue: 'Ready to send vendor' }),
      },
      {
        value: 'SENT_TO_VENDOR',
        label: t('orders.statuses.SENT_TO_VENDOR', { defaultValue: 'Sent to vendor' }),
      },
      {
        value: 'TRACKING_PENDING',
        label: t('orders.statuses.TRACKING_PENDING', { defaultValue: 'Tracking pending' }),
      },
      { value: 'SHIPPED', label: t('orders.statuses.SHIPPED', { defaultValue: 'Shipped' }) },
      { value: 'DELIVERED', label: t('orders.statuses.DELIVERED', { defaultValue: 'Delivered' }) },
      {
        value: 'NEED_ADDRESS',
        label: t('orders.statuses.NEED_ADDRESS', { defaultValue: 'Need address' }),
      },
      { value: 'NEED_PSD', label: t('orders.statuses.NEED_PSD', { defaultValue: 'Need PSD' }) },
      {
        value: 'NEED_CUSTOMIZATION',
        label: t('orders.statuses.NEED_CUSTOMIZATION', { defaultValue: 'Need customization' }),
      },
      { value: 'OPEN_CASE', label: t('orders.statuses.OPEN_CASE', { defaultValue: 'Open case' }) },
      { value: 'CANCELLED', label: t('orders.statuses.CANCELLED', { defaultValue: 'Cancelled' }) },
    ],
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
              <Tooltip title={t('orders.actions.viewHistory')}>
                <Button
                  type="text"
                  size="small"
                  aria-label={t('orders.actions.viewHistory')}
                  icon={<HistoryOutlined />}
                  onClick={(event) =>
                    row.order?.id && openOrderModal(event, row.order.id, 'timeline')
                  }
                />
              </Tooltip>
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
              <Tooltip title={t('orders.actions.editCustomer')}>
                <Button
                  type="text"
                  size="small"
                  aria-label={t('orders.actions.editCustomer')}
                  icon={<EditOutlined />}
                  onClick={(event) =>
                    row.order?.id && openOrderModal(event, row.order.id, 'customer')
                  }
                />
              </Tooltip>
            ) : null}
            {canWriteOrder(row) && row.order?.status !== 'CANCELLED' ? (
              <Tooltip title={t('orders.actions.editAddress')}>
                <Button
                  type="text"
                  size="small"
                  aria-label={t('orders.actions.editAddress')}
                  icon={<EnvironmentOutlined />}
                  onClick={(event) =>
                    row.order?.id && openOrderModal(event, row.order.id, 'address')
                  }
                />
              </Tooltip>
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
            {canWriteOrder(row) && row.order?.status !== 'CANCELLED' ? (
              <Tooltip title={t('orders.actions.editShipping')}>
                <Button
                  type="text"
                  size="small"
                  aria-label={t('orders.actions.editShipping')}
                  icon={<TruckOutlined />}
                  onClick={(event) =>
                    row.order?.id && openOrderModal(event, row.order.id, 'shipping')
                  }
                />
              </Tooltip>
            ) : null}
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
        render: (_, row) =>
          formatMinorMoney(
            row.order?.pricing?.totalCostAmount ?? row.order?.pricing?.baseCostAmount,
            row.order?.pricing?.currency ?? 'USD',
            i18n.language === 'vi' ? 'vi-VN' : 'en-US',
          ),
      },
      {
        title: t('orders.columns.case'),
        width: 50,
        align: 'center',
        render: (_, row) => {
          const hasCase = Boolean(row.order?.caseStatus && row.order?.caseStatus !== 'NONE')

          if (canWriteOrder(row)) {
            return (
              <Tooltip title={t('orders.actions.manageCase')}>
                <Button
                  className={[styles.caseButton, hasCase ? styles.activeCaseIcon : undefined]
                    .filter(Boolean)
                    .join(' ')}
                  type="text"
                  size="small"
                  aria-label={t('orders.actions.manageCase')}
                  icon={<FileExclamationOutlined />}
                  onClick={(event) => row.order?.id && openOrderModal(event, row.order.id, 'case')}
                />
              </Tooltip>
            )
          }

          if (!hasCase) return '—'
          return (
            <Tooltip title={row.order?.caseTitle ?? t('orders.actions.manageCase')}>
              <span className={styles.caseIndicator} aria-label={t('orders.actions.manageCase')}>
                <FileExclamationOutlined className={styles.activeCaseIcon} />
              </span>
            </Tooltip>
          )
        },
      },
      {
        title: t('orders.sections.itemActions'),
        width: 64,
        align: 'center',
        render: (_, row) =>
          canWriteOrder(row) ? (
            <Tooltip title={t('orders.actions.replaceOrder')}>
              <Button
                type="text"
                size="small"
                aria-label={t('orders.actions.replaceOrder')}
                icon={<SwapOutlined />}
                onClick={(event) =>
                  row.order?.id && openOrderModal(event, row.order.id, 'replacement')
                }
              />
            </Tooltip>
          ) : (
            '—'
          ),
      },
    ],
    [canSortBySla, canWriteOrder, defaultSort, i18n.language, openOrderModal, sort, t],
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
      <OrderActionModalsContainer orderItems={orderItems} loadDetail={!recordId} />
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
