import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useNotificationCenter } from '@/features/notifications/useNotificationCenter'
import { listNotifications, getUnreadCount } from '@/features/notifications/api/notificationApi'

vi.mock('@/features/notifications/api/notificationApi', () => ({
  listNotifications: vi.fn().mockResolvedValue({ items: [], pagination: { total: 0 } }),
  getUnreadCount: vi.fn().mockResolvedValue({ unreadCount: 0 }),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))
afterEach(cleanup)
it('shares unread data without starting extra polling timers in inbox components', async () => {
  vi.mocked(getUnreadCount).mockClear()
  vi.useFakeTimers()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const view = renderHook(
    () => {
      useNotificationCenter(false, 8)
      useNotificationCenter(false, 8)
    },
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  )
  try {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
  } finally {
    view.unmount()
    client.clear()
    vi.useRealTimers()
  }
})
it('loads subsequent server pages with a bounded page size', async () => {
  vi.mocked(listNotifications).mockImplementation(async (_unread, limit = 8, page = 1) => ({
    items: [],
    pagination: { page, limit, total: 16 },
  }))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { result } = renderHook(() => useNotificationCenter(true, 8), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  await waitFor(() => expect(result.current.inboxQuery.hasNextPage).toBe(true))
  await act(async () => {
    await result.current.inboxQuery.fetchNextPage()
  })
  expect(listNotifications).toHaveBeenCalledWith(false, 8, 2, expect.any(AbortSignal))
  await waitFor(() => expect(result.current.inboxQuery.data?.pages).toHaveLength(2))
  expect(result.current.inboxQuery.hasNextPage).toBe(false)
})
it('aborts the previous inbox request when the unread filter changes', async () => {
  vi.mocked(listNotifications).mockClear()
  vi.mocked(listNotifications).mockImplementationOnce(() => new Promise(() => {}))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { rerender, unmount } = renderHook(({ unread }) => useNotificationCenter(true, 8, unread), {
    initialProps: { unread: true },
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
  await waitFor(() => expect(listNotifications).toHaveBeenCalledOnce())
  const [unreadOnly, limit, page, signal] = vi.mocked(listNotifications).mock.calls[0]
  expect([unreadOnly, limit, page]).toEqual([true, 8, 1])
  rerender({ unread: false })
  await waitFor(() => expect(listNotifications).toHaveBeenCalledTimes(2))
  expect(signal?.aborted).toBe(true)
  expect(listNotifications).toHaveBeenLastCalledWith(false, 8, 1, expect.any(AbortSignal))
  unmount()
  client.clear()
})
