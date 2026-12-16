import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useImportantNotificationWatcher } from '@/features/notifications/hooks/useImportantNotificationWatcher'
import { notificationKeys } from '@/features/notifications/api/notificationKeys'
import { useNotificationCenter } from '@/features/notifications/useNotificationCenter'
import { getChatUnreadCount } from '@/features/portal/chat/api/chatApi'
import { chatKeys } from '@/features/portal/chat/api/chatKeys'
import {
  getSharedChatSocket,
  isSharedChatSocketConnected,
} from '@/features/portal/chat/realtime/chatSocket'
import {
  useChatUnreadCount,
  useUnreadSocketSync,
} from '@/features/portal/chat/realtime/useUnreadSocketSync'
import {
  type AppNotification,
  getUnreadCount,
  listNotifications,
} from '@/features/notifications/api/notificationApi'
import { useNotificationAlerts } from '@/shared/notification'

vi.mock('@/features/notifications/api/notificationApi', () => ({
  listNotifications: vi.fn().mockResolvedValue({ items: [], pagination: { total: 0 } }),
  getUnreadCount: vi.fn().mockResolvedValue({ unreadCount: 0 }),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))

vi.mock('@/features/portal/chat/api/chatApi', () => ({
  getChatUnreadCount: vi.fn().mockResolvedValue({ unreadCount: 0 }),
}))

vi.mock('@/shared/notification', () => ({
  useNotificationAlerts: vi.fn(() => ({
    alertImportantNotification: vi.fn(),
  })),
}))

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}))

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}))

vi.mock('@/features/portal/chat/realtime/chatSocket', () => ({
  getSharedChatSocket: vi.fn(),
  isSharedChatSocketConnected: vi.fn(),
}))

type MockListener = (...args: unknown[]) => void

function importantNotification(id: string, createdAt = Date.now()): AppNotification {
  return {
    id,
    type: 'ORDER_TRACKING_OVERDUE',
    title: 'Order tracking overdue',
    message: 'Order is missing tracking.',
    relatedResource: { type: 'order', id: 'order-1' },
    readAt: null,
    createdAt: new Date(createdAt).toISOString(),
    updatedAt: new Date(createdAt).toISOString(),
  }
}

