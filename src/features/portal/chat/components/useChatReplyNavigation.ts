import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useInfiniteQuery } from '@tanstack/react-query'

import { useFeedbackToast } from '@/shared/ui'

import { listChatMessages } from '../api/chatApi'
import { chatKeys } from '../api/chatKeys'

type HistoryPage = Awaited<ReturnType<typeof listChatMessages>>

const getNextHistoryPage = ({ pagination }: HistoryPage) =>
  pagination.page * pagination.limit < pagination.total ? pagination.page + 1 : undefined

export const useChatReplyNavigation = (conversationId: string | null, latest?: HistoryPage) => {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const feedRef = useRef<HTMLDivElement>(null)
  const latestJump = useRef(0)
  const [focusTarget, setFocusTarget] = useState<{
    id: string
    request: number
    conversationId: string
  }>()
  const limit = latest?.pagination.limit ?? 50
  const latestPageStartId = latest?.items[0]?.id
  const older = useInfiniteQuery({
    queryKey: [...chatKeys.messages(conversationId), 'older', limit],
    queryFn: async ({ pageParam, signal }) => {
      const page = await listChatMessages(conversationId!, { page: pageParam, limit }, signal)
      return { ...page, latestPageStartId }
    },
    initialPageParam: 2,
    getNextPageParam: getNextHistoryPage,
    enabled: false,
  })

  const messageItems = useMemo(() => {
    const items = [
      ...(older.data?.pages.flatMap((page) => page.items) ?? []),
      ...(latest?.items ?? []),
    ]
    return [...new Map(items.map((item) => [item.id, item])).values()].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    )
  }, [older.data, latest])

  const focusMessage = useCallback((id: string) => {
    const rows = feedRef.current?.querySelectorAll<HTMLElement>('[data-chat-message-id]')
    const row = Array.from(rows ?? []).find((element) => element.dataset.chatMessageId === id)
    if (!row) return false
    row.focus({ preventScroll: true })
    row.scrollIntoView?.({ block: 'center' })
    return true
  }, [])

  useEffect(() => {
    return () => {
      latestJump.current += 1
    }
  }, [conversationId])

  useLayoutEffect(() => {
    if (
      focusTarget &&
      focusTarget.conversationId === conversationId &&
      focusTarget.request === latestJump.current &&
      focusMessage(focusTarget.id)
    ) {
      latestJump.current += 1
    }
  }, [conversationId, focusMessage, focusTarget, messageItems])

  const jumpToMessage = async (id: string) => {
    const request = ++latestJump.current
    if (focusMessage(id) || !conversationId || !latest) return

    // New messages shift the offsets of previously fetched history pages.
    let refreshHistory = older.data?.pages.some(
      (page) => page.latestPageStartId !== latestPageStartId,
    )
    let hasOlderPage = older.data ? older.hasNextPage : latest.pagination.total > limit
    while (refreshHistory || hasOlderPage) {
      const page = refreshHistory
        ? await older.refetch({ cancelRefetch: false })
        : await older.fetchNextPage({ cancelRefetch: false })
      refreshHistory = false
      if (request !== latestJump.current) return
      if (page.isError) {
        toast('error', t('chatReply.jumpFailed'))
        return
      }
      if (page.data?.pages.some(({ items }) => items.some((message) => message.id === id))) {
        setFocusTarget({ id, request, conversationId })
        return
      }
      const lastPage = page.data?.pages.at(-1)
      hasOlderPage = lastPage !== undefined && getNextHistoryPage(lastPage) !== undefined
    }

    toast('warning', t('chatReply.unavailable'))
  }

  return { feedRef, messageItems, jumpToMessage }
}
