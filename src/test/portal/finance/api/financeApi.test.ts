import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getFinanceImportBatch,
  getOrderItemFinanceSnapshot,
  getSettlement,
  listCashFlow,
  listFinanceSnapshots,
  listImportBatches,
  listImportedFinanceData,
  listRefundReviews,
  listSettlements,
  listUnallocatedRefunds,
  recalculateOrderItem,
  reconcileSettlement,
} from '@/features/portal/finance/api/financeApi'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn(), post: vi.fn() } }))

describe('financeApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('normalizes the legacy root pagination returned by a running backend', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      data: { items: [], total: 12, page: 2, limit: 20, summaryByCurrency: [] },
    })

    await expect(listFinanceSnapshots({ page: 2, limit: 20 })).resolves.toMatchObject({
      pagination: { total: 12, page: 2, limit: 20 },
    })
  })

  it('normalizes legacy import batch pagination too', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      data: { items: [], total: 3, page: 1, limit: 20 },
    })

    await expect(listImportBatches()).resolves.toMatchObject({
      pagination: { total: 3, page: 1, limit: 20 },
    })
  })

  it.each([
    ['/api/finance/settlements', (signal: AbortSignal) => listSettlements({ page: 2 }, signal)],
    ['/api/finance/cash-flow', (signal: AbortSignal) => listCashFlow({ page: 2 }, signal)],
    [
      '/api/finance/imported-data/transactions',
      (signal: AbortSignal) => listImportedFinanceData('transactions', { page: 2 }, signal),
    ],
  ] as const)('forwards cancellation to %s', async (path, list) => {
    vi.mocked(apiClient.get).mockResolvedValue({ success: true, data: { items: [] } })
    const { signal } = new AbortController()

    await list(signal)

    expect(apiClient.get).toHaveBeenCalledWith(path, { params: { page: 2 }, signal })
  })

  it.each([
    ['unallocated', listUnallocatedRefunds, [{ id: 'refund-1', remainingAmount: 1500 }]],
    ['reviews', listRefundReviews, [{ orderItemId: 'item-1', reviewStatus: 'EXACT_FULL' }]],
  ] as const)('unwraps the %s refunds response before returning rows', async (path, list, rows) => {
    vi.mocked(apiClient.get).mockResolvedValue({ success: true, data: rows })

    await expect(list()).resolves.toEqual(rows)
    expect(apiClient.get).toHaveBeenCalledWith(`/api/finance/refunds/${path}`)
  })

  it('uses the finance investigation contracts', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ success: true, data: {} })
    vi.mocked(apiClient.post).mockResolvedValue({ success: true, data: {} })

    await getFinanceImportBatch('batch-1')
    await listImportedFinanceData('transactions', { salesChannelCode: 'AMAZON', limit: 10 })
    await getOrderItemFinanceSnapshot('item-1')
    await recalculateOrderItem('item-1')

    expect(apiClient.get).toHaveBeenCalledWith('/api/finance/import-batches/batch-1')
    expect(apiClient.get).toHaveBeenCalledWith('/api/finance/imported-data/transactions', {
      params: { salesChannelCode: 'AMAZON', limit: 10 },
    })
    expect(apiClient.get).toHaveBeenCalledWith('/api/finance/order-items/item-1/snapshot')
    expect(apiClient.post).toHaveBeenCalledWith('/api/finance/order-items/item-1/recalculate')
  })

  it('uses the settlement cash-flow contracts', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      data: { items: [], total: 0, page: 1, limit: 20, summaryByCurrency: [] },
    })

    await listSettlements({ dateFrom: '2026-09-01', dateTo: '2026-09-30' })
    await getSettlement('settlement-1', { page: 2, limit: 10 })
    await reconcileSettlement('settlement-1', {
      status: 'NEEDS_REVIEW',
      note: 'Ledger amount differs',
    })

    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/api/finance/settlements', {
      params: { dateFrom: '2026-09-01', dateTo: '2026-09-30' },
    })
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/api/finance/settlements/settlement-1', {
      params: { page: 2, limit: 10 },
    })
    expect(apiClient.post).toHaveBeenCalledWith('/api/finance/settlements/settlement-1/reconcile', {
      status: 'NEEDS_REVIEW',
      note: 'Ledger amount differs',
    })
  })
})
