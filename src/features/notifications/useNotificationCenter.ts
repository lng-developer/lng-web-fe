import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './api/notificationApi'

import { notificationKeys, notificationUnreadOptions } from './api/notificationQueries'

export function useNotificationCenter(
  open: boolean,
  limit: number,
  unreadOnly = false,
  unreadEnabled = true,
) {
  const queryClient = useQueryClient()

  const countQuery = useQuery({
    ...notificationUnreadOptions(),
    enabled: unreadEnabled,
    // AppShell's important-notification watcher owns the shared unread polling.
    refetchInterval: false,
  })

  const inboxQuery = useInfiniteQuery({
    queryKey: [...notificationKeys.inbox, limit, unreadOnly],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => listNotifications(unreadOnly, limit, pageParam, signal),
    getNextPageParam: ({ pagination }) =>
      pagination.page * pagination.limit < pagination.total ? pagination.page + 1 : undefined,
    enabled: open,
    staleTime: 30_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: notificationKeys.all })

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