describe('Notification realtime socket integration', () => {
  let mockSocket: {
    connected: boolean
    on: ReturnType<typeof vi.fn>
    off: ReturnType<typeof vi.fn>
    listeners: Record<string, MockListener[]>
  }
  let alertMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getUnreadCount).mockResolvedValue({ unreadCount: 0 })
    vi.mocked(listNotifications).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 10, total: 0 },
    })
    const listeners: Record<string, MockListener[]> = {}
    mockSocket = {
      connected: true,
      listeners,
      on: vi.fn((event: string, callback: MockListener) => {
        if (!listeners[event]) listeners[event] = []
        listeners[event].push(callback)
      }),
      off: vi.fn((event: string, callback: MockListener) => {
        if (listeners[event]) {
          listeners[event] = listeners[event].filter((cb) => cb !== callback)
        }
      }),
    }
    vi.mocked(getSharedChatSocket).mockReturnValue(
      mockSocket as unknown as ReturnType<typeof getSharedChatSocket>,
    )
    vi.mocked(isSharedChatSocketConnected).mockImplementation(() => mockSocket.connected)
    alertMock = vi.fn()
    vi.mocked(useNotificationAlerts).mockReturnValue({
      alertImportantNotification: alertMock,
    } as unknown as ReturnType<typeof useNotificationAlerts>)
  })

  afterEach(() => {
    cleanup()
    onlineManager.setOnline(true)
    vi.useRealTimers()
  })

  it('uses bootstrap counts on connect and reloads them on live events', async () => {
    vi.useFakeTimers()
    mockSocket.connected = false
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(chatKeys.unread, { unreadCount: 2 })
    client.setQueryData(notificationKeys.unread, { unreadCount: 0 })
    const { result, unmount } = renderHook(
      () => {
        const { socketReady, unreadEnabled } = useUnreadSocketSync('my-account')
        return [
          useChatUnreadCount(unreadEnabled, socketReady),
          useImportantNotificationWatcher(unreadEnabled),
        ]
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    )
    await act(async () => {
      mockSocket.connected = true
      mockSocket.listeners.connect.forEach((handler) => handler())
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(result.current).toEqual([2, 0])
    expect(getChatUnreadCount).not.toHaveBeenCalled()
    expect(getUnreadCount).not.toHaveBeenCalled()
    vi.mocked(getChatUnreadCount).mockResolvedValueOnce({ unreadCount: 3 })
    vi.mocked(getUnreadCount).mockResolvedValueOnce({ unreadCount: 1 })
    await act(async () => {
      mockSocket.listeners['message.created'].forEach((handler) =>
        handler({ message: { senderAccountId: 'other' } }),
      )
      mockSocket.listeners['notification.created'].forEach((handler) =>
        handler(importantNotification('new')),
      )
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(result.current).toEqual([3, 1])
    unmount()
    client.clear()
  })

  it.each([true, false])(
    'coordinates startup unread reads when the socket connects before the fallback is %s',
    async (connectBeforeFallback) => {
      vi.useFakeTimers()
      mockSocket.connected = false
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const { unmount } = renderHook(
        () => {
          const { socketReady, unreadEnabled } = useUnreadSocketSync('my-account')
          useChatUnreadCount(unreadEnabled, socketReady)
          useNotificationCenter(false, 8)
          useImportantNotificationWatcher(unreadEnabled)
        },
        {
          wrapper: ({ children }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
          ),
        },
      )
      expect(getChatUnreadCount).not.toHaveBeenCalled()
      expect(getUnreadCount).not.toHaveBeenCalled()

      if (!connectBeforeFallback) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(3000)
        })
        expect(getChatUnreadCount).toHaveBeenCalledTimes(1)
        expect(getUnreadCount).toHaveBeenCalledTimes(1)
      }

      if (connectBeforeFallback) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1800)
        })
        expect(getChatUnreadCount).not.toHaveBeenCalled()
        expect(getUnreadCount).not.toHaveBeenCalled()
      }
      await act(async () => {
        mockSocket.connected = true
        mockSocket.listeners.connect.forEach((handler) => handler())
        await vi.advanceTimersByTimeAsync(500)
      })
      const reads = connectBeforeFallback ? 1 : 2
      expect(getChatUnreadCount).toHaveBeenCalledTimes(reads)
      expect(getUnreadCount).toHaveBeenCalledTimes(reads)
      expect(listNotifications).not.toHaveBeenCalled()
      unmount()
      client.clear()
    },
  )

  it('uses socket alerts without reading the inbox on startup or after realtime unread changes', async () => {
    vi.useFakeTimers()
    vi.mocked(getUnreadCount).mockResolvedValue({ unreadCount: 12 })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { unmount } = renderHook(
      () => {
        useUnreadSocketSync('my-account')
        useImportantNotificationWatcher()
        useNotificationCenter(false, 8)
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(listNotifications).not.toHaveBeenCalled()
    expect(alertMock).not.toHaveBeenCalled()

    const incoming = importantNotification('live')
    vi.mocked(getUnreadCount).mockResolvedValue({ unreadCount: 13 })
    await act(async () => {
      for (let i = 0; i < 2; i++) {
        mockSocket.listeners['notification.created'].forEach((handler) => handler(incoming))
      }
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(listNotifications).not.toHaveBeenCalled()
    expect(alertMock).toHaveBeenCalledOnce()
    expect(client.getQueryData(['notifications', 'unread-count'])).toEqual({ unreadCount: 13 })
    unmount()
    client.clear()
  })

  it('recovers missed alerts on reconnect when the total unread count is unchanged', async () => {
    vi.useFakeTimers()
    vi.mocked(getUnreadCount).mockResolvedValue({ unreadCount: 2 })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { unmount } = renderHook(
      () => {
        useUnreadSocketSync('my-account')
        useImportantNotificationWatcher()
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    )
    const historical = importantNotification('historical', Date.now() - 60_000)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    const fromHealthyConnection = importantNotification('from-healthy-connection')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_600_000)
    })
    act(() => {
      mockSocket.connected = false
      mockSocket.listeners.disconnect.forEach((handler) => handler())
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    const missed = importantNotification('missed')
    vi.mocked(listNotifications).mockResolvedValue({
      items: [missed, fromHealthyConnection, historical],
      pagination: { page: 1, limit: 10, total: 3 },
    })
    await act(async () => {
      mockSocket.connected = true
      mockSocket.listeners.connect.forEach((handler) => handler())
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(alertMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 'noti-missed' }),
    )

    act(() => {
      mockSocket.listeners['notification.created'].forEach((handler) => handler(missed))
    })
    expect(alertMock).toHaveBeenCalledOnce()
    unmount()
    client.clear()
  })

  it('stops unread polling while connected, resumes offline and refreshes on reconnect', async () => {
    vi.useFakeTimers()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result, unmount } = renderHook(
      () => {
        const { socketReady, unreadEnabled } = useUnreadSocketSync('my-account')
        useChatUnreadCount(unreadEnabled, socketReady)
        useNotificationCenter(false, 8)
        useImportantNotificationWatcher(unreadEnabled)
        return socketReady
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(result.current).toBe(true)
    vi.mocked(getUnreadCount).mockClear()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(getUnreadCount).not.toHaveBeenCalled()

    act(() => {
      mockSocket.connected = false
      mockSocket.listeners.disconnect.forEach((handler) => handler())
    })
    expect(result.current).toBe(false)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(getUnreadCount).toHaveBeenCalled()
    expect(getChatUnreadCount).toHaveBeenCalled()
    vi.mocked(getUnreadCount).mockClear()
    vi.mocked(getChatUnreadCount).mockClear()
    await act(async () => {
      const updatedAt = Date.now() - 31_000
      client.setQueryData(chatKeys.unread, (data) => data, { updatedAt })
      client.setQueryData(notificationKeys.unread, (data) => data, { updatedAt })
      onlineManager.setOnline(false)
      onlineManager.setOnline(true)
      await vi.advanceTimersByTimeAsync(100)
      expect(getChatUnreadCount).not.toHaveBeenCalled()
      expect(getUnreadCount).not.toHaveBeenCalled()
      mockSocket.connected = true
      mockSocket.listeners.connect.forEach((handler) => handler())
      mockSocket.listeners.connect.forEach((handler) => handler())
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(result.current).toBe(true)
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    expect(getChatUnreadCount).toHaveBeenCalledTimes(1)
    vi.mocked(getUnreadCount).mockClear()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(getUnreadCount).not.toHaveBeenCalled()
    unmount()
    expect(Object.values(mockSocket.listeners).every((listeners) => listeners.length === 0)).toBe(
      true,
    )
    client.clear()
  })

  it.each([
    ['message.created', { message: { senderAccountId: 'another-account' } }, ['chat', 'unread']],
    ['message.read', { accountId: 'my-account' }, ['chat', 'unread']],
    ['notification.created', importantNotification('live'), ['notifications', 'unread-count']],
  ])(
    'refreshes unread state on %s without cancelling an in-flight fetch',
    async (event, payload, queryKey) => {
      vi.useFakeTimers()
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      const invalidateSpy = vi.spyOn(client, 'invalidateQueries')
      renderHook(() => useUnreadSocketSync('my-account'), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      })
      await act(async () => {
        mockSocket.listeners[event].forEach((handler) => handler(payload))
        await vi.advanceTimersByTimeAsync(500)
      })
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey }, { cancelRefetch: false })
    },
  )

  it('does not refresh chat unread for an own send or another account reading', async () => {
    vi.useFakeTimers()
    const client = new QueryClient()
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries')
    const { unmount } = renderHook(() => useUnreadSocketSync('my-account'), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })
    await act(async () => {
      mockSocket.listeners['message.created'].forEach((handler) =>
        handler({ message: { senderAccountId: 'my-account' } }),
      )
      mockSocket.listeners['message.read'].forEach((handler) =>
        handler({ accountId: 'another-account' }),
      )
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(invalidateSpy).not.toHaveBeenCalled()
    unmount()
    client.clear()
  })

  it('does not repeatedly refresh unread while an inactive inbox request is pending', async () => {
    vi.useFakeTimers()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { unmount } = renderHook(
      () => {
        useUnreadSocketSync('my-account')
        useImportantNotificationWatcher()
        useNotificationCenter(false, 8)
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    )
    const pendingInbox = client
      .fetchQuery({
        queryKey: ['notifications', 'inbox', 8, false],
        queryFn: () => new Promise(() => {}),
      })
      .catch(() => {})
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    vi.mocked(getUnreadCount).mockClear()
    await act(async () => {
      mockSocket.listeners['notification.created'].forEach((handler) =>
        handler(importantNotification('live')),
      )
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    unmount()
    client.clear()
    await pendingInbox
  })

  it('refreshes a mounted notification center once for a burst of notification.created events', async () => {
    vi.useFakeTimers()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const inbox = { items: [], pagination: { page: 1, limit: 8, total: 0 } }
    let finishInbox = () => {}
    vi.mocked(listNotifications).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishInbox = () => resolve(inbox)
        }),
    )

    const { unmount } = renderHook(
      () => {
        useUnreadSocketSync('my-account')
        useImportantNotificationWatcher()
        useNotificationCenter(true, 8)
      },
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      },
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(listNotifications).toHaveBeenCalledTimes(1)
    vi.mocked(getUnreadCount).mockClear()

    await act(async () => {
      for (const id of ['one', 'two']) {
        mockSocket.listeners['notification.created'].forEach((handler) =>
          handler(importantNotification(id)),
        )
      }
      await vi.advanceTimersByTimeAsync(500)
    })

    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    await act(async () => {
      finishInbox()
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(listNotifications).toHaveBeenCalledTimes(2)
    expect(getUnreadCount).toHaveBeenCalledTimes(1)
    unmount()
    client.clear()
  })

  it('alerts important notification instantly on notification.created in useImportantNotificationWatcher', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    renderHook(() => useImportantNotificationWatcher(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })

    const handler = mockSocket.listeners['notification.created']?.[0]
    expect(handler).toBeDefined()

    act(() => {
      handler?.({
        id: 'noti-overdue-1',
        type: 'ORDER_TRACKING_OVERDUE',
        title: 'Order tracking overdue: AMZ-123',
        message: 'Order AMZ-123 has shipByDate on 2026-11-17 but is missing tracking.',
        relatedResource: { type: 'order', id: 'order-1' },
        readAt: null,
      })
    })

    expect(alertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'noti-noti-overdue-1',
        title: 'Order tracking overdue: AMZ-123',
        message: expect.stringContaining('missing tracking'),
      }),
    )
  })
})
