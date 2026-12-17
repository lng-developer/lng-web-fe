import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery } from '@tanstack/react-query'
import dayjs from 'dayjs'

import { formatOrderStatusLabel } from '@/features/portal/orders'
import {
  downloadOrdersCsv,
  listOrderWorkbench,
  type OrderWorkbenchRow,
} from '@/features/portal/orders/api/orderApi'
import { useReportCsv } from '@/features/portal/reports/hooks/useReportData'
import {
  useCurrentAccount,
  useGlobalPermissions,
  usePermissions,
  useRoles,
} from '@/shared/auth/useAuthStore'
import {
  dateRangeToCalendarDays,
  DEFAULT_REPORT_TIMEZONE,
  type ReportTimeZone,
} from '@/shared/theme/useReportTimeZone'

import { DASHBOARD_OVERVIEW_KEY, getDashboardOverview } from './api/dashboardOverviewApi'
import {
  buildDashboardChannels,
  buildDashboardDailySummary,
  buildDashboardTimeline,
} from './operationsDashboardFinance'
import {
  formatDashboardDate,
  getDashboardComparisonRange,
  getPreviousMonthMtdRange,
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
  monthToDate = false,
) {
  const { t, i18n } = useTranslation()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('all')

  const permissions = usePermissions()
  const globalPermissions = useGlobalPermissions()
  const account = useCurrentAccount()
  const roles = useRoles()
  const scope = JSON.stringify([
    account?.id,
    account?.scopeKey,
    account?.actionRbac,
    roles,
    permissions,
    globalPermissions,
  ])
  const permissionSet = new Set(permissions.map((permission) => permission.toUpperCase()))
  const action = (code: string) => roles.includes('SUPER_ADMIN') || permissionSet.has(code)
  const canOrders = account?.actionRbac
    ? action('DASHBOARD:READ_ORDERS')
    : permissionSet.has('ORDERS:READ') || permissionSet.has('ORDERS:WRITE')
  const canCatalog = account?.actionRbac
    ? action('DASHBOARD:READ_LISTINGS')
    : permissionSet.has('CATALOG:READ') || permissionSet.has('CATALOG:WRITE')
  const canFinance =
    !account?.actionRbac &&
    (permissionSet.has('FINANCE:READ') || permissionSet.has('FINANCE:WRITE'))
  const canReports = account?.actionRbac
    ? action('DASHBOARD:READ_PROFIT') ||
      action('DASHBOARD:READ_RANKING') ||
      action('REVENUE_TARGETS:READ')
    : permissionSet.has('REPORTS:READ')
  const canFinanceData = account?.actionRbac ? action('DASHBOARD:READ_PROFIT') : canReports
  const canRank = account?.actionRbac ? action('DASHBOARD:READ_RANKING') : canReports
  const canListOrders = canOrders && (!account?.actionRbac || action('ORDERS:LIST'))
  const canExportReport = account?.actionRbac
    ? [
        'EXPORT',
        'READ_SELLER',
        'READ_TEAM',
        'READ_ADS_CHANNEL',
        'READ_OPERATIONS',
        'READ_VENDOR',
        'READ_PROFIT',
      ].every((key) => action('REPORTS:' + key)) &&
      (action('REPORTS:READ_DAILY') || globalPermissions.includes('REPORTS:READ_DAILY_PROFIT'))
    : canReports

  const trimmedSearch = searchQuery.trim()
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

  const recentOrders = useQuery({
    queryKey: ['foundation', 'orders', 'recent', scope, recentOrderParams],
    queryFn: ({ signal }) => listOrderWorkbench(recentOrderParams, signal),
    placeholderData: (data, previous) => (previous?.queryKey.at(-2) === scope ? data : undefined),
    enabled: canListOrders,
    staleTime: 60_000,
  })

  const exportOrdersCsv = useMutation({
    mutationFn: () => downloadOrdersCsv(recentOrderParams),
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
  const today = dayjs().tz(timeZone)
  const comparisonRange = getDashboardComparisonRange(dateFrom, dateTo, today, timeZone)
  const { dateFrom: previousDateFrom, dateTo: previousDateTo } = comparisonRange ?? {}
  // The target compares month-to-date. Other cards compare the preceding N days.
  const canReadTarget = account?.actionRbac
    ? roles.includes('SUPER_ADMIN') || globalPermissions.includes('REVENUE_TARGETS:READ')
    : canReports && globalPermissions.includes('REPORTS:READ')
  const monthStart =
    monthToDate && canReadTarget ? getPreviousMonthMtdRange(today, timeZone).dateFrom : undefined
  const firstDate =
    monthStart && previousDateFrom && monthStart < previousDateFrom
      ? monthStart
      : (previousDateFrom ?? dateFrom)
  const params = {
    dateFrom,
    dateTo,
    timeZone,
    salesChannelCode,
    previousDateFrom,
    previousDateTo,
    financeDateFrom: canReports ? firstDate : undefined,
    month: canReadTarget
      ? (dateTo ? dayjs(dateTo).tz(timeZone) : today).format('YYYY-MM')
      : undefined,
  }
  const overview = useQuery({
    queryKey: [...DASHBOARD_OVERVIEW_KEY, scope, params],
    queryFn: async ({ signal }) => ({
      ...(await getDashboardOverview(
        params,
        {
          canOrders: canListOrders,
          canCatalog: canCatalog && (!account?.actionRbac || action('LISTINGS:READ_SUMMARY')),
          canReadProfit:
            canFinanceData && (!account?.actionRbac || action('REPORTS:READ_DAILY_PROFIT')),
          canReadRanking: canRank && (!account?.actionRbac || action('REPORTS:READ_SELLER')),
          canReadTarget,
        },
        signal,
      )),
      period: { ...params, monthToDate },
    }),
    placeholderData: (data, previous) => (previous?.queryKey.at(-2) === scope ? data : undefined),
    enabled: canOrders || canCatalog || canReports,
    staleTime: 60_000,
  })
  const orderSummary = canOrders ? overview.data?.orderSummary : undefined
  const previousOrders = canOrders ? overview.data?.previousOrderSummary : undefined
  const listingSummary = canCatalog ? overview.data?.listingSummary : undefined
  const dailyProfit = (account?.actionRbac ? action('DASHBOARD:READ_PROFIT') : canReports)
    ? overview.data?.dailyProfit
    : undefined
  const sellerPerformance = (account?.actionRbac ? action('DASHBOARD:READ_RANKING') : canReports)
    ? overview.data?.sellerRanking
    : undefined
  const unavailable = overview.data?.unavailable ?? []
  // A pending filter must not re-slice the last successful response using the new dates.
  const period =
    overview.isPlaceholderData && overview.data?.period
      ? overview.data.period
      : { ...params, monthToDate }
  const {
    dateFrom: shownFrom,
    dateTo: shownTo,
    timeZone: shownZone,
    previousDateFrom: priorFrom,
    previousDateTo: priorTo,
  } = period
  const range = useMemo(
    () => dateRangeToCalendarDays({ dateFrom: shownFrom, dateTo: shownTo }, shownZone),
    [shownFrom, shownTo, shownZone],
  )
  const { currentRows, previousRows } = useMemo(() => {
    const previous = dateRangeToCalendarDays({ dateFrom: priorFrom, dateTo: priorTo }, shownZone)
    const rows = dailyProfit ?? []
    return {
      currentRows: rows.filter(
        (row) =>
          (!range.dateFrom || row.date >= range.dateFrom) &&
          (!range.dateTo || row.date <= range.dateTo),
      ),
      previousRows: rows.filter(
        (row) =>
          previous.dateFrom &&
          previous.dateTo &&
          row.date >= previous.dateFrom &&
          row.date <= previous.dateTo,
      ),
    }
  }, [dailyProfit, range, priorFrom, priorTo, shownZone])
  const allSellers: TopSeller[] = (sellerPerformance ?? [])
    .filter(
      (seller) =>
        (seller.sellerEmployeeCode || seller.sellerName) &&
        seller.sellerEmployeeCode !== 'UNASSIGNED' &&
        seller.revenueAmount > 0,
    )
    .sort((left, right) => right.revenueAmount - left.revenueAmount)
    .map((seller) => ({
      id: [seller.sellerEmployeeCode || seller.sellerName, seller.currency].join('|'),
      name: seller.sellerName || seller.sellerEmployeeCode || t('common.unknown'),
      avatarUrl: seller.sellerAvatarUrl ?? null,
      revenueAmount: seller.revenueAmount,
      previousRevenue: seller.previousRevenueAmount ?? undefined,
      currency: seller.currency,
      itemCount: seller.itemCount,
    }))
  const topSellers = allSellers.slice(0, 4)

  const tabCounts = orderSummary?.tabCounts ?? {}
  const orderStatusEntries = Object.entries(tabCounts).filter(
    ([key]) => !NON_STATUS_ORDER_TAB_KEYS.has(key.toUpperCase()),
  )
  const allOrderCount = tabCounts.ALL ?? tabCounts.all
  const orderTotal = numberOf(allOrderCount)
  const shippedOrderCount = orderSummary
    ? numberOf(tabCounts.SHIPPED) + numberOf(tabCounts.DELIVERED)
    : null
  const shippedOrderRate =
    shippedOrderCount != null && orderTotal > 0
      ? Math.min(100, Math.round((shippedOrderCount / orderTotal) * 100))
      : null

  const listingTotal = numberOf(listingSummary?.totalListingCount) || 0

  const orderStatus = orderStatusEntries
    .map(([key, value]) => ({
      label: t(`orders.tabs.${key}`, { defaultValue: formatOrderStatusLabel(key, t) }),
      value: numberOf(value),
      previousValue: previousOrders ? numberOf(previousOrders.tabCounts[key]) : undefined,
    }))
    .filter((item) => item.value > 0)
    .sort((left, right) => right.value - left.value)
    .slice(0, 3)

  const dateRangeLabel =
    shownFrom && shownTo
      ? `${formatDashboardDate(dayjs(shownFrom).toDate(), i18n.language, shownZone)} - ${formatDashboardDate(dayjs(shownTo).toDate(), i18n.language, shownZone)}`
      : t('foundation.portalDashboard.allDates')

  const channelCharts = useMemo(() => buildDashboardChannels(currentRows), [currentRows])
  const previousChannelCharts = useMemo(() => buildDashboardChannels(previousRows), [previousRows])

  const trendCurrency =
    channelCharts.revenue.find(({ currency }) => currency === 'USD')?.currency ??
    channelCharts.revenue[0]?.currency ??
    'USD'
  const timelinePoints = useMemo(
    () => buildDashboardTimeline(currentRows, trendCurrency, range),
    [currentRows, trendCurrency, range],
  )
  const dailySummaryRows = useMemo(() => buildDashboardDailySummary(currentRows), [currentRows])

  const recentOrderRows: OrderWorkbenchRow[] = useMemo(
    () => recentOrders.data?.items ?? [],
    [recentOrders.data?.items],
  )

  const hasQueryError = recentOrders.isError || overview.isError || unavailable.length > 0

  return {
    value: {
      canViewDashboard: canOrders || canCatalog || canFinance || canReports,
      canFinanceData,
      canRank,
      canReadTarget: account?.actionRbac ? canReadTarget : canFinanceData,
      canListOrders,
      canViewListings: !account?.actionRbac || action('LISTINGS:LIST'),
      canOpenReports: account?.actionRbac ? action('REPORTS:READ_SELLER') : canReports,
      canExportReport,
      canExportOrders: !account?.actionRbac || action('ORDERS:EXPORT'),
      canCatalog,
      canReports,
      canOrders,
      period,
      overviewLoading: overview.isPending,
      overviewUpdating: overview.isFetching && !!overview.data,
      recentUpdating: recentOrders.isFetching && !!recentOrders.data,
      sectionFailed: (section: string) => overview.isError || unavailable.includes(section),
      previousOrdersFailed: unavailable.includes('previousOrderSummary'),
      dateRangeLabel,
      displayedOrderTotal: orderSummary ? orderTotal : null,
      shippedOrderCount,
      shippedOrderRate,
      orderStatus,
      listingSummary,
      listingTotal: listingSummary ? listingTotal : null,
      previousOrderTotal: previousOrders?.tabCounts.ALL ?? previousOrders?.tabCounts.all,
      comparisonRangeLabel:
        priorFrom && priorTo
          ? [priorFrom, priorTo]
              .map((date) => formatDashboardDate(new Date(date), i18n.language, shownZone))
              .join(' – ')
          : undefined,
      exportCsv,
      exportOrdersCsv,
      recentOrdersLoading: recentOrders.isLoading,
      recentOrdersUnavailable: recentOrders.isError,
      hasQueryError,
      timelinePoints,
      dailySummaryRows,
      trendCurrency,
      channelCharts,
      previousChannelCharts,
      financeLoading: canReports && overview.isPending,
      targetFinance: {
        scope,
        data: dailyProfit,
        monthlyTarget: canReadTarget ? overview.data?.monthlyTarget : undefined,
        isPending: overview.isPending,
        isError:
          overview.isError ||
          unavailable.includes('dailyProfit') ||
          unavailable.includes('monthlyTarget'),
        isForbidden:
          overview.isSuccess &&
          !overview.data.monthlyTarget &&
          !unavailable.includes('monthlyTarget'),
      },
      allSellers,
      topSellers,
      filteredRecentOrders: recentOrderRows,
      searchQuery,
      selectedStatus,
    },
    handle: {
      retryOverview: () => void overview.refetch({ cancelRefetch: false }),
      retryRecent: () => void recentOrders.refetch({ cancelRefetch: false }),
      setSearchQuery,
      setSelectedStatus,
    },
  }
}
