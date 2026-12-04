import 'dayjs/locale/vi'

import { type MouseEvent, useCallback, useDeferredValue, useMemo, useState } from 'react'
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
  TruckOutlined,
} from '@ant-design/icons'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { Button, Space, Tooltip } from 'antd'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import { vendorKeys } from '@/features/portal/vendors/api/vendorKeys'
import { canUseScopedPermission } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  DataFreshness,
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

import { downloadOrdersCsv, type OrderWorkbenchRow } from '../api/orderApi'
import { OrderActionModalsContainer } from '../components/OrderActionModalsContainer'
import { type OrderModal, useOrderActionStore } from '../hooks/useOrderActionStore'
import { useOrderSummaryQuery } from '../hooks/useOrderSummaryQuery'
import { useOrderWorkbenchQuery } from '../hooks/useOrderWorkbenchQuery'
import {
  formatMinorMoney,
  formatOrderStatusLabel,
  getOrderBottleneckStage,
  orderStatusTone,
} from './orderPresentation'
import { OrderWorkbenchExpandedRow } from './OrderWorkbenchExpandedRow'
import { OrderWorkbenchFilterBar } from './OrderWorkbenchFilterBar'
import styles from './OrderWorkbenchPage.module.scss'

dayjs.extend(relativeTime)

const TABS = [
  'ALL',
  'NEW_ORDER',
  'NO_COST_CENTER',
  'NO_PSD',
  'PAYMENT_PENDING',
  'IN_PROGRESS',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'OPEN_CASE',
] as const
type TabKey = (typeof TABS)[number]
type OrderUrlFilter = 'tab' | 'stage' | 'shopId' | 'vendorId' | keyof DateRangeValue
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

