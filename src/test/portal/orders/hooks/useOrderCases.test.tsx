import { QueryClient } from '@tanstack/react-query'
import { it, expect } from 'vitest'
import { orderKeys } from '@/features/portal/orders/api/orderKeys'
import { invalidateOrderCases } from '@/features/portal/orders/hooks/invalidateOrderCases'
it('refreshes case queries, timeline, queues, workbench and summary without evicting another order', async () => {
  const client = new QueryClient()
  const keys = [
    orderKeys.caseDetail('c1'),
    orderKeys.cases('o1'),
    orderKeys.timeline('o1', 'item-a'),
    orderKeys.caseQueue({ page: 2, limit: 20 }),
    orderKeys.workbench({ page: 1, limit: 10 }),
    orderKeys.summary({ page: 1, limit: 10 }),
  ]
  const other = orderKeys.caseDetail('c2')
  for (const key of [...keys, other]) client.setQueryData(key, {})
  await invalidateOrderCases(client, { orderId: 'o1', caseId: 'c1' })
  for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  expect(client.getQueryState(other)?.isInvalidated).toBe(false)
})
