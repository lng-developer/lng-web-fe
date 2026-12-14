import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'

import { listFinanceDailyProfit } from '@/features/portal/reports/api/reportApi'
import { ApiError } from '@/shared/api'

import { revenueAfterMarketplaceFees } from '../operationsDashboardFinance'
import { getMonthlyRevenueTarget, saveMonthlyRevenueTarget } from './api/monthlyRevenueTargetApi'

const REPORT_TIME_ZONE = 'Asia/Ho_Chi_Minh'
export const MONTHLY_TARGET_CURRENCY = 'USD'
export const MONTHLY_TARGET_QUERY_KEY = ['foundation', 'monthly-target'] as const

export function useMonthlyRevenueTarget(enabled: boolean, salesChannelCode?: string) {
  const queryClient = useQueryClient()
  const today = dayjs().tz(REPORT_TIME_ZONE)
  const todayKey = today.format('YYYY-MM-DD')
  const month = today.format('YYYY-MM')
  const targetKey = [...MONTHLY_TARGET_QUERY_KEY, 'target', month]
  const filters = {
    dateFrom: today.startOf('month').startOf('day').toISOString(),
    dateTo: today.endOf('day').toISOString(),
    dateBasis: 'ORDERED_AT' as const,
    currency: MONTHLY_TARGET_CURRENCY,
    salesChannelCode,
  }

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
  const save = useMutation({
    mutationFn: (input: { month: string; targetAmount: number }) =>
      saveMonthlyRevenueTarget(input.month, input.targetAmount),
    onSuccess: async (saved) => {
      const savedKey = [...MONTHLY_TARGET_QUERY_KEY, 'target', saved.month]
      await queryClient.cancelQueries({ queryKey: savedKey })
      queryClient.setQueryData(savedKey, saved)
    },
  })

  const monthRows = (target.isSuccess ? revenue.data : undefined)?.filter(
    (row) =>
      row.currency === MONTHLY_TARGET_CURRENCY &&
      row.date.startsWith(month + '-') &&
      row.date <= todayKey,
  )
  const targetAmount = target.data?.targetAmount ?? null
  const revenueAmount =
    monthRows?.reduce((total, row) => total + revenueAfterMarketplaceFees(row), 0) ?? null
  const todayAmount =
    monthRows?.reduce(
      (total, row) => total + (row.date === todayKey ? revenueAfterMarketplaceFees(row) : 0),
      0,
    ) ?? null

  return {
    month,
    targetAmount,
    revenueAmount,
    todayAmount,
    missingSnapshotCount:
      monthRows?.reduce((total, row) => total + (row.missingSnapshotCount ?? 0), 0) ?? 0,
    percent: targetAmount && revenueAmount != null ? (revenueAmount / targetAmount) * 100 : null,
    isLoading: target.isPending || (target.isSuccess && revenue.isPending),
    hasLoadError: target.isError || revenue.isError,
    isForbidden: target.error instanceof ApiError && target.error.status === 403,
    canEditTarget: target.isSuccess && target.data.canEdit === true,
    save,
  }
}