const MACRO_TERMINAL_OR_HOLD = new Set([
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
  'FAILED',
  'ON_HOLD',
])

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
  const [defaultDates, setDefaultDates] = useState(getDefaultDateRange)
  const dateFrom = searchParams.get('dateFrom')
  const dateTo = searchParams.get('dateTo')
  const dates = useMemo(() => {
    const validFrom = readOrderUrlDate(dateFrom)
    const validTo = readOrderUrlDate(dateTo)
    const explicitlyUnbounded = !dateFrom && !dateTo && (dateFrom === '' || dateTo === '')

    return validFrom || validTo || explicitlyUnbounded
      ? { dateFrom: validFrom, dateTo: validTo }
      : defaultDates
  }, [dateFrom, dateTo, defaultDates])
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
  const summaryParams = useMemo(
    () => ({
      page: 1,
      limit: 1,
      search: deferredSearch,
      shopId,
      vendorId,
      salesChannelCode,
      ...dates,
    }),
    [dates, deferredSearch, salesChannelCode, shopId, vendorId],
  )
  const orders = useOrderWorkbenchQuery(
    recordId ? { page: 1, limit: 1, tab: 'ALL', recordId } : params,
  )
  const refreshOrders = () => {
    void orders.refetch()
  }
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
    },
    [setPage, setSearchParams],
  )
  const onSearchChange = useCallback(
    (value: string) => {
      setSearch(value)
      setPage(1)
    },
    [setPage],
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
      dateFrom: undefined,
      dateTo: undefined,
    })
  }, [updateUrlFilters])
  const orderItems = useMemo(() => {
    const items = orders.data?.items ?? []
    if (tab === 'NO_COST_CENTER') {
      return items.filter((row) => row.order?.status !== 'CANCELLED')
    }
    return items
  }, [orders.data?.items, tab])

  // R2: memoize tab items — avoids recreating array on every render
  const tabItems = useMemo(
    () =>
      TABS.map((key) => {
        let count = summary.data?.tabCounts?.[key]
        if (key === 'NO_COST_CENTER' && tab === 'NO_COST_CENTER' && orderItems.length === 0) {
          count = 0
        }
        return {
          key,
          label: (
            <UiTabLabel count={count} active={tab === key}>
              {t(`orders.tabs.${key}`)}
            </UiTabLabel>
          ),
        }
      }),
    [orderItems.length, summary.data, tab, t],
  )
  // R2: memoize expandedRowKeys — avoids .map() on every render
  const expandedRowKeys = useMemo(
    () => orderItems.map((row) => row.order?.id).filter(Boolean) as string[],
    [orderItems],
  )
  const hasActiveFilters = Boolean(shopId || vendorId || stage || dates.dateFrom || dates.dateTo)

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
  const pagination = useMemo(() => {
    const rawTotal = orders.data?.pagination.total ?? orders.data?.items.length ?? 0
    const total =
      tab === 'NO_COST_CENTER' && orderItems.length < (orders.data?.items?.length ?? 0)
        ? orderItems.length
        : rawTotal
    return {
      current: page,
      pageSize,
      total,
    }
  }, [orders.data?.items, orders.data?.pagination, orderItems, page, pageSize, tab])
  const handlePageChange = useCallback(
    (nextPage: number, nextPageSize: number) => {
      setPage(nextPageSize === pageSize ? nextPage : 1)
      setPageSize(nextPageSize)
    },
    [pageSize, setPage],
  )
  const renderExpandedRow = useCallback(
    (row: OrderWorkbenchRow) => {
      const canWrite = canWriteOrder(row)
      return (
        <OrderWorkbenchExpandedRow
          row={row}
          canWrite={canWrite}
          canOperate={canWrite && row.order?.status !== 'CANCELLED'}
        />
      )
    },
    [canWriteOrder],
  )

  const renderOrderDate = useCallback(
    (value?: string | null) => <FormattedDateTime value={value} />,
    [],
  )

  const columns = useMemo<TableColumnsType<OrderWorkbenchRow>>(
    () => [
      {
        title: t('orders.columns.order'),
        width: 180,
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
        width: 160,
        render: (_, row) => {
          const isMacroTerminalOrHold = MACRO_TERMINAL_OR_HOLD.has(row.order?.status ?? '')

          const bottleneck =
            !isMacroTerminalOrHold && row.items?.length
              ? getOrderBottleneckStage(row.items, t)
              : null

          const tagStatus = bottleneck ? bottleneck.tone : orderStatusTone(row.order?.status)
          const tagLabel = bottleneck
            ? bottleneck.displayLabel
            : formatOrderStatusLabel(row.order?.status, t)

          const statusTag = <StatusTag status={tagStatus}>{tagLabel}</StatusTag>

          return (
            <Space size={4}>
              {bottleneck && bottleneck.totalItems > 1 ? (
                <Tooltip
                  title={
                    <div style={{ maxWidth: 320, padding: '2px 0' }}>
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>
                        {t('orders.itemBreakdownTitle', {
                          defaultValue: `Chi tiết theo item (${bottleneck.totalItems} items):`,
                          count: bottleneck.totalItems,
                        })}
                      </div>
                      {bottleneck.itemsBreakdown.map((item, idx) => (
                        <div key={item.id || idx} style={{ fontSize: 12, lineHeight: '18px' }}>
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
                  }
                >
                  {statusTag}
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
            </Space>
          )
        },
      },
      {
        title: t('orders.columns.orderedAt'),
        width: 140,
        render: (_, row) => renderOrderDate(row.order?.orderedAt),
      },
      {
        title: t('orders.columns.importedAt'),
        width: 140,
        render: (_, row) => renderOrderDate(row.order?.createdAt),
      },
      {
        title: t('orders.columns.customer'),
        width: 180,
        render: (_, row) => (
          <Space size={4}>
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
          </Space>
        ),
      },
      {
        title: t('orders.columns.shipping'),
        width: 150,
        render: (_, row) => (
          <Space size={4}>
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
          </Space>
        ),
      },
      {
        title: t('orders.columns.shop'),
        width: 140,
        render: (_, row) => row.order?.shop?.name ?? '—',
      },
      {
        title: t('orders.columns.totalCost'),
        width: 130,
        render: (_, row) =>
          formatMinorMoney(
            row.order?.pricing?.totalCostAmount ?? row.order?.pricing?.baseCostAmount,
            row.order?.pricing?.currency ?? 'USD',
            i18n.language === 'vi' ? 'vi-VN' : 'en-US',
          ),
      },
      // {
      //   title: t('orders.columns.handling'),
      //   width: 150,
      //   render: (_, row) => {
      //     if (!row.order.shipByDate) return '—'
      //     const shipBy = dayjs(row.order.shipByDate).locale(i18n.language === 'vi' ? 'vi' : 'en')

      //     return (
      //       <Space direction="vertical" size={0}>
      //         <Typography.Text>
      //           {shipBy.format(i18n.language === 'vi' ? 'DD/MM/YYYY' : 'MMM D, YYYY')}
      //         </Typography.Text>
      //         <Typography.Text type={shipBy.isBefore(dayjs()) ? 'danger' : 'secondary'}>
      //           ({shipBy.fromNow()})
      //         </Typography.Text>
      //       </Space>
      //     )
      //   },
      // },
      {
        title: t('orders.columns.case'),
        width: 70,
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
        width: '6%',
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
    [canWriteOrder, i18n.language, openOrderModal, renderOrderDate, t],
  )

  return (
    <section className={styles.page}>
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

        <DataFreshness onRefresh={refreshOrders} loading={orders.isFetching} />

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
        <CoreDataTable
          fillViewport
          className={styles.table}
          rowKey={(row) => row.order?.id ?? row.order?.externalOrderId ?? ''}
          columns={columns}
          dataSource={orderItems}
          loading={orders.isFetching}
          scroll={{ x: 1460 }}
          pagination={{
            ...pagination,
            onChange: handlePageChange,
          }}
          expandable={{
            expandedRowKeys,
            showExpandColumn: false,
            expandedRowRender: renderExpandedRow,
          }}
        />
      </div>
      <OrderActionModalsContainer orderItems={orderItems} />
    </section>
  )
}

export default OrderWorkbenchPage
