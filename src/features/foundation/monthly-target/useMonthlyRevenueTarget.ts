import { useMutation, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'
import type { FinanceDaily } from '@/features/portal/reports/api/reportApi'
import {
  dateRangeToCalendarDays,
  DEFAULT_REPORT_TIMEZONE,
  type ReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import { DASHBOARD_OVERVIEW_KEY, type DashboardOverview } from '../api/dashboardOverviewApi'
import { revenueAfterMarketplaceFees } from '../operationsDashboardFinance'
import {
  getDashboardComparisonRange,
  getPreviousMonthMtdRange,
} from '../operationsDashboardFormatters'
import { saveMonthlyRevenueTarget, type MonthlyRevenueTarget } from './api/monthlyRevenueTargetApi'

export const MONTHLY_TARGET_CURRENCY = 'USD'

export type TargetFinance = {
  scope: string
  monthlyTarget?: MonthlyRevenueTarget
  isForbidden: boolean
  data?: FinanceDaily[]
  isPending: boolean
  isError: boolean
}

export function useMonthlyRevenueTarget(
  revenue: TargetFinance,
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

  const previousRange = hasCustomRange
    ? getDashboardComparisonRange(dateFrom, dateTo, today, timeZone)
    : getPreviousMonthMtdRange(today, timeZone)
  const { dateFrom: prevStartDayKey, dateTo: prevEndDayKey } = dateRangeToCalendarDays(
    previousRange ?? {},
    timeZone,
  )

  const target = revenue.monthlyTarget
  const save = useMutation({
    onMutate: () => revenue.scope,
    mutationFn: (input: { month: string; targetAmount: number }) =>
      saveMonthlyRevenueTarget(input.month, input.targetAmount),
    onSuccess: async (saved, _input, scope) => {
      const queryKey = [...DASHBOARD_OVERVIEW_KEY, scope, { month: saved.month }]
      await queryClient.cancelQueries({
        queryKey,
        predicate: (query) => query.state.data !== undefined,
      })
      queryClient.setQueriesData<DashboardOverview>(
        { queryKey },
        (data) =>
          data && {
            ...data,
            monthlyTarget: saved,
            unavailable: data.unavailable.filter((name) => name !== 'monthlyTarget'),
          },
      )
    },
  })

  const rangeRows = (target ? revenue.data : undefined)?.filter(
    (row) =>
      row.currency === MONTHLY_TARGET_CURRENCY && row.date >= startDayKey && row.date <= endDayKey,
  )
  const previousRows = (target ? revenue.data : undefined)?.filter(
    (row) =>
      row.currency === MONTHLY_TARGET_CURRENCY &&
      prevStartDayKey != null &&
      prevEndDayKey != null &&
      row.date >= prevStartDayKey &&
      row.date <= prevEndDayKey,
  )

  const targetAmount = target?.targetAmount ?? null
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
    lastMonthDeltaPercent,
    todayAmount,
    missingSnapshotCount:
      rangeRows?.reduce((total, row) => total + (row.missingSnapshotCount ?? 0), 0) ?? 0,
    percent:
      targetAmount && revenueAmount != null
        ? Math.round((revenueAmount / targetAmount) * 100)
        : null,
    isLoading: revenue.isPending,
    hasLoadError: revenue.isError,
    isForbidden: revenue.isForbidden,
    canEditTarget: target?.canEdit === true,
    save,
  }
}
