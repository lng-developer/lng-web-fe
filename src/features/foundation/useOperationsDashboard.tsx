import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'

import { getListingSummary, listListings } from '@/features/portal/catalog/api/catalogApi'
import { formatOrderStatusLabel } from '@/features/portal/orders'
import {
  downloadOrdersCsv,
  getOrderSummary,
  listOrderWorkbench,
  type OrderWorkbenchRow,
} from '@/features/portal/orders/api/orderApi'
import {
  listAdsDaily,
  listFinanceBySeller,
  listFinanceDailyProfit,
} from '@/features/portal/reports/api/reportApi'
import { useReportCsv } from '@/features/portal/reports/hooks/useReportData'
import { getPermissions } from '@/shared/auth/session'
import { DEFAULT_REPORT_TIMEZONE, type ReportTimeZone } from '@/shared/theme/useReportTimeZone'

import { buildDashboardChannels, buildDashboardTimeline } from './operationsDashboardFinance'
import {
  formatDashboardDate,
  getDashboardComparisonRange,
  numberOf,
} from './operationsDashboardFormatters'

export type ChartDatum = { label: string; value: number }

export type TopSeller = {
  id: string
  name: string
  avatarUrl: string | null
  revenueAmount: number
  previousRevenue?: number
  currency: string | null
  itemCount: number
}

const NON_STATUS_ORDER_TAB_KEYS = new Set(['ALL', 'OPEN_CASE'])

