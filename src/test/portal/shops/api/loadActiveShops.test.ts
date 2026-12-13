import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/shops/api/shopApi', () => ({ listShops: vi.fn() }))

import { listAllActiveShops } from '@/features/portal/shops/api/loadActiveShops'
import { listShops, type Shop } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'

const shop: Shop = {
  id: 'shop-1',
  name: 'LNG Amazon US',
  currency: 'USD',
  status: 'ACTIVE',
  createdAt: '2026-07-01T00:00:00.000Z',
  updatedAt: '2026-07-01T00:00:00.000Z',
}

describe('listAllActiveShops', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each([true, false])(
    'keeps all active shops separate from page 1 (paged first: %s)',
    async (pagedFirst) => {
      const client = new QueryClient({ defaultOptions: { queries: { staleTime: 300_000 } } })
      const params = { page: 1, limit: 100, status: 'ACTIVE' } as const
      const firstPage = Array.from({ length: 100 }, (_, index) => ({
        ...shop,
        id: `shop-${index + 1}`,
      }))
      vi.mocked(listShops).mockImplementation(async ({ page, limit }) => ({
        items: page === 1 ? firstPage : [{ ...shop, id: 'shop-101' }],
        pagination: { total: 101, page, limit },
      }))
      const paged = () =>
        client.fetchQuery({ queryKey: shopKeys.list(params), queryFn: () => listShops(params) })
      const all = () =>
        client.fetchQuery({ queryKey: shopKeys.allActive(), queryFn: listAllActiveShops })
      if (pagedFirst) await paged()
      expect((await all()).items).toHaveLength(101)
      expect((await paged()).items).toHaveLength(100)
      expect(listShops).toHaveBeenCalledWith({ page: 2, limit: 100, status: 'ACTIVE' })
      await client.invalidateQueries({ queryKey: shopKeys.all })
      expect(client.getQueryState(shopKeys.allActive())?.isInvalidated).toBe(true)
      client.clear()
    },
  )
})
