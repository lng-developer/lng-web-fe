import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import { listFinanceDailyProfit } from '@/features/portal/reports/api/reportApi'
import { ApiError } from '@/shared/api'
import { DEFAULT_REPORT_TIMEZONE, type ReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { revenueAfterMarketplaceFees } from '../operationsDashboardFinance'
import {
  getDashboardComparisonRange,
  getPreviousMonthMtdRange,
} from '../operationsDashboardFormatters'
import { getMonthlyRevenueTarget, saveMonthlyRevenueTarget } from './api/monthlyRevenueTargetApi'

export const MONTHLY_TARGET_CURRENCY = 'USD'
export const MONTHLY_TARGET_QUERY_KEY = ['foundation', 'monthly-target'] as const

export function useMonthlyRevenueTarget(
  enabled: boolean,
  dateFrom?: string,
  dateTo?: string,
  timeZone: ReportTimeZone = DEFAULT_REPORT_TIMEZONE,
) {
  const queryClient = useQueryClient()
  const today = dayjs().tz(timeZone)
  const todayKey = today.format('YYYY-MM-DD')

  const hasCustomRange = Boolean(dateFrom && dateTo)
  const rangeStart = dateFrom ? dayjs(dateFrom).tz(timeZone) : today.startOf('month')
  const rangeEnd = dateTo ? dayjs(dateTo).tz(timeZone) : today
  const startDayKey = rangeStart.format('YYYY-MM-DD')
  const endDayKey = rangeEnd.format('YYYY-MM-DD')
  const month = rangeEnd.format('YYYY-MM')

  const targetKey = [...MONTHLY_TARGET_QUERY_KEY, 'target', month]
  const filters = {
    dateFrom: dateFrom ?? today.startOf('month').startOf('day').toISOString(),
    dateTo: dateTo ?? today.endOf('day').toISOString(),
    dateBasis: 'ORDERED_AT' as const,
    currency: MONTHLY_TARGET_CURRENCY,
    timeZone,
  }
  const previousRange = hasCustomRange
    ? getDashboardComparisonRange(filters.dateFrom, filters.dateTo, today, timeZone)
    : getPreviousMonthMtdRange(today)
  const previousFilters = previousRange
    ? {
        dateFrom: previousRange.dateFrom,
        dateTo: previousRange.dateTo,
        dateBasis: 'ORDERED_AT' as const,
        currency: MONTHLY_TARGET_CURRENCY,
        timeZone,
      }
    : null
  const prevStartDayKey = previousRange
    ? dayjs(previousRange.dateFrom).tz(timeZone).format('YYYY-MM-DD')
    : null
  const prevEndDayKey = previousRange
    ? dayjs(previousRange.dateTo).tz(timeZone).format('YYYY-MM-DD')
    : null

  const target = useQuery({
    queryKey: targetKey,
    queryFn: ({ signal }) => getMonthlyRevenueTarget(month, signal),
    enabled,
    staleTime: 60_000,
  })
  const revenue = useQuery({
    queryKey: [...MONTHLY_TARGET_QUERY_KEY, 'revenue', filters],
    queryFn: ({ signal }) => listFinanceDailyProfit(filters, signal),
    enabled: enabled && target.isSuccess,
    staleTime: 60_000,
  })
  const previousRevenue = useQuery({
    queryKey: [...MONTHLY_TARGET_QUERY_KEY, 'previous-revenue', previousFilters],
    queryFn: ({ signal }) => listFinanceDailyProfit(previousFilters!, signal),
    enabled: enabled && target.isSuccess && previousFilters !== null,
    staleTime: 60_000,
  })
  const save = useMutation({
    mutationFn: (input: { month: string; targetAmount: number }) =>
      saveMonthlyRevenueTarget(input.month, input.targetAmount),
    onSuccess: async (saved) => {
      const savedKey = [...MONTHLY_TARGET_QUERY_KEY, 'target', saved.month]
      await queryClient.cancelQueries({ queryKey: savedKey })
      queryClient.setQueryData(savedKey, saved)
    },
  })

  const rangeRows = (target.isSuccess ? revenue.data : undefined)?.filter(
    (row) =>
      row.currency === MONTHLY_TARGET_CURRENCY && row.date >= startDayKey && row.date <= endDayKey,
  )
  const previousRows = (target.isSuccess ? previousRevenue.data : undefined)?.filter(
    (row) =>
      row.currency === MONTHLY_TARGET_CURRENCY &&
      prevStartDayKey != null &&
      prevEndDayKey != null &&
      row.date >= prevStartDayKey &&
      row.date <= prevEndDayKey,
  )

  const targetAmount = target.data?.targetAmount ?? null
  const revenueAmount =
    rangeRows?.reduce((total, row) => total + revenueAfterMarketplaceFees(row), 0) ?? null
  const lastMonthRevenueAmount =
    previousRows?.reduce((total, row) => total + revenueAfterMarketplaceFees(row), 0) ?? null
  const includesToday = todayKey >= startDayKey && todayKey <= endDayKey
  const todayAmount = includesToday
    ? (rangeRows?.reduce(
        (total, row) => total + (row.date === todayKey ? revenueAfterMarketplaceFees(row) : 0),
        0,
      ) ?? null)
    : null
  const lastMonthDeltaPercent =
    revenueAmount != null && lastMonthRevenueAmount != null && lastMonthRevenueAmount > 0
      ? Math.round(((revenueAmount - lastMonthRevenueAmount) / lastMonthRevenueAmount) * 100)
      : null

  return {
    month,
    targetAmount,
    revenueAmount,
    lastMonthRevenueAmount,
    lastMonthDeltaPercent,
    todayAmount,
    missingSnapshotCount:
      rangeRows?.reduce((total, row) => total + (row.missingSnapshotCount ?? 0), 0) ?? 0,
    percent:
      targetAmount && revenueAmount != null
        ? Math.round((revenueAmount / targetAmount) * 100)
        : null,
    isLoading: target.isPending || (target.isSuccess && revenue.isPending),
    hasLoadError: target.isError || revenue.isError,
    isForbidden: target.error instanceof ApiError && target.error.status === 403,
    canEditTarget: target.isSuccess && target.data.canEdit === true,
    save,
  }
}
