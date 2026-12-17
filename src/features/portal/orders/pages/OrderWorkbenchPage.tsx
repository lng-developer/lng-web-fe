import { ApiError } from '@/shared/api/apiError'
import { memo, type ReactNode, useEffect, useCallback, useMemo, useState } from 'react'
import { useCurrentAccount } from '@/shared/auth/useAuthStore'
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
import { useMutation, useQuery } from '@tanstack/react-query'
import type { TableColumnsType, TableProps } from 'antd'
import { Button, Space, Tooltip, Typography } from 'antd'

import {
  registerOrderSearch,
  sessionReturn,
  forgetSessionReturn,
} from '@/shared/auth/sessionResume'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { ShippingSlaCell } from '@/features/portal/components/ShippingSlaCell'
import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import { vendorKeys } from '@/features/portal/vendors/api/vendorKeys'
import {
  canUseScopedPermission,
  useHasAnyPermission,
  canAccessTogether,
  useActionAccess,
} from '@/shared/auth/permissions'
import {
  dateRangeToCalendarDays,
  normalizeCalendarRange,
  resolveCalendarDateRange,
  useOnReportTimeZoneChange,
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
  useBatchSearch,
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
  const [initial] = useState(() => sessionReturn(account?.account?.id)?.orders)
  const [search, setSearch] = useState(initial?.search ?? '')
  useEffect(() => {
    forgetSessionReturn()
  }, [])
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

    return validFrom || validTo || explicitlyUnbounded
      ? resolveCalendarDateRange(
          normalizeCalendarRange({ dateFrom: validFrom, dateTo: validTo }, timeZone),
          timeZone,
        )
      : getDefaultDateRange(7, undefined, timeZone)
  }, [dateFrom, dateTo, timeZone])
  const authAccount = useCurrentAccount()
  const can = useActionAccess()
  const exportScope = shopId ? { scopeType: 'shop', scopeId: shopId } : undefined
  const canExport = canAccessTogether(
    authAccount,
    ['ORDERS:EXPORT', 'ORDERS:LIST'],
    true,
    exportScope,
  )
  const canWriteOrder = useCallback(
    (row: OrderWorkbenchRow) =>
      canUseScopedPermission(account, 'ORDERS:WRITE', {
        scopeType: 'shop',
        scopeId: row.order?.shopId ?? row.order?.shop?.id,
      }),
    [account],
  )
  const canOrder = useCallback(
    (row: OrderWorkbenchRow, action: string, legacy = canWriteOrder(row)) =>
      can(action, legacy, {
        scopeType: 'shop',
        scopeId: row.order?.shopId ?? row.order?.shop?.id,
      }),
    [can, canWriteOrder],
  )
  const [selection, setSelection] = useState<{ scope: string; keys: string[] }>({
    scope: '',
    keys: [],
  })
  const onSearchChange = useCallback(
    (value: string) => {
      if (recordId) {
        const next = new URLSearchParams(searchParams)
        next.delete('resourceId')
        setSearchParams(next, { replace: true })
      }
      setSearch(value)
      setPage(1)
      setSelection({ scope: '', keys: [] })
    },
    [recordId, searchParams, setPage, setSearch, setSearchParams, setSelection],
  )
  const batch = useBatchSearch({ search, onSearchChange, initial })
  useEffect(
    () =>
      registerOrderSearch(() => ({
        search,
        batch: batch.snapshot,
        dateSelected: Boolean((search || batch.snapshot) && !batch.allTime),
      })),
    [search, batch.snapshot, batch.allTime],
  )
  const { selectDate, clear: clearBatch } = batch
  const filters = {
    stage,
    search,
    shopId,
    vendorId,
    salesChannelCode,
    ...batch.params,
    ...(!batch.allTime && dates),
  }
  const params = { ...filters, page, limit: pageSize, tab }
  const selectionScope = JSON.stringify({ ...params, recordId, sort })
  const selectedKeys = selection.scope === selectionScope ? selection.keys : []
  useOnReportTimeZoneChange(() => {
    setPage(1)
    setSelection({ scope: '', keys: [] })
  })
  const [batchEntries, setBatchEntries] = useState<ProductionRecheckEntry[] | null>(null)
  const orders = useOrderWorkbenchQuery(
    recordId ? orderWorkbenchDetailParams(recordId) : { ...params, sort, view: 'table' },
  )
  const summary = useOrderSummaryQuery({ ...filters, page: 1, limit: 1 })
  const shops = useActiveShops(can('SHOPS:LIST', true) || can('SHOPS:LOOKUP', false))
  const vendorParams = useMemo(() => ({ page: 1, limit: 100, status: 'ACTIVE' as const }), [])
  const legacyReadVendors = useHasAnyPermission(['VENDORS:READ'], { globalOnly: true })
  const canReadVendors = can('VENDORS:LIST', legacyReadVendors, { scopeType: 'global' })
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
      selectDate()
      const { dateFrom, dateTo } = dateRangeToCalendarDays(range, timeZone)
      updateUrlFilters({ dateFrom: dateFrom ?? '', dateTo: dateTo ?? '' })
    },
    [selectDate, timeZone, updateUrlFilters],
  )
  const removeDate = () => {
    batch.resetDate()
    updateUrlFilters({ dateFrom: '', dateTo: '' })
  }
  const renderOrderAction = useCallback(
    (
      orderId: string | undefined,
      modal: OrderModal,
      label: string,
      icon: ReactNode,
      className?: string,
    ) => (
      <Tooltip title={label}>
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
    clearBatch()
    setSearch('')
    updateUrlFilters({
      shopId: undefined,
      vendorId: undefined,
      stage: undefined,
      sort: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    })
  }, [clearBatch, setSearch, updateUrlFilters])
  const orderItems = orders.data?.items ?? EMPTY_ORDER_ROWS
  const canBatchRecheck = orderItems.some(
    (row) => row.items?.length && canRecheckOrderProduction(row, account),
  )
  const summaryCounts = summary.data?.tabCounts
  const workbenchTotal =
    orders.data?.pagination.total ?? (recordId ? undefined : summaryCounts?.[tab])
  const activeTabCount = recordId ? undefined : workbenchTotal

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

  const stageOptions = useMemo(
    () => STAGES.map((value) => ({ value, label: t(`orders.statuses.${value}`) })),
    [t],
  )
  const feedbackFilters: { label: string; remove: () => void }[] = []
  if (shopId)
    feedbackFilters.push({
      label: shopOptions.find((o) => o.value === shopId)?.label || t('orders.filters.shop'),
      remove: () => onShopChange(),
    })
  if (vendorId)
    feedbackFilters.push({
      label: vendorOptions.find((o) => o.value === vendorId)?.label || t('orders.filters.vendor'),
      remove: () => onVendorChange(),
    })
  if (stage)
    feedbackFilters.push({
      label: stageOptions.find((o) => o.value === stage)?.label || stage,
      remove: () => onStageChange(),
    })
  if (tab !== 'ALL')
    feedbackFilters.push({ label: t('orders.tabs.' + tab), remove: () => onTabChange('ALL') })
  if (!batch.allTime && (dates.dateFrom || dates.dateTo))
    feedbackFilters.push({ label: t('common.date'), remove: removeDate })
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
          canAdjustCost={canUseScopedPermission(account, 'FINANCE:WRITE', {
            scopeType: 'shop',
            scopeId: row.order?.shopId ?? row.order?.shop?.id,
          })}
          canOperate={canWrite && row.order?.status !== 'CANCELLED'}
        />
      )
    },
    [account, canWriteOrder, recordId],
  )
  const expandable = useMemo(
    () => ({
      expandedRowKeys: orderItems
        .filter((row) => canOrder(row, 'ORDERS:READ', true))
        .map((row) => row.order?.id)
        .filter(Boolean) as string[],
      showExpandColumn: false,
      expandedRowRender: renderExpandedRow,
    }),
    [canOrder, orderItems, renderExpandedRow],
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

          const displayStatus = row.order?.displayStatus ?? bottleneck?.bottleneckStage ?? status
          const tagStatus = orderStatusTone(displayStatus)
          const tagLabel =
            bottleneck?.bottleneckStage === displayStatus
              ? bottleneck.displayLabel
              : formatOrderStatusLabel(displayStatus, t)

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
              {canOrder(row, 'ORDERS:READ_TIMELINE', true) &&
                renderOrderAction(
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
            <span>
              {canOrder(row, 'ORDERS:READ_PII', true) ? (row.order?.buyer?.name ?? '—') : '—'}
            </span>
            {row.order?.addressValidationStatus === 'VALID' ? (
              <Tooltip title={t('orders.sections.shippingAddress')}>
                <CheckCircleFilled className={styles.validIcon} />
              </Tooltip>
            ) : null}
            {row.order?.status !== 'CANCELLED' &&
            canOrder(row, 'ORDERS:READ_PII', true) &&
            canOrder(row, 'ORDERS:READ', true) ? (
              <>
                {canOrder(row, 'ORDERS:UPDATE_BUYER') &&
                  renderOrderAction(
                    row.order?.id,
                    'customer',
                    t('orders.actions.editCustomer'),
                    <EditOutlined />,
                  )}
                {[
                  'ORDERS:UPDATE_ADDRESS',
                  'ORDERS:OVERRIDE_ADDRESS',
                  'ORDERS:VALIDATE_ADDRESS',
                ].some((code) => canOrder(row, code)) &&
                  renderOrderAction(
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
            {canOrder(row, 'ORDERS:READ', true) &&
            canOrder(row, 'ORDERS:UPDATE_SHIPPING_SERVICE') &&
            row.order?.status !== 'CANCELLED'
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
        width: 50,
        align: 'center',
        render: (_, row) => {
          const hasCase = Boolean(row.order?.caseStatus && row.order?.caseStatus !== 'NONE')

          if (canOrder(row, 'ORDER_CASES:READ')) {
            return renderOrderAction(
              row.order?.id,
              'case',
              t('orders.actions.manageCase'),
              <FileExclamationOutlined />,
              hasCase ? `${styles.caseButton} ${styles.activeCaseIcon}` : styles.caseButton,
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
          canOrder(row, 'ORDERS:READ', true) && canOrder(row, 'ORDERS:REPLACE_ORDER')
            ? renderOrderAction(
                row.order?.id,
                'replacement',
                t('orders.actions.replaceOrder'),
                <SwapOutlined />,
              )
            : '—',
      },
    ],
    [canSortBySla, canOrder, defaultSort, i18n.language, renderOrderAction, sort, t],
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
        {canExport ? (
          <Button
            icon={<DownloadOutlined />}
            loading={exportOrders.isPending}
            onClick={() => exportOrders.mutate()}
          >
            {t('orders.export.button')}
          </Button>
        ) : null}
      </div>
      <OrderWorkbenchFilterBar
        search={search}
        batch={batch}
        batchMatched={orders.isPlaceholderData ? undefined : orders.data?.batchMatched}
        shopId={shopId}
        vendorId={vendorId}
        stage={stage}
        dates={batch.allTime ? {} : dates}
        timeZone={timeZone}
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
        {recordId && !orders.error && !orders.isPending && !orders.data?.items.length ? (
          <FeedbackAlert type="warning" title={t('notifications.resourceUnavailable')} />
        ) : null}
        {orders.error &&
        (recordId ||
          orderItems.length ||
          !(
            orders.error instanceof ApiError &&
            (orders.error.status === 403 || (orders.error.status ?? 0) >= 500)
          )) ? (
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
          feedback={
            recordId
              ? undefined
              : {
                  control: batch,
                  query: orders,
                  orders: true,
                  filters: feedbackFilters,
                  removeFilters: () => {
                    batch.resetDate()
                    updateUrlFilters({
                      shopId: undefined,
                      vendorId: undefined,
                      stage: undefined,
                      tab: undefined,
                      dateFrom: '',
                      dateTo: '',
                    })
                  },
                }
          }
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
