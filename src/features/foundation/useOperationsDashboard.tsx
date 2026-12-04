import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'

import { getListingSummary, listListings } from '@/features/portal/catalog/api/catalogApi'
import { formatOrderStatusLabel } from '@/features/portal/orders'
import {
  getOrderSummary,
  listOrderWorkbench,
  type OrderWorkbenchRow,
} from '@/features/portal/orders/api/orderApi'
import {
  getBuyerInsights,
  listAdsDaily,
  listFinanceBySeller,
  getOperationsOverview,
  listFinanceDailyProfit,
  listFinanceSellerDaily,
  listVendorPerformance,
} from '@/features/portal/reports/api/reportApi'
import { getPermissions } from '@/shared/auth/session'

import { buildCashFlowRows, buildDashboardChannels } from './operationsDashboardFinance'
import { formatDashboardDate, numberOf } from './operationsDashboardFormatters'

export type ChartDatum = { label: string; value: number }

export type TimelinePoint = {
  date: string
  displayDate: string
  revenue: number
  incomeGrowth: number | null
  orderCount: number
}

export type TopCategoryItem = {
  id: string
  name: string
  salesAmount: string
  orderCount: number
  imageUrl?: string | null
  growthPercent?: number
  preset?: 'blue' | 'purple' | 'pink' | 'amber'
}
export type TopSeller = {
  id: string
  name: string
  revenueAmount: number
  previousRevenue?: number
  currency: string | null
  itemCount: number
}

export type OperationalIssue = {
  key: string
  labelKey: string
  count: number
  href: string
}

const NON_STATUS_ORDER_TAB_KEYS = new Set(['ALL', 'OPEN_CASE'])

