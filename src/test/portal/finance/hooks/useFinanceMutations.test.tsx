import { renderHook, act, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { useFinanceMutations } from '@/features/portal/finance/hooks/useFinanceMutations'

vi.mock('@/shared/ui', () => ({ useFeedbackToast: () => vi.fn() }))
vi.mock('@/features/portal/finance/api/financeApi', () => ({
  recalculateOrder: vi.fn().mockResolvedValue({}),
  recalculateOrderItem: vi.fn().mockResolvedValue({}),
  recalculateOrders: vi.fn().mockResolvedValue({ successCount: 1, failureCount: 0 }),
  exportFinanceSnapshotsCsv: vi.fn(),
}))
afterEach(cleanup)
it.each(['recalculate', 'recalculateItem', 'recalculateBulk'] as const)(
  '%s refreshes snapshot-backed reports without refreshing ads reports',
  async (name) => {
    const client = new QueryClient()
    const snapshotBackedReports = [
      ['reports', 'filter-options'],
      ['reports', 'order-cost', { shopId: 'shop-id' }],
      ['reports', 'coverage', { shopId: 'shop-id' }],
      ['reports', 'sellers', { shopId: 'shop-id' }],
      ['reports', 'teams', { shopId: 'shop-id' }],
      ['reports', 'seller-daily', { shopId: 'shop-id' }],
    ]
    const adsReports = [
      ['reports', 'ads-daily', { shopId: 'shop-id' }],
      ['reports', 'ads-seller-daily', { shopId: 'shop-id' }],
      ['reports', 'channels', { shopId: 'shop-id' }],
    ]
    for (const key of [...snapshotBackedReports, ...adsReports]) client.setQueryData(key, [])

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useFinanceMutations(), { wrapper })
    await act(async () => {
      if (name === 'recalculateBulk') {
        await result.current.recalculateBulk.mutateAsync(['id'])
      } else {
        await result.current[name].mutateAsync('id')
      }
    })
    for (const key of snapshotBackedReports) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    }
    for (const key of adsReports) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(false)
    }
  },
)
