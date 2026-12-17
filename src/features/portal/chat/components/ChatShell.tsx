import { useActionAccess } from '@/shared/auth/permissions'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ExpandOutlined, MessageOutlined, SearchOutlined, TeamOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Avatar, Badge, Button, Empty, Input, Popover, Tooltip, Typography } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  type ChatConversation,
  type ChatMessage,
  type ChatParticipant,
  createConversation,
  listChatParticipants,
  markChatConversationRead,
} from '@/features/portal/chat/api/chatApi'
import {
  chatConversationOptions,
  receiveChatMessage,
  refreshChatAfterReconnect,
  refreshChatUnreadWithoutSocket,
} from '@/features/portal/chat/api/chatQueries'
import { chatKeys } from '@/features/portal/chat/api/chatKeys'
import { type ChatSocket, createChatSocket } from '@/features/portal/chat/realtime/chatSocket'
import { useCloseOnOutsideScroll } from '@/shared/hooks/useCloseOnOutsideScroll'
import { requestDesktopNotificationPermission, useNotificationAlerts } from '@/shared/notification'
import { EmployeeAvatar } from '@/shared/ui'
import {
  conversationTitle,
  formatRelativeTime,
  matchesConversationSearch,
  matchesParticipantSearch,
  messagePreviewText,
  participantLabel,
} from './chatViewUtils'
import { QuickChatBox } from './QuickChatBox'
import { QuickChatBubble } from './QuickChatBubble'

import styles from './ChatShell.module.scss'

const CHAT_PREVIEW_LIMIT = 8
const MAX_CHAT_HEADS = 5
type ChatPage<T> = { items: T[]; pagination: { page: number; limit: number; total: number } }

type ChatShellProps = {
  account: CurrentAccount
  unreadCount: number
}