export function useOperationsDashboard(
  dateFrom?: string,
  dateTo?: string,
  loadOperationalHealth = true,
  salesChannelCode?: string,
) {
  const { t, i18n } = useTranslation()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')

  const permissions = getPermissions()
  const permissionSet = new Set(permissions.map((permission) => permission.toUpperCase()))
  const canOrders = permissionSet.has('ORDERS:READ') || permissionSet.has('ORDERS:WRITE')
  const canCatalog = permissionSet.has('CATALOG:READ') || permissionSet.has('CATALOG:WRITE')
  const canFinance = permissionSet.has('FINANCE:READ') || permissionSet.has('FINANCE:WRITE')
  const canReports = permissionSet.has('REPORTS:READ')

  const orderParams = useMemo(
    () => ({ page: 1, limit: 12, dateFrom, dateTo, salesChannelCode }),
    [dateFrom, dateTo, salesChannelCode],
  )

  const orderSummary = useQuery({
    queryKey: ['foundation', 'orders', 'summary', dateFrom, dateTo, salesChannelCode],
    queryFn: () => getOrderSummary(orderParams),
    enabled: canOrders,
    staleTime: 60_000,
  })

  const recentOrders = useQuery({
    queryKey: ['foundation', 'orders', 'recent', dateFrom, dateTo, salesChannelCode],
    queryFn: () => listOrderWorkbench(orderParams),
    enabled: canOrders,
    staleTime: 60_000,
  })

  const listingSummary = useQuery({
    queryKey: ['foundation', 'catalog', 'summary', salesChannelCode],
    queryFn: () => getListingSummary({ salesChannelCode }),
    enabled: canCatalog,
    staleTime: 60_000,
  })

  const topListings = useQuery({
    queryKey: ['foundation', 'catalog', 'top-listings', salesChannelCode],
    queryFn: () => listListings({ page: 1, limit: 8, sort: 'quantitySoldDesc', salesChannelCode }),
    enabled: canCatalog,
    staleTime: 60_000,
  })

  const buyerInsights = useQuery({
    queryKey: ['foundation', 'buyers', 'insights', dateFrom, dateTo, salesChannelCode],
    queryFn: () => getBuyerInsights({ dateFrom, dateTo, salesChannelCode }),
    enabled: canReports,
    staleTime: 60_000,
  })

  const reportFilters = useMemo(
    () => ({ dateFrom, dateTo, salesChannelCode, dateBasis: 'ORDERED_AT' as const }),
    [dateFrom, dateTo, salesChannelCode],
  )

  const finance = useQuery({
    queryKey: ['foundation', 'finance', reportFilters],
    queryFn: () => listFinanceDailyProfit(reportFilters),
    enabled: canFinance,
    staleTime: 60_000,
  })
  const incompleteChannels = useMemo(
    () =>
      [
        ...new Set(
          (finance.data ?? [])
            .filter(
              (row) =>
                row.itemCount > 0 && (row.totalCostAmount == null || row.grossProfitAmount == null),
            )
            .flatMap((row) => (row.salesChannelCode ? [row.salesChannelCode] : [])),
        ),
      ].sort(),
    [finance.data],
  )
  const dailyDetails = useQuery({
    queryKey: ['foundation', 'finance', 'partial-daily', reportFilters, incompleteChannels],
    queryFn: ({ signal }) =>
      Promise.all(
        incompleteChannels.map(async (code) => ({
          code,
          rows: await listFinanceSellerDaily({ ...reportFilters, salesChannelCode: code }, signal),
        })),
      ),
    enabled: canFinance && incompleteChannels.length > 0,
    staleTime: 60_000,
  })
  const adsDaily = useQuery({
    queryKey: ['foundation', 'ads-daily', reportFilters],
    queryFn: ({ signal }) => listAdsDaily(reportFilters, signal),
    enabled: canFinance,
    staleTime: 60_000,
  })
  const sellerPerformance = useQuery({
    queryKey: ['foundation', 'finance', 'by-seller', reportFilters],
    queryFn: () => listFinanceBySeller(reportFilters),
    enabled: canFinance,
    staleTime: 60_000,
  })

  const hasPreviousRange = Boolean(dateFrom && dateTo)
  const previousDateFrom = dateFrom ? dayjs(dateFrom).subtract(7, 'day').toISOString() : undefined
  const previousDateTo = dateTo ? dayjs(dateTo).subtract(7, 'day').toISOString() : undefined
  const previousFilters = {
    ...reportFilters,
    dateFrom: previousDateFrom,
    dateTo: previousDateTo,
  }
  const previousOrders = useQuery({
    queryKey: [
      'foundation',
      'orders',
      'summary',
      previousDateFrom,
      previousDateTo,
      salesChannelCode,
    ],
    queryFn: ({ signal }) =>
      getOrderSummary(
        { ...orderParams, dateFrom: previousDateFrom, dateTo: previousDateTo },
        signal,
      ),
    enabled: canOrders && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousBuyers = useQuery({
    queryKey: [
      'foundation',
      'buyers',
      'insights',
      previousDateFrom,
      previousDateTo,
      salesChannelCode,
    ],
    queryFn: ({ signal }) => getBuyerInsights(previousFilters, signal),
    enabled: canReports && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousFinance = useQuery({
    queryKey: ['foundation', 'finance', previousFilters],
    queryFn: ({ signal }) => listFinanceDailyProfit(previousFilters, signal),
    enabled: canFinance && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousAds = useQuery({
    queryKey: ['foundation', 'ads-daily', previousFilters],
    queryFn: ({ signal }) => listAdsDaily(previousFilters, signal),
    enabled: canFinance && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousSellers = useQuery({
    queryKey: ['foundation', 'finance', 'by-seller', previousFilters],
    queryFn: ({ signal }) => listFinanceBySeller(previousFilters, signal),
    enabled: canFinance && hasPreviousRange && Boolean(sellerPerformance.data?.length),
    staleTime: 60_000,
  })

  const operationsOverview = useQuery({
    queryKey: ['foundation', 'operations', reportFilters],
    queryFn: () => getOperationsOverview(reportFilters),
    enabled: canReports && loadOperationalHealth,
    staleTime: 60_000,
  })

  const vendorPerformance = useQuery({
    queryKey: ['foundation', 'vendor-performance', reportFilters],
    queryFn: () => listVendorPerformance(reportFilters),
    enabled: canReports && loadOperationalHealth,
    staleTime: 60_000,
  })

  const sellerKey = (seller: NonNullable<typeof sellerPerformance.data>[number]) =>
    [seller.sellerEmployeeCode || seller.sellerName, seller.currency].join('|')
  const previousSellerRevenue = new Map(
    (previousSellers.data ?? []).map((seller) => [sellerKey(seller), seller.revenueAmount]),
  )
  const topSellers: TopSeller[] = (sellerPerformance.data ?? [])
    .filter(
      (seller) =>
        (seller.sellerEmployeeCode || seller.sellerName) &&
        seller.sellerEmployeeCode !== 'UNASSIGNED' &&
        seller.revenueAmount > 0,
    )
    .sort((left, right) => right.revenueAmount - left.revenueAmount)
    .slice(0, 6)
    .map((seller) => ({
      id: sellerKey(seller),
      name: seller.sellerName || seller.sellerEmployeeCode || t('common.unknown'),
      revenueAmount: seller.revenueAmount,
      previousRevenue: previousSellerRevenue.get(sellerKey(seller)),
      currency: seller.currency,
      itemCount: seller.itemCount,
    }))

  const tabCounts = orderSummary.data?.tabCounts ?? {}
  const orderStatusEntries = Object.entries(tabCounts).filter(
    ([key]) => !NON_STATUS_ORDER_TAB_KEYS.has(key.toUpperCase()),
  )
  const allOrderCount = tabCounts.ALL ?? tabCounts.all
  const orderTotal = numberOf(allOrderCount)

  const listingTotal = numberOf(listingSummary.data?.totalListingCount) || 0

  const orderStatus = orderStatusEntries
    .map(([key, value]) => ({
      label: t(`orders.tabs.${key}`, { defaultValue: formatOrderStatusLabel(key, t) }),
      value: numberOf(value),
      previousValue: previousOrders.data ? numberOf(previousOrders.data.tabCounts[key]) : undefined,
    }))
    .filter((item) => item.value > 0)
    .sort((left, right) => right.value - left.value)
    .slice(0, 3)

  const rangeStart = dateFrom ? dayjs(dateFrom).toDate() : dayjs().startOf('month').toDate()
  const rangeEnd = dateTo ? dayjs(dateTo).toDate() : dayjs().toDate()

  // Timeline points for Summary chart (100% real data from finance reports)
  const timelinePoints: TimelinePoint[] = useMemo(() => {
    if (finance.data && finance.data.length > 0) {
      return finance.data.map((row) => ({
        date: row.date,
        displayDate: dayjs(row.date).format('D MMM'),
        revenue: Math.round(row.revenueAmount / 100),
        incomeGrowth:
          row.grossProfitAmount === null ? null : Math.round(row.grossProfitAmount / 100),
        orderCount: row.itemCount || 0,
      }))
    }
    return []
  }, [finance.data])

  const cashFlowRows = useMemo(
    () => buildCashFlowRows(finance.data ?? [], dailyDetails.data ?? []),
    [dailyDetails.data, finance.data],
  )

  const channelCharts = useMemo(
    () => buildDashboardChannels(finance.data ?? [], adsDaily.data ?? []),
    [finance.data, adsDaily.data],
  )
  const previousChannelCharts = useMemo(
    () => buildDashboardChannels(previousFinance.data ?? [], previousAds.data ?? []),
    [previousFinance.data, previousAds.data],
  )
  const summaryCurrency =
    channelCharts.revenue.length === 1 ? channelCharts.revenue[0].currency : null
  const previousRevenue = previousChannelCharts.revenue.find(
    ({ currency }) => currency === summaryCurrency,
  )?.total
  const sumCompleteProfit = (rows: typeof finance.data) => {
    const currencyRows = (rows ?? []).filter(
      (row) => (row.currency || 'USD') === summaryCurrency && row.itemCount > 0,
    )
    return currencyRows.length > 0 && currencyRows.every((row) => row.grossProfitAmount != null)
      ? currencyRows.reduce((sum, row) => sum + (row.grossProfitAmount ?? 0), 0) / 100
      : null
  }

  // Filtered recent orders
  const allRecentOrders: OrderWorkbenchRow[] = useMemo(
    () => recentOrders.data?.items ?? [],
    [recentOrders.data?.items],
  )
  const filteredRecentOrders = useMemo(() => {
    return allRecentOrders.filter((row) => {
      if (selectedStatus !== 'all') {
        const orderStatusNorm = String(row.order.status || '').toLowerCase()
        if (orderStatusNorm !== selectedStatus.toLowerCase()) return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const orderId = String(row.order.externalOrderId || row.order.id).toLowerCase()
        const title = String(row.items[0]?.item.title || '').toLowerCase()
        const sku = String(row.items[0]?.item.sku || '').toLowerCase()
        if (!orderId.includes(q) && !title.includes(q) && !sku.includes(q)) return false
      }
      return true
    })
  }, [allRecentOrders, searchQuery, selectedStatus])

  const operationalIssueDefs: [string, string, number | undefined, string][] = [
    [
      'mapping',
      'needsMapping',
      operationsOverview.data?.orderItemsByStatus.MAPPING_PENDING,
      '/portal/mapping',
    ],
    [
      'production',
      'needsProduction',
      operationsOverview.data?.orderItemsByStatus.NEED_PRODUCTION,
      '/portal/production',
    ],
    [
      'qc-rejected',
      'qcRejected',
      operationsOverview.data?.orderItemsByStatus.QC_REJECTED,
      '/portal/production',
    ],
    [
      'vendor-submission',
      'vendorSubmitFailed',
      operationsOverview.data?.vendorSubmissionsByStatus.FAILED,
      '/portal/vendor-submissions',
    ],
    [
      'tracking',
      'trackingPending',
      operationsOverview.data?.shipmentsByStatus.TRACKING_PENDING,
      '/portal/shipments',
    ],
    [
      'shipment-exception',
      'shipmentException',
      operationsOverview.data?.shipmentsByStatus.EXCEPTION,
      '/portal/shipments',
    ],
  ]
  const operationalIssues: OperationalIssue[] = operationalIssueDefs
    .map(([key, labelKey, count, href]) => ({ key, labelKey, count: numberOf(count), href }))
    .filter((issue) => issue.count > 0)
  const vendorFailures = (vendorPerformance.data?.items ?? [])
    .filter((vendor) => vendor.failedCount > 0)
    .sort((left, right) => right.failedCount - left.failedCount)
    .slice(0, 3)
  const hasQueryError = [
    orderSummary,
    recentOrders,
    listingSummary,
    topListings,
    buyerInsights,
    dailyDetails,
    adsDaily,
    finance,
    sellerPerformance,
    operationsOverview,
    vendorPerformance,
  ].some((query) => query.isError)

  return {
    value: {
      canViewDashboard: canOrders || canCatalog,
      dateRangeLabel: `${formatDashboardDate(rangeStart, i18n.language)} - ${formatDashboardDate(rangeEnd, i18n.language)}`,
      displayedOrderTotal: orderSummary.data ? orderTotal : null,
      orderStatus,
      listingSummary: listingSummary.data,
      listingTotal: listingSummary.data ? listingTotal : null,
      buyerInsights: buyerInsights.data,
      previousOrderTotal: previousOrders.data?.tabCounts.ALL ?? previousOrders.data?.tabCounts.all,
      previousBuyers: previousBuyers.data,
      previousPeriodLabel:
        previousDateFrom && previousDateTo
          ? [previousDateFrom, previousDateTo]
              .map((date) => formatDashboardDate(new Date(date), i18n.language))
              .join(' – ')
          : undefined,
      summaryComparison: {
        currency: summaryCurrency,
        revenue: summaryCurrency ? channelCharts.revenue[0].total : null,
        previousRevenue,
        grossProfit: sumCompleteProfit(finance.data),
        previousGrossProfit: sumCompleteProfit(previousFinance.data),
      },
      canReports,
      hasQueryError,
      operationalIssues,
      vendorFailures,
      timelinePoints,
      cashFlowRows,
      channelCharts,
      previousChannelCharts,
      financeLoading: canFinance && finance.isPending,
      adsLoading: canFinance && adsDaily.isPending,
      topSellers,
      topListings: topListings.data?.items ?? [],
      filteredRecentOrders,
      searchQuery,
      selectedStatus,
    },
    handle: {
      setSearchQuery,
      setSelectedStatus,
      refetch: () => {
        for (const query of [
          orderSummary,
          recentOrders,
          listingSummary,
          topListings,
          buyerInsights,
          finance,
          dailyDetails,
          adsDaily,
          sellerPerformance,
          operationsOverview,
          vendorPerformance,
          previousOrders,
          previousBuyers,
          previousFinance,
          previousAds,
          previousSellers,
        ]) {
          if (query.isEnabled) void query.refetch()
        }
      },
    },
  }
}
