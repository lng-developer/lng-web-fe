import { useEffect, useState } from 'react'
import { type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query'

import { notificationKeys } from '@/features/notifications/api/notificationQueries'

import type { ChatMessage } from '../api/chatApi'
import { chatKeys } from '../api/chatKeys'
import { getSharedChatSocket } from './chatSocket'
import { useChatSocketReady } from './useChatSocketReady'

const SOCKET_STARTUP_WAIT_MS = 300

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

// Mounted once by AppShell; all unread observers share the same query cache.
export function useUnreadSocketSync(accountId: string) {
  const client = useQueryClient()
  const socketReady = useChatSocketReady()
  const [unreadAccountId, setUnreadAccountId] = useState<string>()

  useEffect(() => {
    const socket = getSharedChatSocket()
    if (!socket) {
      const timer = setTimeout(() => setUnreadAccountId(accountId), 0)
      return () => clearTimeout(timer)
    }

    const chat = batchQueryRefresh(client, chatKeys.unread)
    const notificationCount = batchQueryRefresh(client, notificationKeys.unread)
    const notificationInbox = batchQueryRefresh(client, notificationKeys.inbox)
    let readsStarted = false
    let refreshOnConnect = false

    const startReads = () => {
      clearTimeout(startupTimer)
      readsStarted = true
      setUnreadAccountId(accountId)
    }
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
      if (!readsStarted) startReads()
      if (refreshOnConnect) {
        refreshOnConnect = false
        chat.schedule()
        refreshNotifications()
      }
    }
    const onDisconnect = () => {
      if (readsStarted) refreshOnConnect = true
    }
    // Give the first connection a chance to serve as the initial refresh.
    const startupTimer = setTimeout(
      () => {
        refreshOnConnect = !socket.connected
        startReads()
      },
      socket.connected ? 0 : SOCKET_STARTUP_WAIT_MS,
    )

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onDisconnect)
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
      socket.off('connect_error', onDisconnect)
      socket.off('message.created', onMessageCreated)
      socket.off('message.read', onMessageRead)
      socket.off('notification.created', refreshNotifications)
    }
  }, [accountId, client])

  return { socketReady, unreadEnabled: unreadAccountId === accountId }
}
