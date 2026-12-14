import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'

import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './api/notificationApi'

import { notificationKeys } from './api/notificationKeys'

export function useNotificationCenter(open: boolean, limit: number, unreadOnly = false) {
  const queryClient = useQueryClient()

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
    meta: { skipGlobalToast: true },
  })

  const readAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    meta: { skipGlobalToast: true },
  })

  return {
    inboxQuery,
    readMutation,
    readAllMutation,
    refresh,
  }
}
