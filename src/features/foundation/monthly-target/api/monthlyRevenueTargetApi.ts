import { apiClient, unwrapResponse } from '@/shared/api'

const MONTHLY_REVENUE_TARGETS_ENDPOINT = '/api/finance/monthly-revenue-targets'

export type MonthlyRevenueTarget = {
  month: string
  targetAmount: number | null
  canEdit: boolean
}

export async function getMonthlyRevenueTarget(month: string, signal?: AbortSignal) {
  return unwrapResponse<MonthlyRevenueTarget>(
    await apiClient.get(`${MONTHLY_REVENUE_TARGETS_ENDPOINT}/${month}`, { signal }),
  )
}

export async function saveMonthlyRevenueTarget(month: string, targetAmount: number) {
  return unwrapResponse<MonthlyRevenueTarget>(
    await apiClient.put(`${MONTHLY_REVENUE_TARGETS_ENDPOINT}/${month}`, { targetAmount }),
  )
}
