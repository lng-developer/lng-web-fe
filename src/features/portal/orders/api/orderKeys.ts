import { compactParams } from '@/shared/api/helpers'

import type { OrderCaseFilters, OrderWorkbenchParams } from './orderApi'

export const orderWorkbenchDetailParams = (recordId: string): OrderWorkbenchParams => ({
  recordId,
  page: 1,
  limit: 1,
  tab: 'ALL',
})

export const orderKeys = {
  all: ['orders'] as const,
  addressValidation: (orderId: string) =>
    [...orderKeys.all, 'address-validation', orderId] as const,
  workbench: (params: OrderWorkbenchParams) =>
    [...orderKeys.all, 'workbench', compactParams(params)] as const,
  summary: (params: OrderWorkbenchParams) =>
    [...orderKeys.all, 'summary', compactParams(params)] as const,
  cases: (orderId: string) => [...orderKeys.all, 'cases', orderId] as const,
  caseQueue: (filters: OrderCaseFilters) =>
    [...orderKeys.all, 'case-queue', compactParams(filters)] as const,
  caseDetail: (caseId: string) => [...orderKeys.all, 'case', caseId] as const,
  timeline: (orderId: string, orderItemId?: string) =>
    [...orderKeys.all, 'timeline', orderId, orderItemId ?? 'order'] as const,
}
