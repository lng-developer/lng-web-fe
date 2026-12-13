import { queryOptions } from '@tanstack/react-query'

import { getUnreadCount } from './notificationApi'

export const notificationKeys = {
  all: ['notifications'] as const,
  unread: ['notifications', 'unread-count'] as const,
  inbox: ['notifications', 'inbox'] as const,
}

export const notificationUnreadOptions = () =>
  queryOptions({
    queryKey: notificationKeys.unread,
    queryFn: getUnreadCount,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
