import type { PropsWithChildren } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { InternalAxiosRequestConfig } from 'axios'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { getCurrentAccount } from '@/features/auth/api/authApi'
import { useMonthlyRevenueTarget } from '@/features/foundation/monthly-target/useMonthlyRevenueTarget'
import { useOperationsDashboard } from '@/features/foundation/useOperationsDashboard'
import { apiClient } from '@/shared/api'
import { setAccount, setGlobalPermissions, setPermissions } from '@/shared/auth/session'

const dateFrom = '2026-11-30T17:00:00.000Z'
const dateTo = '2026-12-11T16:59:59.999Z'
const overview = '/api/dashboard/overview'
const workbench = '/api/orders/workbench'
const originalAdapter = apiClient.defaults.adapter
const requests: InternalAxiosRequestConfig[] = []

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(
    (from: string) => useOperationsDashboard(from, dateTo, 'AMAZON', 'Asia/Ho_Chi_Minh', true),
    { wrapper, initialProps: dateFrom },
  )
}

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-10T17:30:00Z'))
  setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
  setGlobalPermissions(['REPORTS:READ'])
  apiClient.defaults.adapter = async (config) => {
    requests.push(config)
    const data =
      config.url === overview
        ? {
            orderSummary: { tabCounts: { ALL: 8 } },
            previousOrderSummary: { tabCounts: { ALL: 3 } },
            dailyProfit: [
              {
                date: '2026-12-01',
                currency: 'USD',
                revenueAmount: 2300,
                profitBeforeAdsAmount: 900,
              },
            ],
            sellerRanking: [{ sellerName: 'Dao', revenueAmount: 2300 }],
            unavailable: ['listingSummary'],
            asOf: '2026-12-10T17:30:00.000Z',
          }
        : { items: [] }
    return { data: { success: true, data }, status: 200, statusText: 'OK', headers: {}, config }
  }
})

afterEach(() => {
  cleanup()
  apiClient.defaults.adapter = originalAdapter
  requests.length = 0
  setAccount(null)
  setPermissions([])
  setGlobalPermissions([])
  vi.useRealTimers()
})

it('loads just overview and workbench, preserving successful panels on a partial failure', async () => {
  const { result } = renderDashboard()
  await waitFor(() => expect(result.current.value.recentOrdersLoading).toBe(false))
  expect(requests.map(({ url }) => url).sort()).toEqual([overview, workbench])
  expect(requests.find(({ url }) => url === overview)).toMatchObject({
    method: 'get',
    signal: expect.any(AbortSignal),
    params: {
      dateFrom,
      dateTo,
      salesChannelCode: 'AMAZON',
      timeZone: 'Asia/Ho_Chi_Minh',
      previousDateFrom: '2026-11-19T17:00:00.000Z',
      previousDateTo: '2026-11-30T16:59:59.999Z',
      financeDateFrom: '2026-10-31T17:00:00.000Z',
      month: '2026-12',
    },
  })
  expect(result.current.value).toMatchObject({
    displayedOrderTotal: 8,
    previousOrderTotal: 3,
    listingTotal: null,
    hasQueryError: true,
    topSellers: [{ name: 'Dao' }],
  })
  expect(result.current.value.timelinePoints[0]?.incomeGrowth).toBe(9)
  act(() => result.current.handle.setSearchQuery('ABC'))
  await waitFor(() => expect(requests).toHaveLength(3))
  expect(requests[2]).toMatchObject({ url: workbench, params: { search: 'ABC' } })
})

it('retains the original period while changing filters but drops it immediately on permission changes', async () => {
  const { result, rerender } = renderDashboard()
  await waitFor(() => expect(result.current.value.displayedOrderTotal).toBe(8))
  apiClient.defaults.adapter = (config) => {
    requests.push(config)
    return new Promise((_, reject) => config.signal?.addEventListener?.('abort', reject))
  }
  rerender('2026-12-08T17:00:00.000Z')
  expect(result.current.value).toMatchObject({
    overviewUpdating: true,
    recentUpdating: true,
    displayedOrderTotal: 8,
    financeLoading: false,
    recentOrdersLoading: false,
  })
  expect(result.current.value.timelinePoints[0]?.date).toBe('2026-12-01')
  expect(result.current.value.dailySummaryRows).toHaveLength(1)
  act(() => setGlobalPermissions([]))
  expect(result.current.value.displayedOrderTotal).toBeNull()
  expect(result.current.value.dailySummaryRows).toEqual([])
  expect(result.current.value.recentOrdersLoading).toBe(true)
})

