import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { OrderDetailLoader } from '@/features/portal/orders/components/OrderDetailLoader'
import { useOrderWorkbenchQuery } from '@/features/portal/orders/hooks/useOrderWorkbenchQuery'
import { OrderWorkbenchExpandedRow } from '@/features/portal/orders/pages/OrderWorkbenchExpandedRow'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn() } }))
vi.mock('@/features/portal/orders/pages/OrderInlinePanel', () => ({
  OrderInlinePanel: ({ row }: { row: OrderWorkbenchRow }) => <div>{row.order.id} details</div>,
}))

function makeRow(id: string): OrderWorkbenchRow {
  return {
    order: {
      id,
      externalOrderId: id,
      status: 'PROCESSING',
      createdAt: null,
      orderedAt: null,
      buyer: {},
      shop: null,
      shippingAddress: {},
      shippingService: {},
      addressValidationStatus: null,
      pricing: { customerPaidAmount: 0, baseCostAmount: null, currency: null },
      handlingLabel: null,
      caseStatus: null,
      assignedStaffIds: [],
    },
    items: [],
  }
}

describe('OrderWorkbenchExpandedRow', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.resetAllMocks()
  })

  it('renders supplied details near the viewport without another API request', async () => {
    const observers: IntersectionObserverCallback[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          observers.push(callback)
        }
        observe() {}
        disconnect() {}
      },
    )
    render(<OrderWorkbenchExpandedRow row={makeRow('a')} canWrite={false} canOperate={false} />)
    expect(screen.queryByText('a details')).toBeNull()
    act(() =>
      observers[0](
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    )
    expect(await screen.findByText('a details')).toBeVisible()
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('automatically fetches a table row detail only once it approaches the viewport', async () => {
    const observers: IntersectionObserverCallback[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          observers.push(callback)
        }
        observe() {}
        disconnect() {}
      },
    )
    const row = makeRow('a')
    vi.mocked(apiClient.get).mockResolvedValue({ data: { items: [row] } })
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <OrderWorkbenchExpandedRow row={row} loadDetail canWrite={false} canOperate={false} />
      </QueryClientProvider>,
    )
    expect(apiClient.get).not.toHaveBeenCalled()
    act(() =>
      observers[0](
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    )
    expect(await screen.findByText('a details')).toBeVisible()
    expect(apiClient.get).toHaveBeenCalledExactlyOnceWith('/api/orders/workbench', {
      params: { recordId: 'a', page: 1, limit: 1, tab: 'ALL' },
      signal: expect.any(AbortSignal),
    })
    client.clear()
  })

  it('loads nearby rows in one request and keeps each detail under its own order key', async () => {
    const observers: IntersectionObserverCallback[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          observers.push(callback)
        }
        observe() {}
        disconnect() {}
      },
    )
    const rows = ['a', 'b', 'c'].map(makeRow)
    vi.mocked(apiClient.get).mockResolvedValue({ data: { items: [rows[1], rows[0]] } })
    const client = new QueryClient()
    const { rerender } = render(
      <QueryClientProvider client={client}>
        {rows.map((row) => (
          <OrderWorkbenchExpandedRow
            key={row.order.id}
            row={row}
            loadDetail
            canWrite={false}
            canOperate={false}
          />
        ))}
      </QueryClientProvider>,
    )
    expect(apiClient.get).not.toHaveBeenCalled()
    act(() => {
      for (const callback of observers.slice(0, 2)) {
        callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        )
      }
    })

    expect(await screen.findByText('a details')).toBeVisible()
    expect(await screen.findByText('b details')).toBeVisible()
    expect(screen.queryByText('c details')).toBeNull()
    expect(apiClient.get).toHaveBeenCalledExactlyOnceWith('/api/orders/workbench/details', {
      params: { recordIds: 'a,b' },
      signal: expect.any(AbortSignal),
    })
    rerender(
      <QueryClientProvider client={client}>
        <OrderDetailLoader orderId="a">
          {(row) => <div>{row.order.id} modal</div>}
        </OrderDetailLoader>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('a modal')).toBeVisible()
    expect(apiClient.get).toHaveBeenCalledTimes(1)
    client.clear()
  })

  it('loads full rows through the existing workbench endpoint with no summary parameter', async () => {
    const data = { items: [makeRow('a')], pagination: { page: 1, limit: 50, total: 1 } }
    vi.mocked(apiClient.get).mockResolvedValue({ data })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useOrderWorkbenchQuery({ page: 1, limit: 50 }), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(data)
    expect(apiClient.get).toHaveBeenCalledExactlyOnceWith('/api/orders/workbench', {
      params: { page: 1, limit: 50 },
      signal: expect.any(AbortSignal),
    })
    client.clear()
  })
})
