import { useEffect, useEffectEvent, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import {
  type AppNotification,
  getUnreadCount,
  listNotifications,
} from '@/features/notifications/api/notificationApi'
import { notificationKeys } from '@/features/notifications/api/notificationKeys'
import { notificationTarget } from '@/features/notifications/notificationTarget'
import { isImportantNotification } from '@/features/notifications/utils/notificationUrgency'
import { getSharedChatSocket } from '@/features/portal/chat/realtime/chatSocket'
import { useChatSocketReady } from '@/features/portal/chat/realtime/useChatSocketReady'
import { useNotificationAlerts } from '@/shared/notification'

const RECOVERY_OVERLAP_MS = 60_000

export function useImportantNotificationWatcher(unreadEnabled = true) {
  const socketReady = useChatSocketReady()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { alertImportantNotification } = useNotificationAlerts()
  const previousUnreadCountRef = useRef<number | null>(null)
  const alertedIdsRef = useRef<Set<string>>(new Set())
  const recoverOfflineRef = useRef<(() => void) | null>(null)

  const countQuery = useQuery({
    queryKey: notificationKeys.unread,
    queryFn: getUnreadCount,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    enabled: unreadEnabled,
    refetchInterval: socketReady ? false : 60_000,
    refetchIntervalInBackground: false,
  })

  const alertItem = useEffectEvent((item: AppNotification) => {
    if (
      !item ||
      item.readAt ||
      alertedIdsRef.current.has(item.id) ||
      !isImportantNotification(item)
    ) {
      return
    }

    alertedIdsRef.current.add(item.id)
    const target = notificationTarget(item)
    alertImportantNotification({
      id: `noti-${item.id}`,
      title: item.title,
      message: item.message,
      actionText: t('notificationAlerts.viewDetail'),
      flashText: t('notificationAlerts.titleFlashNotification'),
      onAction: target ? () => navigate(target) : undefined,
    })
  })

  useEffect(() => {
    const socket = getSharedChatSocket()
    // Start at mount so recovery cannot turn pre-existing inbox entries into popups.
    const mountedAt = Date.now()
    let recoveredThrough = mountedAt
    let gapStartedAt: number | null = null
    let interrupted = false
    let recovery: AbortController | undefined

    async function recoverMissed() {
      recovery?.abort()
      const { signal } = (recovery = new AbortController())
      const since = Math.max(recoveredThrough, gapStartedAt ?? mountedAt)
      const through = Math.max(mountedAt, Date.now() - RECOVERY_OVERLAP_MS)
      const limit = 10
      let page = 1
      try {
        for (;;) {
          const inbox = await listNotifications(true, limit, page, signal)
          if (signal.aborted) return
          for (const item of inbox.items) {
            if (Date.parse(item.createdAt) > since) alertItem(item)
          }
          const oldest = inbox.items.at(-1)
          if (
            !oldest ||
            Date.parse(oldest.createdAt) <= since ||
            page * limit >= inbox.pagination.total
          )
            break
          page++
        }
        recoveredThrough = through
        if (!interrupted) gapStartedAt = null
      } catch {
        // The next offline unread increase or reconnect can retry recovery.
      }
    }

    const recover = () => void recoverMissed()
    const onDisconnect = () => {
      interrupted = true
      // Leave room for disconnect detection and small clock differences.
      gapStartedAt ??= Math.max(mountedAt, Date.now() - RECOVERY_OVERLAP_MS)
    }
    const onConnect = () => {
      if (gapStartedAt !== null) recover()
      interrupted = false
    }
    const onNotification = (item: AppNotification) => alertItem(item)
    recoverOfflineRef.current = recover
    socket?.on('notification.created', onNotification)
    socket?.on('disconnect', onDisconnect)
    socket?.on('connect_error', onDisconnect)
    socket?.on('connect', onConnect)
    return () => {
      recovery?.abort()
      recoverOfflineRef.current = null
      socket?.off('notification.created', onNotification)
      socket?.off('disconnect', onDisconnect)
      socket?.off('connect_error', onDisconnect)
      socket?.off('connect', onConnect)
    }
  }, [])

  const currentCount = countQuery.data?.unreadCount
  useEffect(() => {
    if (typeof currentCount !== 'number') return

    const prevCount = previousUnreadCountRef.current
    previousUnreadCountRef.current = currentCount
    if (!socketReady && prevCount !== null && currentCount > prevCount) {
      recoverOfflineRef.current?.()
    }
  }, [currentCount, socketReady])

  return currentCount ?? 0
}
