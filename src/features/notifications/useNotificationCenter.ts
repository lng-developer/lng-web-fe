import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './api/notificationApi'

const notificationKey = ['notifications'] as const

export function useNotificationCenter(open: boolean, limit: number, unreadOnly = false) {
  const queryClient = useQueryClient()

  const countQuery = useQuery({
    queryKey: [...notificationKey, 'unread-count'],
    queryFn: getUnreadCount,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    // AppShell's important-notification watcher owns the shared unread polling.
    refetchInterval: false,
  })

  const inboxQuery = useInfiniteQuery({
    queryKey: [...notificationKey, 'inbox', limit, unreadOnly],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listNotifications(unreadOnly, limit, pageParam, signal),
    getNextPageParam: ({ pagination }) =>
      pagination.page * pagination.limit < pagination.total ? pagination.page + 1 : undefined,
    enabled: open,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: notificationKey })

  const readMutation = useMutation({
    mutationFn: markNotificationRead,
  })

  const readAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
  })

  return {
    countQuery,
    inboxQuery,
    readMutation,
    readAllMutation,
    refresh,
  }
}
