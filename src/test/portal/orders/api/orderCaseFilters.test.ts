import { expect, it, vi } from 'vitest'
import { apiClient } from '@/shared/api'
import {
  queryOrderCases,
  createOrderCase,
  updateOrderCase,
  readCaseSource,
} from '@/features/portal/orders/api/orderApi'
import { orderKeys } from '@/features/portal/orders/api/orderKeys'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))

it('scopes case filters and preserves false', async () => {
  const filters = { shopId: 'a', page: 1, limit: 20, blocking: false, minAgeHours: 48 }
  await queryOrderCases({ ...filters, q: '' })
  expect(apiClient.get).toHaveBeenCalledWith('/api/orders/cases', { params: filters })
  for (const change of [{ page: 2 }, { shopId: 'b' }, { source: 'SYSTEM' as const }]) {
    expect(orderKeys.caseQueue(filters)).not.toEqual(orderKeys.caseQueue({ ...filters, ...change }))
  }
  expect(readCaseSource({})).toBe('LEGACY')
})
it('never sends server metadata to case mutations', async () => {
  const fields = {
    title: 'Case',
    severity: 'HIGH' as const,
    caseType: 'OTHER' as const,
    blocking: false,
  }
  const payload = {
    ...fields,
    orderId: 'o1',
    source: 'SYSTEM',
    scopeId: 'scope',
    allowedActions: ['RETRY_VENDOR'],
  }
  await createOrderCase(payload)
  await updateOrderCase('c1', payload)
  expect(apiClient.post).toHaveBeenCalledWith('/api/orders/cases', { ...fields, orderId: 'o1' })
  expect(apiClient.patch).toHaveBeenCalledWith('/api/orders/cases/c1', fields)
})