it('reloads both reads when the same account moves to a different shop', async () => {
  const adapter = apiClient.defaults.adapter
  const changeShop = async (scopeId: string) => {
    const data = {
      account: { id: 'user', email: 'me@example.com' },
      roles: [],
      permissions: [],
      scopes: [{ scopeType: 'shop', scopeId, permissions: ['ORDERS:READ'] }],
    }
    apiClient.defaults.adapter = async (config) => {
      if (config.url !== '/api/auth/me' && typeof adapter === 'function') return adapter(config)
      return { data: { success: true, data }, status: 200, statusText: 'OK', headers: {}, config }
    }
    await getCurrentAccount()
    apiClient.defaults.adapter = adapter
  }
  await changeShop('A')
  renderDashboard()
  await waitFor(() => expect(requests).toHaveLength(2))
  await act(() => changeShop('B'))
  await waitFor(() => expect(requests).toHaveLength(4))
})

it('isolates cached data by account and omits finance fields for an orders-only user', async () => {
  setPermissions(['ORDERS:READ'])
  setGlobalPermissions([])
  const { result } = renderDashboard()
  await waitFor(() => expect(result.current.value.displayedOrderTotal).toBe(8))
  expect(result.current.value.topSellers).toEqual([])
  expect(result.current.value.timelinePoints).toEqual([])
  const params = requests.find(({ url }) => url === overview)?.params
  expect(params).not.toHaveProperty('month')
  expect(params).not.toHaveProperty('financeDateFrom')
  act(() => setAccount({ id: 'other', email: 'other@example.test' }))
  expect(result.current.value.displayedOrderTotal).toBeNull()
  await waitFor(() => expect(requests).toHaveLength(4))
})

it('aborts both outstanding requests on unmount', async () => {
  apiClient.defaults.adapter = (config) => {
    requests.push(config)
    return new Promise((_, reject) => config.signal?.addEventListener?.('abort', reject))
  }
  const { unmount } = renderDashboard()
  await waitFor(() => expect(requests).toHaveLength(2))
  unmount()
  expect(requests.every(({ signal }) => signal?.aborted)).toBe(true)
})

it('applies a target save only to the account and month that started it', async () => {
  const client = new QueryClient()
  const key = (scope: string, month = '2026-12') => [
    'foundation',
    'overview',
    scope,
    { month, dateFrom },
  ]
  const original = { month: '2026-12', targetAmount: 100, canEdit: true }
  const saved = { ...original, targetAmount: 200 }
  for (const queryKey of [key('first'), key('second'), key('first', '2026-11')]) {
    client.setQueryData(queryKey, { monthlyTarget: original, unavailable: [] })
  }
  let finish!: () => void
  apiClient.defaults.adapter = (config) =>
    new Promise((resolve) => {
      finish = () =>
        resolve({
          data: { success: true, data: saved },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        })
    })
  const { result, rerender } = renderHook(
    (scope) =>
      useMonthlyRevenueTarget(
        { scope, monthlyTarget: original, isPending: false, isError: false, isForbidden: false },
        dateFrom,
        dateTo,
      ),
    {
      initialProps: 'first',
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  )
  act(() => result.current.save.mutate(saved))
  await waitFor(() => expect(finish).toBeDefined())
  rerender('second')
  finish()
  await waitFor(() => expect(result.current.save.isSuccess).toBe(true))
  expect(client.getQueryData(key('first'))).toMatchObject({ monthlyTarget: saved })
  expect(client.getQueryData(key('first', '2026-11'))).toMatchObject({ monthlyTarget: original })
  expect(client.getQueryData(key('second'))).toMatchObject({ monthlyTarget: original })
})
