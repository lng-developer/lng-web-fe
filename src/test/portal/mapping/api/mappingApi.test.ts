import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn(), patch: vi.fn(), post: vi.fn() } }))

import {
  listMappingRuleHistory,
  listUnmatchedItems,
  previewMappingRule,
  selectFulfillmentCandidate,
} from '@/features/portal/mapping/api/mappingApi'
import { apiClient } from '@/shared/api'

describe('mappingApi', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(apiClient.get).mockResolvedValue({ data: { items: [], pagination: {} } })
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} })
  })

  it('omits blank optional query values from unmatched requests', async () => {
    await listUnmatchedItems({ shopId: 'shop-1', configCode: '', limit: 25 })

    expect(apiClient.get).toHaveBeenCalledWith('/api/mapping/order-items/unmatched', {
      params: { shopId: 'shop-1', limit: 25 },
    })
  })

  it('serializes bounded workbench filters', async () => {
    await listUnmatchedItems({
      q: 'J2501',
      blocker: 'LISTING_NOT_FOUND',
      stage: 'PRODUCT_MAPPING',
      age: 'OVER_24_HOURS',
      page: 1,
      limit: 20,
    })

    expect(apiClient.get).toHaveBeenCalledWith('/api/mapping/order-items/unmatched', {
      params: {
        q: 'J2501',
        blocker: 'LISTING_NOT_FOUND',
        stage: 'PRODUCT_MAPPING',
        age: 'OVER_24_HOURS',
        page: 1,
        limit: 20,
      },
    })
  })

  const selection = { vendorProductId: 'product-1', vendorCostCenterId: 'cost-1' }

  it('requests background selection and accepts a synchronous plan from older servers', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: { id: 'plan-1' } })

    await expect(selectFulfillmentCandidate('item-1', selection)).resolves.toEqual({
      id: 'plan-1',
    })
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/mapping/order-items/item-1/select',
      selection,
      { headers: { Prefer: 'respond-async' } },
    )
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('returns an already saved selection with background-sync status without polling', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      data: {
        id: 'job-1',
        type: 'MANUAL_VENDOR_SELECTION',
        status: 'COMPLETED',
        result: { id: 'plan-1', backgroundSyncPending: true },
      },
    })

    await expect(selectFulfillmentCandidate('item-1', selection)).resolves.toEqual({
      id: 'plan-1',
      backgroundSyncPending: true,
    })
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('checks queued selection immediately and up to three more times before 1s polling', async () => {
    vi.useFakeTimers()
    const job = { id: 'job-1', type: 'MANUAL_VENDOR_SELECTION', status: 'QUEUED' }
    const processing = { data: { ...job, status: 'PROCESSING' } }
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: job })
    vi.mocked(apiClient.get)
      .mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve(processing), 100)),
      )
      .mockResolvedValueOnce(processing)
      .mockResolvedValueOnce(processing)
      .mockResolvedValueOnce(processing)
      .mockResolvedValueOnce({ data: { ...job, status: 'COMPLETED', result: { id: 'plan-1' } } })

    try {
      const applied = selectFulfillmentCandidate('item-1', selection)
      await vi.advanceTimersByTimeAsync(0)
      expect(apiClient.get).toHaveBeenCalledTimes(1)
      for (let completedPolls = 1; completedPolls <= 3; completedPolls += 1) {
        await vi.advanceTimersByTimeAsync(249)
        expect(apiClient.get).toHaveBeenCalledTimes(completedPolls)
        await vi.advanceTimersByTimeAsync(1)
        expect(apiClient.get).toHaveBeenCalledTimes(completedPolls + 1)
      }
      await vi.advanceTimersByTimeAsync(999)
      expect(apiClient.get).toHaveBeenCalledTimes(4)
      await vi.advanceTimersByTimeAsync(1)
      await expect(applied).resolves.toEqual({
        id: 'plan-1',
      })
      expect(apiClient.get).toHaveBeenCalledTimes(5)
      expect(apiClient.get).toHaveBeenCalledWith('/api/orders/recheck-jobs/job-1')
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the regular polling budget when selection stays pending', async () => {
    vi.useFakeTimers()
    const job = { id: 'job-3', type: 'MANUAL_VENDOR_SELECTION', status: 'PROCESSING' }
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: job })
    vi.mocked(apiClient.get).mockResolvedValue({ data: job })

    try {
      const timedOut = expect(selectFulfillmentCandidate('item-1', selection)).rejects.toThrow(
        'Still processing. Refresh before retrying.',
      )
      await Promise.all([vi.runAllTimersAsync(), timedOut])
      expect(apiClient.get).toHaveBeenCalledTimes(64)
    } finally {
      vi.useRealTimers()
    }
  })

  it('surfaces a failed selection job', async () => {
    vi.useFakeTimers()
    const job = { id: 'job-2', type: 'MANUAL_VENDOR_SELECTION', status: 'QUEUED' }
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: job })
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: { ...job, status: 'FAILED', errorMessage: 'Selected vendor SKU is out of stock' },
    })

    try {
      const failed = expect(selectFulfillmentCandidate('item-1', selection)).rejects.toThrow(
        'Selected vendor SKU is out of stock',
      )
      await Promise.all([vi.runAllTimersAsync(), failed])
      expect(apiClient.get).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses the rule preview safety endpoint', async () => {
    const input = { ruleType: 'skuConfig' as const, rule: { configCode: 'TS1S' }, samples: [] }
    await previewMappingRule(input)
    expect(apiClient.post).toHaveBeenCalledWith('/api/mapping/rule-preview', input)
  })

  it('unwraps rule history items', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { items: [{ id: 'event-1' }] } })

    await expect(listMappingRuleHistory('skuConfig', 'rule-1')).resolves.toEqual([
      { id: 'event-1' },
    ])
  })
})
