import { useEffect } from 'react'
import { type QueryClient, type QueryKey, useQueryClient } from '@tanstack/react-query'

import type { ChatMessage } from '../api/chatApi'
import { chatKeys } from '../api/chatKeys'
import { getSharedChatSocket } from './chatSocket'
import { useChatSocketReady } from './useChatSocketReady'

function batchUnreadRefresh(client: QueryClient, queryKey: QueryKey) {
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
  const ready = useChatSocketReady()
  useEffect(() => {
    const socket = getSharedChatSocket()
    if (!socket) return
    const chat = batchUnreadRefresh(client, chatKeys.unread)
    const notifications = batchUnreadRefresh(client, ['notifications'])
    const onMessageCreated = ({ message }: { message: ChatMessage }) => {
      if (message.senderAccountId !== accountId) chat.schedule()
    }
    const onMessageRead = (state: { accountId: string }) => {
      if (state.accountId === accountId) chat.schedule()
    }
    const refreshAll = () => {
      chat.schedule()
      notifications.schedule()
    }
    socket.on('connect', refreshAll)
    socket.on('message.created', onMessageCreated)
    socket.on('message.read', onMessageRead)
    socket.on('notification.created', notifications.schedule)
    return () => {
      chat.cancel()
      notifications.cancel()
      socket.off('connect', refreshAll)
      socket.off('message.created', onMessageCreated)
      socket.off('message.read', onMessageRead)
      socket.off('notification.created', notifications.schedule)
    }
  }, [accountId, client])
  return ready
}