export function useOperationsDashboard(
  dateFrom?: string,
  dateTo?: string,
  salesChannelCode?: string,
  timeZone: ReportTimeZone = DEFAULT_REPORT_TIMEZONE,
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
  // All /api/reports/* endpoints enforce REPORTS:READ on lng-web-be.
  const canFinanceData = canReports

  const trimmedSearch = searchQuery.trim()
  const orderSummaryParams = useMemo(
    () => ({ page: 1, limit: 12, dateFrom, dateTo, salesChannelCode }),
    [dateFrom, dateTo, salesChannelCode],
  )
  const recentOrderParams = useMemo(
    () => ({
      page: 1,
      limit: 12,
      dateFrom,
      dateTo,
      salesChannelCode,
      status: selectedStatus === 'all' ? undefined : selectedStatus,
      search: trimmedSearch || undefined,
      sort: '-orderedAt' as const,
    }),
    [dateFrom, dateTo, salesChannelCode, selectedStatus, trimmedSearch],
  )

  const orderSummary = useQuery({
    queryKey: ['foundation', 'orders', 'summary', dateFrom, dateTo, salesChannelCode],
    queryFn: () => getOrderSummary(orderSummaryParams),
    enabled: canOrders,
    staleTime: 60_000,
  })

  const recentOrders = useQuery({
    queryKey: ['foundation', 'orders', 'recent', recentOrderParams],
    queryFn: ({ signal }) => listOrderWorkbench(recentOrderParams, signal),
    enabled: canOrders,
    staleTime: 60_000,
  })

  const exportOrdersCsv = useMutation({
    mutationFn: () => downloadOrdersCsv(recentOrderParams),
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

  const reportFilters = useMemo(
    () => ({
      dateFrom,
      dateTo,
      salesChannelCode,
      dateBasis: 'ORDERED_AT' as const,
      timeZone,
    }),
    [dateFrom, dateTo, salesChannelCode, timeZone],
  )

  const exportCsv = useReportCsv(reportFilters)
  const finance = useQuery({
    queryKey: ['foundation', 'finance', reportFilters],
    queryFn: () => listFinanceDailyProfit(reportFilters),
    enabled: canFinanceData,
    staleTime: 60_000,
  })
  const adsDaily = useQuery({
    queryKey: ['foundation', 'ads-daily', reportFilters],
    queryFn: ({ signal }) => listAdsDaily(reportFilters, signal),
    enabled: canFinanceData,
    staleTime: 60_000,
  })
  const sellerReportFilters = { ...reportFilters, includeSellerAvatars: true }
  const sellerPerformance = useQuery({
    queryKey: ['foundation', 'finance', 'by-seller', sellerReportFilters],
    queryFn: ({ signal }) => listFinanceBySeller(sellerReportFilters, signal),
    enabled: canFinanceData,
    staleTime: 60_000,
  })

  const comparisonRange = getDashboardComparisonRange(dateFrom, dateTo, dayjs(), timeZone)
  const hasPreviousRange = comparisonRange !== null
  const { dateFrom: previousDateFrom, dateTo: previousDateTo } = comparisonRange ?? {}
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
        { ...orderSummaryParams, dateFrom: previousDateFrom, dateTo: previousDateTo },
        signal,
      ),
    enabled: canOrders && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousFinance = useQuery({
    queryKey: ['foundation', 'finance', previousFilters],
    queryFn: ({ signal }) => listFinanceDailyProfit(previousFilters, signal),
    enabled: canFinanceData && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousAds = useQuery({
    queryKey: ['foundation', 'ads-daily', previousFilters],
    queryFn: ({ signal }) => listAdsDaily(previousFilters, signal),
    enabled: canFinanceData && hasPreviousRange,
    staleTime: 60_000,
  })
  const previousSellers = useQuery({
    queryKey: ['foundation', 'finance', 'by-seller', previousFilters],
    queryFn: ({ signal }) => listFinanceBySeller(previousFilters, signal),
    enabled: canFinanceData && hasPreviousRange && Boolean(sellerPerformance.data?.length),
    staleTime: 60_000,
  })

  const sellerKey = (seller: NonNullable<typeof sellerPerformance.data>[number]) =>
    [seller.sellerEmployeeCode || seller.sellerName, seller.currency].join('|')
  const previousSellerRevenue = new Map(
    (previousSellers.data ?? []).map((seller) => [sellerKey(seller), seller.revenueAmount]),
  )
  const allSellers: TopSeller[] = (sellerPerformance.data ?? [])
    .filter(
      (seller) =>
        (seller.sellerEmployeeCode || seller.sellerName) &&
        seller.sellerEmployeeCode !== 'UNASSIGNED' &&
        seller.revenueAmount > 0,
    )
    .sort((left, right) => right.revenueAmount - left.revenueAmount)
    .map((seller) => ({
      id: sellerKey(seller),
      name: seller.sellerName || seller.sellerEmployeeCode || t('common.unknown'),
      avatarUrl: seller.sellerAvatarUrl ?? null,
      revenueAmount: seller.revenueAmount,
      previousRevenue: previousSellerRevenue.get(sellerKey(seller)),
      currency: seller.currency,
      itemCount: seller.itemCount,
    }))
  const topSellers = allSellers.slice(0, 4)

  const tabCounts = orderSummary.data?.tabCounts ?? {}
  const orderStatusEntries = Object.entries(tabCounts).filter(
    ([key]) => !NON_STATUS_ORDER_TAB_KEYS.has(key.toUpperCase()),
  )
  const allOrderCount = tabCounts.ALL ?? tabCounts.all
  const orderTotal = numberOf(allOrderCount)
  const shippedOrderCount = orderSummary.data
    ? numberOf(tabCounts.SHIPPED) + numberOf(tabCounts.DELIVERED)
    : null
  const shippedOrderRate =
    shippedOrderCount != null && orderTotal > 0
      ? Math.min(100, Math.round((shippedOrderCount / orderTotal) * 100))
      : null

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

  const dateRangeLabel =
    dateFrom && dateTo
      ? `${formatDashboardDate(dayjs(dateFrom).toDate(), i18n.language, timeZone)} - ${formatDashboardDate(dayjs(dateTo).toDate(), i18n.language, timeZone)}`
      : t('foundation.portalDashboard.allDates')

  const channelCharts = useMemo(
    () => buildDashboardChannels(finance.data ?? [], adsDaily.data ?? []),
    [finance.data, adsDaily.data],
  )
  const previousChannelCharts = useMemo(
    () => buildDashboardChannels(previousFinance.data ?? [], previousAds.data ?? []),
    [previousFinance.data, previousAds.data],
  )

  const trendCurrency =
    channelCharts.revenue.find(({ currency }) => currency === 'USD')?.currency ??
    channelCharts.revenue[0]?.currency ??
    'USD'
  const timelinePoints = useMemo(
    () => buildDashboardTimeline(finance.data ?? [], trendCurrency),
    [finance.data, trendCurrency],
  )
  const activeRevenueGroups = channelCharts.revenue.filter((group) => group.total !== 0)
  const summaryCurrency =
    activeRevenueGroups.length === 1
      ? activeRevenueGroups[0].currency
      : activeRevenueGroups.length === 0 && channelCharts.revenue.length === 1
        ? channelCharts.revenue[0].currency
        : null
  const revenueSparkline: ChartDatum[] = useMemo(
    () =>
      summaryCurrency
        ? timelinePoints.map((point) => ({ label: point.displayDate, value: point.revenue }))
        : [],
    [summaryCurrency, timelinePoints],
  )
  const summaryRevenue = summaryCurrency
    ? (channelCharts.revenue.find(({ currency }) => currency === summaryCurrency)?.total ?? null)
    : null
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

  const recentOrderRows: OrderWorkbenchRow[] = useMemo(
    () => recentOrders.data?.items ?? [],
    [recentOrders.data?.items],
  )

  const hasQueryError = [
    orderSummary,
    recentOrders,
    listingSummary,
    topListings,
    adsDaily,
    finance,
    sellerPerformance,
  ].some((query) => query.isError)

  return {
    value: {
      canViewDashboard: canOrders || canCatalog || canFinance || canReports,
      canFinanceData,
      canCatalog,
      canReports,
      canOrders,
      dateRangeLabel,
      displayedOrderTotal: orderSummary.data ? orderTotal : null,
      shippedOrderCount,
      shippedOrderRate,
      orderStatus,
      listingSummary: listingSummary.data,
      listingTotal: listingSummary.data ? listingTotal : null,
      previousOrderTotal: previousOrders.data?.tabCounts.ALL ?? previousOrders.data?.tabCounts.all,
      comparisonRangeLabel:
        previousDateFrom && previousDateTo
          ? [previousDateFrom, previousDateTo]
              .map((date) => formatDashboardDate(new Date(date), i18n.language, timeZone))
              .join(' – ')
          : undefined,
      summaryComparison: {
        currency: summaryCurrency,
        revenue: summaryRevenue,
        previousRevenue,
        grossProfit: sumCompleteProfit(finance.data),
        previousGrossProfit: sumCompleteProfit(previousFinance.data),
      },
      exportCsv,
      exportOrdersCsv,
      recentOrdersLoading: recentOrders.isLoading,
      recentOrdersUnavailable: recentOrders.isError && !recentOrders.data,
      hasQueryError,
      timelinePoints,
      revenueSparkline,
      trendCurrency,
      channelCharts,
      previousChannelCharts,
      financeLoading: canFinanceData && finance.isPending,
      adsLoading: canFinanceData && adsDaily.isPending,
      allSellers,
      topSellers,
      topListings: topListings.data?.items ?? [],
      filteredRecentOrders: recentOrderRows,
      searchQuery,
      selectedStatus,
    },
    handle: {
      setSearchQuery,
      setSelectedStatus,
    },
  }
}
