import type { QueryClient } from '@tanstack/react-query'
import { orderKeys } from '../api/orderKeys'

export async function invalidateOrderCases(
  client: QueryClient,
  { orderId, caseId }: { orderId: string; caseId?: string },
) {
  const keys = [
    orderKeys.cases(orderId),
    [...orderKeys.all, 'case-queue'],
    [...orderKeys.all, 'timeline', orderId],
    [...orderKeys.all, 'workbench'],
    [...orderKeys.all, 'summary'],
    ...(caseId ? [orderKeys.caseDetail(caseId)] : []),
  ]
  await Promise.all(
    keys.map((queryKey) => client.invalidateQueries({ queryKey, refetchType: 'active' })),
  )
}
