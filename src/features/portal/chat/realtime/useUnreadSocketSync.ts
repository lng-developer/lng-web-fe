import { useEffect, useState } from 'react'
import { type QueryClient, type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query'

import { notificationKeys } from '@/features/notifications/api/notificationKeys'

import { getChatUnreadCount, type ChatMessage } from '../api/chatApi'
import { chatKeys } from '../api/chatKeys'
import { getSharedChatSocket } from './chatSocket'
import { useChatSocketReady } from './useChatSocketReady'

// Allow the first socket handshake to complete during a cold dashboard load.
const SOCKET_STARTUP_WAIT_MS = 2500

export function useChatUnreadCount(enabled: boolean, socketReady: boolean) {
  const { data } = useQuery({
    queryKey: chatKeys.unread,
    queryFn: getChatUnreadCount,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled,
    refetchInterval: socketReady ? false : 30_000,
  })
  return data?.unreadCount ?? 0
}

function batchQueryRefresh(client: QueryClient, queryKey: QueryKey) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let needsRefresh = false
  let stopped = false
  const schedule = () => {
    if (stopped) return
    if (running) {
      needsRefresh = true
      return
    }
    timer ??= setTimeout(async () => {
      timer = undefined
      running = true
      // A fetch started before the socket event may return an older value.
      needsRefresh = client.isFetching({ queryKey, type: 'active' }) > 0
      await client.invalidateQueries({ queryKey }, { cancelRefetch: false })
      running = false
      if (needsRefresh) schedule()
    }, 50)
  }
  const cancel = () => {
    stopped = true
    clearTimeout(timer)
  }
  return { schedule, cancel }
}

// Mounted once by AppShell, alongside the two unread queries.
export function useUnreadSocketSync(accountId: string) {
  const client = useQueryClient()
  const socketReady = useChatSocketReady()
  const [unreadAccountId, setUnreadAccountId] = useState<string>()

  useEffect(() => {
    const socket = getSharedChatSocket()
    let refreshOnConnect = false
    // Give the first connection a chance to serve as the initial refresh.
    const startupTimer = setTimeout(
      () => {
        refreshOnConnect = !socket?.connected
        setUnreadAccountId(accountId)
      },
      socket && !socket.connected ? SOCKET_STARTUP_WAIT_MS : 0,
    )
    if (!socket) return () => clearTimeout(startupTimer)

    const chat = batchQueryRefresh(client, chatKeys.unread)
    const notificationCount = batchQueryRefresh(client, notificationKeys.unread)
    const notificationInbox = batchQueryRefresh(client, notificationKeys.inbox)
    const onMessageCreated = ({ message }: { message: ChatMessage }) => {
      if (message.senderAccountId !== accountId) chat.schedule()
    }
    const onMessageRead = (state: { accountId: string }) => {
      if (state.accountId === accountId) chat.schedule()
    }
    const refreshNotifications = () => {
      notificationCount.schedule()
      notificationInbox.schedule()
    }
    const onConnect = () => {
      clearTimeout(startupTimer)
      setUnreadAccountId(accountId)
      if (refreshOnConnect) {
        refreshOnConnect = false
        chat.schedule()
        refreshNotifications()
      }
    }
    const onDisconnect = () => {
      refreshOnConnect = true
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('message.created', onMessageCreated)
    socket.on('message.read', onMessageRead)
    socket.on('notification.created', refreshNotifications)

    return () => {
      clearTimeout(startupTimer)
      chat.cancel()
      notificationCount.cancel()
      notificationInbox.cancel()
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('message.created', onMessageCreated)
      socket.off('message.read', onMessageRead)
      socket.off('notification.created', refreshNotifications)
    }
  }, [accountId, client])

  return { socketReady, unreadEnabled: unreadAccountId === accountId }
}