export function ChatShell({ account, unreadCount }: ChatShellProps) {
  const { t } = useTranslation()
  const { alertImportantNotification } = useNotificationAlerts()
  const can = useActionAccess()
  const queryClient = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const [isChatPreviewOpen, setIsChatPreviewOpen] = useState(false)
  const [previewSearch, setPreviewSearch] = useState('')
  const [openQuickConversationIds, setOpenQuickConversationIds] = useState<string[]>([])
  const [minimizedQuickConversationIds, setMinimizedQuickConversationIds] = useState<string[]>([])
  const [activeQuickChat, setActiveQuickChat] = useState<{
    id: string
    focusRequest: number
  } | null>(null)
  const [socketReady, setSocketReady] = useState(false)
  const [dismissedUnreadBubbles, setDismissedUnreadBubbles] = useState<
    Record<string, string | null>
  >({})
  const [incomingConversations, setIncomingConversations] = useState<
    Record<string, ChatConversation>
  >({})
  const chatPreviewRef = useRef<HTMLDivElement>(null)
  const chatSocketRef = useRef<ChatSocket | null>(null)
  const chatLabel = t('shell.navigation.chat')
  const isChatWorkspace = location.pathname === '/portal/chat'
  const overlayRoot = typeof document === 'undefined' ? null : document.body
  const timeLabels = {
    now: t('chat.time.now'),
    minute: t('chat.time.minute'),
    hour: t('chat.time.hour'),
    day: t('chat.time.day'),
  }

  useCloseOnOutsideScroll(isChatPreviewOpen, chatPreviewRef, setIsChatPreviewOpen)

  const { mutate: markQuickConversationRead } = useMutation({
    mutationFn: async (conversationId: string) => {
      if (can('CHAT:MARK_READ', true)) await markChatConversationRead(conversationId)
    },
    onSuccess: () => {
      refreshChatUnreadWithoutSocket(queryClient)
      void queryClient.invalidateQueries(
        { queryKey: [...chatKeys.all, 'conversations'] },
        { cancelRefetch: false },
      )
    },
  })

  const markConversationAsRead = useCallback(
    (conversationId: string) => {
      setIncomingConversations((current) => {
        if (!(conversationId in current)) return current
        const next = { ...current }
        delete next[conversationId]
        return next
      })
      queryClient.setQueriesData<ChatPage<ChatConversation>>(
        { queryKey: [...chatKeys.all, 'conversations'] },
        (current) =>
          current
            ? {
                ...current,
                items: current.items.map((item) =>
                  item.id === conversationId
                    ? { ...item, unreadCount: 0, hasUnreadFromOthers: false }
                    : item,
                ),
              }
            : current,
      )
      markQuickConversationRead(conversationId)
    },
    [markQuickConversationRead, queryClient],
  )

  const isChatOpen = isChatPreviewOpen || openQuickConversationIds.length > 0
  const hasIncomingBubbles = Object.keys(incomingConversations).length > 0
  const chatConversations = useQuery({
    ...chatConversationOptions(),
    enabled: isChatOpen && can('CHAT:LIST_CONVERSATIONS', true),
    refetchInterval: !socketReady && isChatPreviewOpen ? 30_000 : false,
  })
  const chatParticipants = useQuery({
    queryKey: ['chat-participants'],
    queryFn: ({ signal }) => listChatParticipants({ limit: 100 }, signal),
    enabled: (isChatOpen || hasIncomingBubbles) && can('CHAT:LIST_PARTICIPANTS', true),
  })
  const participantById = useMemo(
    () =>
      new Map(
        (chatParticipants.data?.items ?? []).map((participant) => [participant.id, participant]),
      ),
    [chatParticipants.data?.items],
  )
  const recentConversations = useMemo(
    () => chatConversations.data?.items ?? [],
    [chatConversations.data?.items],
  )

  const createDirectChatMutation = useMutation({
    mutationFn: (participantAccountId: string) =>
      createConversation({
        type: 'DIRECT',
        title: null,
        participantAccountIds: [participantAccountId],
      }),
    onSuccess: (conversation) => {
      openQuickChat(conversation.id)
      void queryClient.invalidateQueries({ queryKey: [...chatKeys.all, 'conversations'] })
    },
  })

  const handleSelectParticipant = (participant: ChatParticipant) => {
    const existing = (chatConversations.data?.items ?? []).find(
      (conv) => conv.type === 'DIRECT' && conv.participantAccountIds.includes(participant.id),
    )
    if (existing) {
      openQuickChat(existing.id)
    } else {
      createDirectChatMutation.mutate(participant.id)
    }
  }

  const filteredConversations = useMemo(() => {
    const withMessages = recentConversations.filter((conv) => Boolean(conv.lastMessageAt))
    if (!previewSearch.trim()) return withMessages
    return withMessages.filter((conv) =>
      matchesConversationSearch(conv, participantById, account.account.id, previewSearch),
    )
  }, [recentConversations, participantById, account.account.id, previewSearch])

  const matchingOtherParticipants = useMemo(() => {
    if (!previewSearch.trim()) return []
    const conversationParticipantIds = new Set(
      filteredConversations.flatMap((c) => c.participantAccountIds),
    )
    return (chatParticipants.data?.items ?? []).filter(
      (p) =>
        p.id !== account.account.id &&
        !conversationParticipantIds.has(p.id) &&
        matchesParticipantSearch(p, previewSearch),
    )
  }, [chatParticipants.data?.items, account.account.id, filteredConversations, previewSearch])

  // Active open windows (excluding those minimized into bubbles)
  const openExpandedIds = openQuickConversationIds.filter(
    (id) => !minimizedQuickConversationIds.includes(id),
  )
  const visibleWindowIds = [...openExpandedIds].reverse()

  const markVisibleChatsRead = useEffectEvent(() => {
    if (document.visibilityState !== 'visible') return
    for (const conversationId of openExpandedIds) markConversationAsRead(conversationId)
  })
  useEffect(() => {
    const onVisibilityChange = () => markVisibleChatsRead()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  const conversationById = useMemo(() => {
    const map = new Map<string, ChatConversation>()
    for (const conversation of recentConversations) map.set(conversation.id, conversation)
    for (const [id, incoming] of Object.entries(incomingConversations)) {
      const existing = map.get(id)
      if (
        !existing ||
        (incoming.lastMessageAt &&
          (!existing.lastMessageAt || incoming.lastMessageAt >= existing.lastMessageAt))
      ) {
        map.set(id, {
          ...existing,
          ...incoming,
          hasUnreadFromOthers: existing?.hasUnreadFromOthers || incoming.hasUnreadFromOthers,
          unreadCount: Math.max(existing?.unreadCount || 0, incoming.unreadCount || 0),
        })
      }
    }
    return map
  }, [incomingConversations, recentConversations])

  const unreadConversations = Array.from(conversationById.values())
    .filter(
      (conversation) =>
        conversation.hasUnreadFromOthers && !openExpandedIds.includes(conversation.id),
    )
    .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
  const activeUnreadBubbles = unreadConversations.filter(
    (conversation) => dismissedUnreadBubbles[conversation.id] !== conversation.lastMessageAt,
  )
  const hasUnreadFromOthers =
    unreadCount > 0 || hasIncomingBubbles || (isChatOpen && activeUnreadBubbles.length > 0)

  const openQuickChat = useCallback(
    (conversationId: string) => {
      setIsChatPreviewOpen(false)
      setPreviewSearch('')
      setOpenQuickConversationIds((prev) => {
        const withoutIt = prev.filter((id) => id !== conversationId)
        const next = [...withoutIt, conversationId]
        const maxWindows = typeof window !== 'undefined' && window.innerWidth < 1024 ? 2 : 3
        return next.length > maxWindows ? next.slice(-maxWindows) : next
      })
      setMinimizedQuickConversationIds((prev) => prev.filter((id) => id !== conversationId))
      setActiveQuickChat((prev) => ({
        id: conversationId,
        focusRequest: (prev?.focusRequest ?? 0) + 1,
      }))
      markConversationAsRead(conversationId)
    },
    [markConversationAsRead],
  )

  const handleIncomingMessage = useEffectEvent(
    (message: ChatMessage, conversation?: ChatConversation) => {
      if (message.senderAccountId !== account.account.id) {
        if (message.conversationId in dismissedUnreadBubbles) {
          setDismissedUnreadBubbles((current) => {
            const next = { ...current }
            delete next[message.conversationId]
            return next
          })
        }
        const isActivelyOpen =
          openQuickConversationIds.includes(message.conversationId) &&
          !minimizedQuickConversationIds.includes(message.conversationId)

        if (isActivelyOpen && document.visibilityState === 'visible') {
          markQuickConversationRead(message.conversationId)
        } else {
          const messageText = message.body?.trim() ?? ''
          setIncomingConversations((current) => {
            const previous =
              current[message.conversationId] ??
              recentConversations.find((item) => item.id === message.conversationId)
            const nextConversation: ChatConversation = {
              id: message.conversationId,
              type: conversation?.type ?? previous?.type ?? 'DIRECT',
              title: conversation?.title ?? previous?.title ?? null,
              shopId: conversation?.shopId ?? previous?.shopId ?? null,
              relatedResource: conversation?.relatedResource ?? previous?.relatedResource ?? null,
              participantAccountIds: conversation?.participantAccountIds ??
                previous?.participantAccountIds ?? [account.account.id, message.senderAccountId],
              lastMessageAt: message.createdAt,
              lastMessagePreview: messageText || t('chat.newMessage'),
              lastMessageSenderAccountId: message.senderAccountId,
              unreadCount: Math.max(
                (previous?.unreadCount || 0) + 1,
                conversation?.unreadCount || 1,
              ),
              hasUnreadFromOthers: true,
              createdAt: conversation?.createdAt ?? previous?.createdAt ?? message.createdAt,
              updatedAt: message.createdAt,
            }
            return { ...current, [message.conversationId]: nextConversation }
          })

          const sender = participantById.get(message.senderAccountId)
          const senderName = sender ? participantLabel(sender) : undefined
          const title = senderName
            ? t('notificationAlerts.newMessageFrom', { sender: senderName })
            : t('notificationAlerts.newMessage')

          // Facebook-style: show floating chat head bubble in-app (no AntD toast);
          // keep desktop notification + tab title flash when tab is inactive.
          alertImportantNotification({
            id: `chat-${message.id}`,
            title,
            message: messageText || t('chat.newMessage'),
            flashText: t('notificationAlerts.titleFlashMessage'),
            onAction: () => openQuickChat(message.conversationId),
          })
        }
      }
      void receiveChatMessage(queryClient, message)
    },
  )

  const joinOpenChats = useEffectEvent((socket: ChatSocket) => {
    for (const conversationId of openQuickConversationIds) {
      socket.emit('conversation.join', { conversationId })
    }
  })
  useEffect(() => {
    const socket = createChatSocket()
    chatSocketRef.current = socket
    if (!socket) return
    let hasConnected = false
    socket.on('connect', () => {
      setSocketReady(true)
      if (hasConnected) refreshChatAfterReconnect(queryClient)
      hasConnected = true
      joinOpenChats(socket)
    })
    socket.on('message.read', (state) => {
      if (state.accountId === account.account.id) {
        setIncomingConversations((current) => {
          if (!(state.conversationId in current)) return current
          const next = { ...current }
          delete next[state.conversationId]
          return next
        })
        refreshChatUnreadWithoutSocket(queryClient)
        void queryClient.invalidateQueries({ queryKey: [...chatKeys.all, 'conversations'] })
      }
    })
    socket.on('disconnect', () => setSocketReady(false))
    socket.on('connect_error', () => setSocketReady(false))
    socket.on('message.created', ({ conversation, message }) =>
      handleIncomingMessage(message, conversation),
    )
    return () => {
      socket.disconnect()
      chatSocketRef.current = null
      setSocketReady(false)
    }
  }, [account.account.id, queryClient])

  useEffect(() => {
    if (chatSocketRef.current) joinOpenChats(chatSocketRef.current)
  }, [openQuickConversationIds])

  const openUnreadQuickChat = async () => {
    const page = await queryClient
      .fetchQuery({ ...chatConversationOptions(), staleTime: 0 })
      .catch(() => null)
    const unread = page?.items.find((conversation) => conversation.hasUnreadFromOthers)
    if (unread) openQuickChat(unread.id)
    else setIsChatPreviewOpen(true)
  }

  const handleToggleMinimize = (conversationId: string) => {
    setMinimizedQuickConversationIds((prev) =>
      prev.includes(conversationId)
        ? prev.filter((id) => id !== conversationId)
        : [...prev, conversationId],
    )
  }

  const handleCloseQuickChat = (conversationId: string) => {
    setOpenQuickConversationIds((prev) => prev.filter((id) => id !== conversationId))
    setMinimizedQuickConversationIds((prev) => prev.filter((id) => id !== conversationId))
    setActiveQuickChat((current) => (current?.id === conversationId ? null : current))
  }

  const handleExpandBubble = (conversationId: string) => {
    setMinimizedQuickConversationIds((prev) => prev.filter((id) => id !== conversationId))
    setOpenQuickConversationIds((prev) =>
      prev.includes(conversationId) ? prev : [...prev, conversationId],
    )
    setActiveQuickChat({ id: conversationId, focusRequest: 1 })
    markConversationAsRead(conversationId)
  }

  // A null entry opens the unread shortcut before any conversation is cached.
  const bubbleIds: (string | null)[] = [...minimizedQuickConversationIds]
  if (hasUnreadFromOthers) {
    for (const conversation of activeUnreadBubbles) {
      if (bubbleIds.length >= MAX_CHAT_HEADS) break
      if (!bubbleIds.includes(conversation.id)) {
        bubbleIds.push(conversation.id)
      }
    }
  }
  if (unreadCount > 0 && !bubbleIds.length && !unreadConversations.length && !isChatOpen) {
    bubbleIds.push(null)
  }

  const baseRight = bubbleIds.length > 0 ? 84 : 20

  const chatPreview = (
    <div ref={chatPreviewRef} className={styles.chatPreview}>
      <div className={styles.chatPreviewHeader}>
        <div className={styles.chatPreviewTitleGroup}>
          <Typography.Title level={4} className={styles.chatPreviewTitle}>
            {t('chat.title')}
          </Typography.Title>
        </div>
        <div className={styles.chatPreviewHeaderActions}>
          <Tooltip title={t('chat.openWorkspace', 'Open chat')}>
            <Button
              aria-label={t('chat.openWorkspace', 'Open chat')}
              icon={<ExpandOutlined />}
              shape="circle"
              type="text"
              className={styles.chatActionCircleBtn}
              onClick={() => {
                setIsChatPreviewOpen(false)
                navigate('/portal/chat')
              }}
            />
          </Tooltip>
        </div>
      </div>
      <div className={styles.chatPreviewSearchWrapper}>
        <Input
          aria-label={t('chat.searchMessenger')}
          className={styles.chatPreviewSearch}
          placeholder={t('chat.searchMessenger')}
          prefix={<SearchOutlined className={styles.chatSearchIcon} />}
          value={previewSearch}
          onChange={(e) => setPreviewSearch(e.target.value)}
          allowClear
        />
      </div>
      <div className={styles.chatPreviewList} aria-busy={chatConversations.isLoading}>
        {chatConversations.isLoading ? (
          <div className={styles.emptyContainer}>{t('common.loadingPage')}</div>
        ) : filteredConversations.length > 0 || matchingOtherParticipants.length > 0 ? (
          <>
            {filteredConversations.slice(0, CHAT_PREVIEW_LIMIT).map((conversation) => {
              const otherParticipantId = conversation.participantAccountIds?.find(
                (id) => id !== account.account.id,
              )
              const otherParticipant = otherParticipantId
                ? participantById.get(otherParticipantId)
                : undefined
              const isOnline =
                conversation.type === 'DIRECT' && otherParticipant?.presence === 'ONLINE'
              const hasUnread = Boolean(conversation.hasUnreadFromOthers)
              const title = conversationTitle(
                conversation,
                participantById,
                account.account.id,
                t('chat.deletedUser'),
              )

              return (
                <button
                  className={`${styles.chatPreviewItem} ${hasUnread ? styles.chatPreviewItemUnread : ''}`}
                  key={conversation.id}
                  type="button"
                  onClick={() => openQuickChat(conversation.id)}
                >
                  <div className={styles.avatarWrapper}>
                    {conversation.type === 'TEAM' ? (
                      <Avatar size={48} className={styles.chatAvatar}>
                        <TeamOutlined className={styles.teamIcon} />
                      </Avatar>
                    ) : (
                      <EmployeeAvatar
                        size={48}
                        className={styles.chatAvatar}
                        name={title}
                        avatarUrl={otherParticipant?.avatarUrl}
                      />
                    )}
                    {isOnline ? (
                      <span
                        className={styles.onlineBadge}
                        aria-label={t('chat.online', 'Online')}
                      />
                    ) : null}
                  </div>
                  <span className={styles.chatPreviewText}>
                    <span className={styles.chatPreviewHeaderRow}>
                      <span className={styles.chatTitleGroup}>
                        <span className={hasUnread ? styles.chatTitleUnread : styles.chatTitle}>
                          {title}
                        </span>
                        {otherParticipant?.employeeCode ? (
                          <span className={styles.employeeCodeTag}>
                            {otherParticipant.employeeCode}
                          </span>
                        ) : null}
                      </span>
                      {conversation.lastMessageAt ? (
                        <span
                          className={`${styles.chatPreviewTime} ${hasUnread ? styles.chatTimeUnread : ''}`}
                        >
                          {formatRelativeTime(conversation.lastMessageAt, timeLabels)}
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.chatPreviewSnippetRow}>
                      <span
                        className={`${styles.chatPreviewSnippet} ${hasUnread ? styles.chatSnippetUnread : ''}`}
                      >
                        {messagePreviewText(
                          conversation,
                          participantById,
                          account.account.id,
                          t('chat.noMessages'),
                          t('chat.you'),
                        )}
                      </span>
                      {hasUnread ? (
                        <span className={styles.chatUnreadDot} aria-hidden="true" />
                      ) : null}
                    </span>
                  </span>
                </button>
              )
            })}
            {matchingOtherParticipants.length > 0 ? (
              <>
                {filteredConversations.length > 0 ? (
                  <div className={styles.chatPreviewSectionTitle}>{t('chat.people')}</div>
                ) : null}
                {matchingOtherParticipants.map((participant) => {
                  const isOnline = participant.presence === 'ONLINE'
                  const pName = participantLabel(participant)
                  return (
                    <button
                      className={styles.chatPreviewItem}
                      key={participant.id}
                      type="button"
                      onClick={() => handleSelectParticipant(participant)}
                    >
                      <div className={styles.avatarWrapper}>
                        <EmployeeAvatar
                          size={48}
                          className={styles.chatAvatar}
                          name={pName}
                          avatarUrl={participant.avatarUrl}
                        />
                        {isOnline ? (
                          <span
                            className={styles.onlineBadge}
                            aria-label={t('chat.online', 'Online')}
                          />
                        ) : null}
                      </div>
                      <span className={styles.chatPreviewText}>
                        <span className={styles.chatPreviewHeaderRow}>
                          <span className={styles.chatTitleGroup}>
                            <span className={styles.chatTitle}>{pName}</span>
                            {participant.employeeCode ? (
                              <span className={styles.employeeCodeTag}>
                                {participant.employeeCode}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <span className={styles.chatPreviewSnippetRow}>
                          <span className={styles.chatPreviewSnippet}>
                            {participant.email ||
                              participant.employeeCode ||
                              t('chat.startConversation')}
                          </span>
                        </span>
                      </span>
                    </button>
                  )
                })}
              </>
            ) : null}
          </>
        ) : (
          <div className={styles.emptyContainer}>
            <Empty
              description={t(previewSearch.trim() ? 'chat.noSearchResults' : 'chat.emptyMessages')}
            />
          </div>
        )}
      </div>
      <div className={styles.chatPreviewFooter}>
        <Link
          className={styles.chatPreviewAllLink}
          to="/portal/chat"
          onClick={() => {
            setIsChatPreviewOpen(false)
            setPreviewSearch('')
          }}
        >
          {t('chat.viewAll')}
        </Link>
      </div>
    </div>
  )

  const chatButton = (
    <Badge count={unreadCount} size="small" offset={[-5, 5]}>
      <Button
        aria-label={chatLabel}
        aria-expanded={isChatPreviewOpen}
        aria-current={isChatWorkspace ? 'page' : undefined}
        data-unread={hasUnreadFromOthers || undefined}
        icon={<MessageOutlined aria-hidden />}
        type="text"
        onClick={() => {
          void requestDesktopNotificationPermission()
          setIsChatPreviewOpen((open) => !open)
        }}
      />
    </Badge>
  )

  return (
    <>
      <div className={styles.chatMenuWrapper}>
        {isChatPreviewOpen ? (
          <Popover
            trigger="click"
            placement="bottomRight"
            open={isChatPreviewOpen}
            overlayClassName={styles.popover}
            zIndex={2147483050}
            content={chatPreview}
            onOpenChange={(open) => {
              setIsChatPreviewOpen(open)
              if (!open) {
                setPreviewSearch('')
              }
            }}
          >
            {chatButton}
          </Popover>
        ) : (
          chatButton
        )}
      </div>

      {/* Minimized Chat Heads (Bong bóng chat) */}
      {overlayRoot
        ? bubbleIds.map((conversationId, index) => {
            const conversation = conversationId
              ? (conversationById.get(conversationId) ?? null)
              : null
            const isUnread =
              conversationId === null ||
              Boolean(
                conversation &&
                ((conversation.unreadCount || 0) > 0 || conversation.hasUnreadFromOthers),
              )

            return createPortal(
              <QuickChatBubble
                conversation={conversation}
                currentAccountId={account.account.id}
                participantById={participantById}
                isUnread={isUnread}
                unreadCount={conversation?.unreadCount}
                index={index}
                loading={conversationId === null && chatConversations.isFetching}
                onExpand={
                  conversationId ? () => handleExpandBubble(conversationId) : openUnreadQuickChat
                }
                onClose={
                  conversationId
                    ? () => {
                        if (conversation) {
                          setDismissedUnreadBubbles((current) => ({
                            ...current,
                            [conversationId]: conversation.lastMessageAt,
                          }))
                        }
                        handleCloseQuickChat(conversationId)
                      }
                    : undefined
                }
                chatLabel={chatLabel}
              />,
              overlayRoot,
              `bubble-${conversationId}`,
            )
          })
        : null}

      {/* Open Quick Chat Windows */}
      {overlayRoot
        ? openQuickConversationIds.map((conversationId) => {
            const conversation = conversationById.get(conversationId) ?? null
            const isMinimized = minimizedQuickConversationIds.includes(conversationId)
            const isUnread = Boolean(
              conversation &&
              !openExpandedIds.includes(conversationId) &&
              ((conversation.unreadCount || 0) > 0 || conversation.hasUnreadFromOthers),
            )
            const winIndex = visibleWindowIds.indexOf(conversationId)
            const rightOffset = baseRight + Math.max(0, winIndex) * 340
            const isActive = activeQuickChat?.id === conversationId
            const zIndex = isActive ? 2147483015 : 2147483001

            return createPortal(
              <QuickChatBox
                conversationId={conversationId}
                conversation={conversation}
                currentAccountId={account.account.id}
                participantById={participantById}
                isMinimized={isMinimized}
                isUnread={isUnread}
                style={{
                  right: `calc(max(${rightOffset}px, calc(env(safe-area-inset-right) + ${rightOffset}px)))`,
                  zIndex,
                }}
                onToggleMinimize={() => handleToggleMinimize(conversationId)}
                onClose={() => handleCloseQuickChat(conversationId)}
                onMarkRead={() => markConversationAsRead(conversationId)}
                focusRequest={isActive ? activeQuickChat.focusRequest : 0}
                onFocus={() => {
                  if (!isActive) setActiveQuickChat({ id: conversationId, focusRequest: 0 })
                }}
                socketReady={socketReady}
              />,
              overlayRoot,
              `box-${conversationId}`,
            )
          })
        : null}
    </>
  )
}
