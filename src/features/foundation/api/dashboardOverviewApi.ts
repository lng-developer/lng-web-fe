import { getListingSummary, type CatalogSummary } from '@/features/portal/catalog/api/catalogApi'
import { getOrderSummary, type OrderSummary } from '@/features/portal/orders/api/orderApi'
import {
  canonicalProfitRow,
  listFinanceDailyProfit,
  listSellerRanking,
  type FinanceDaily,
  type SellerRanking,
} from '@/features/portal/reports/api/reportApi'
import { apiClient, ApiError, compactParams, unwrapResponse } from '@/shared/api'
import type { ReportTimeZone } from '@/shared/theme/useReportTimeZone'
import {
  getMonthlyRevenueTarget,
  type MonthlyRevenueTarget,
} from '../monthly-target/api/monthlyRevenueTargetApi'

const DASHBOARD_OVERVIEW_ENDPOINT = '/api/dashboard/overview'
export const DASHBOARD_OVERVIEW_KEY = ['foundation', 'overview'] as const

type OverviewParams = {
  dateFrom?: string
  dateTo?: string
  timeZone: ReportTimeZone
  salesChannelCode?: string
  previousDateFrom?: string
  previousDateTo?: string
  financeDateFrom?: string
  month?: string
}

type Access = {
  canOrders: boolean
  canCatalog: boolean
  canReadProfit: boolean
  canReadRanking: boolean
  canReadTarget: boolean
}

export type DashboardOverview = {
  orderSummary?: OrderSummary
  previousOrderSummary?: OrderSummary
  listingSummary?: CatalogSummary
  dailyProfit?: FinanceDaily[]
  sellerRanking?: SellerRanking[]
  monthlyTarget?: MonthlyRevenueTarget
  unavailable: string[]
  asOf?: string
}

export async function getDashboardOverview(
  params: OverviewParams,
  access: Access,
  signal: AbortSignal,
) {
  try {
    const result = unwrapResponse<DashboardOverview>(
      await apiClient.get(DASHBOARD_OVERVIEW_ENDPOINT, { params: compactParams(params), signal }),
    )
    return { ...result, dailyProfit: result.dailyProfit?.map(canonicalProfitRow) }
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404) || signal.aborted) throw error
    return getLegacyOverview(params, access, signal)
  }
}

// Older servers lack the combined endpoint. Preserve each section's permissions and errors.
async function getLegacyOverview(
  {
    dateFrom,
    dateTo,
    salesChannelCode,
    timeZone,
    previousDateFrom,
    previousDateTo,
    financeDateFrom,
    month,
  }: OverviewParams,
  { canOrders, canCatalog, canReadProfit, canReadRanking, canReadTarget }: Access,
  signal: AbortSignal,
): Promise<DashboardOverview> {
  const unavailable: string[] = []
  const section = async <T>(name: keyof DashboardOverview, request: Promise<T>) => {
    try {
      return await request
    } catch (error) {
      if (signal.aborted) throw error
      if (!(name === 'monthlyTarget' && error instanceof ApiError && error.status === 403)) {
        unavailable.push(name)
      }
      return undefined
    }
  }
  const orders = { page: 1, limit: 12, dateFrom, dateTo, salesChannelCode }
  const reports = { dateFrom, dateTo, salesChannelCode, timeZone, dateBasis: 'ORDERED_AT' as const }
  const [
    orderSummary,
    previousOrderSummary,
    listingSummary,
    dailyProfit,
    sellerRanking,
    monthlyTarget,
  ] = await Promise.all([
    canOrders ? section('orderSummary', getOrderSummary(orders, signal)) : undefined,
    canOrders && previousDateFrom && previousDateTo
      ? section(
          'previousOrderSummary',
          getOrderSummary(
            { ...orders, dateFrom: previousDateFrom, dateTo: previousDateTo },
            signal,
          ),
        )
      : undefined,
    canCatalog
      ? section('listingSummary', getListingSummary({ salesChannelCode }, signal))
      : undefined,
    canReadProfit
      ? section(
          'dailyProfit',
          listFinanceDailyProfit({ ...reports, dateFrom: financeDateFrom }, signal),
        )
      : undefined,
    canReadRanking
      ? section(
          'sellerRanking',
          listSellerRanking({ ...reports, rankingCompareFrom: previousDateFrom }, signal),
        )
      : undefined,
    canReadTarget && month
      ? section('monthlyTarget', getMonthlyRevenueTarget(month, signal))
      : undefined,
  ])
  return {
    orderSummary,
    previousOrderSummary,
    listingSummary,
    dailyProfit,
    sellerRanking,
    monthlyTarget,
    unavailable,
  }
}
