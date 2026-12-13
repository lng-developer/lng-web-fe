import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  listOrderWorkbench,
  listOrderWorkbenchDetails,
  type OrderWorkbenchResult,
} from '@/features/portal/orders/api/orderApi'
import { fetchOrderWorkbenchDetail } from '@/features/portal/orders/api/orderWorkbenchDetailBatch'
import { ApiError } from '@/shared/api'

vi.mock('@/features/portal/orders/api/orderApi', () => ({
  listOrderWorkbench: vi.fn(),
  listOrderWorkbenchDetails: vi.fn(),
}))

function details(...orderIds: string[]): OrderWorkbenchResult {
  return {
    items: orderIds.map((id) => ({
      order: {
        id,
        externalOrderId: id,
        createdAt: null,
        orderedAt: null,
        status: null,
        buyer: {},
        shop: null,
        shippingService: {},
        shippingAddress: {},
        addressValidationStatus: null,
        pricing: { customerPaidAmount: 0, baseCostAmount: null, currency: null },
        handlingLabel: null,
        caseStatus: null,
        assignedStaffIds: [],
      },
      items: [],
    })),
    pagination: { page: 1, limit: orderIds.length, total: orderIds.length },
  }
}

describe('fetchOrderWorkbenchDetail', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('excludes canceled queued requests and does not group separate query clients', async () => {
    const client = new QueryClient()
    const otherClient = new QueryClient()
    const canceled = new AbortController()
    const active = new AbortController()
    vi.mocked(listOrderWorkbench).mockImplementation(async ({ recordId }) => details(recordId!))

    const removed = fetchOrderWorkbenchDetail(client, 'a', canceled.signal).catch((error) => error)
    const retained = fetchOrderWorkbenchDetail(client, 'b', active.signal)
    const isolated = fetchOrderWorkbenchDetail(otherClient, 'c', active.signal)
    canceled.abort()

    expect(await removed).toBe(canceled.signal.reason)
    expect(await retained).toEqual(details('b'))
    expect(await isolated).toEqual(details('c'))
    expect(listOrderWorkbenchDetails).not.toHaveBeenCalled()
    expect(vi.mocked(listOrderWorkbench).mock.calls.map(([params]) => params.recordId)).toEqual([
      'b',
      'c',
    ])
  })

  it('keeps the wire request alive for other orders and aborts when the final waiter leaves', async () => {
    const client = new QueryClient()
    const first = new AbortController()
    const second = new AbortController()
    let transport: AbortSignal | undefined
    vi.mocked(listOrderWorkbenchDetails).mockImplementation(async (_ids, signal) => {
      transport = signal
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      )
    })

    const a = fetchOrderWorkbenchDetail(client, 'a', first.signal).catch((error) => error)
    const b = fetchOrderWorkbenchDetail(client, 'b', second.signal).catch((error) => error)
    await vi.waitFor(() => expect(transport).toBeDefined())

    first.abort()
    expect(await a).toBe(first.signal.reason)
    expect(transport?.aborted).toBe(false)
    second.abort()
    expect(await b).toBe(second.signal.reason)
    expect(transport?.aborted).toBe(true)
  })

  it('resolves only an exact requested order and leaves a missing order empty', async () => {
    const client = new QueryClient()
    const signal = new AbortController().signal
    vi.mocked(listOrderWorkbenchDetails).mockResolvedValue(details('unrequested', 'a'))

    const [a, b] = await Promise.all([
      fetchOrderWorkbenchDetail(client, 'a', signal),
      fetchOrderWorkbenchDetail(client, 'b', signal),
    ])

    expect(a).toEqual(details('a'))
    expect(b).toEqual({ items: [], pagination: { page: 1, limit: 1, total: 0 } })
    expect(listOrderWorkbench).not.toHaveBeenCalled()
  })

  it('falls back to individual reads only when the batch endpoint is missing', async () => {
    const client = new QueryClient()
    const signal = new AbortController().signal
    vi.mocked(listOrderWorkbenchDetails).mockRejectedValue(new ApiError('Missing', { status: 404 }))
    vi.mocked(listOrderWorkbench).mockImplementation(async ({ recordId }) => details(recordId!))

    await expect(
      Promise.all([
        fetchOrderWorkbenchDetail(client, 'a', signal),
        fetchOrderWorkbenchDetail(client, 'b', signal),
      ]),
    ).resolves.toEqual([details('a'), details('b')])
    expect(listOrderWorkbench).toHaveBeenCalledTimes(2)
  })

  it('keeps server failures on the affected rows without retrying every order', async () => {
    const client = new QueryClient()
    const signal = new AbortController().signal
    const failure = new ApiError('Service unavailable', { status: 503 })
    vi.mocked(listOrderWorkbenchDetails).mockRejectedValue(failure)

    const outcome = await Promise.allSettled([
      fetchOrderWorkbenchDetail(client, 'a', signal),
      fetchOrderWorkbenchDetail(client, 'b', signal),
    ])

    expect(outcome).toEqual([
      { status: 'rejected', reason: failure },
      { status: 'rejected', reason: failure },
    ])
    expect(listOrderWorkbench).not.toHaveBeenCalled()
  })
})
