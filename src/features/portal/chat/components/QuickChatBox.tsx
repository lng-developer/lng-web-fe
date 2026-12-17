import { useActionAccess } from '@/shared/auth/permissions'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CloseOutlined,
  MinusOutlined,
  PaperClipOutlined,
  SendOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Avatar, Button, Empty, Input, theme, Upload, type InputRef } from 'antd'

import {
  type ChatConversation,
  type ChatParticipant,
  sendChatMessage,
} from '@/features/portal/chat/api/chatApi'
import { chatMessageOptions, useTeamsChatSync } from '@/features/portal/chat/api/chatQueries'
import { EmployeeAvatar } from '@/shared/ui'

import { ChatDraftFiles } from './ChatDraftFiles'
import { useChatDraft } from './useChatDraft'
import { ChatAttachments } from './ChatAttachments'
import attachmentStyles from './ChatAttachments.module.scss'
import { ChatReplyQuote } from './ChatReplyQuote'
import { ChatReplyAction } from './ChatReplyAction'
import messageStyles from './ChatMessageActions.module.scss'
import { useChatReplyNavigation } from './useChatReplyNavigation'
import { conversationTitle, isImageOnlyMessage, participantLabel } from './chatViewUtils'

import styles from './ChatShell.module.scss'

type QuickChatBoxProps = {
  conversationId: string
  conversation?: ChatConversation | null
  currentAccountId: string
  participantById: Map<string, ChatParticipant>
  isMinimized: boolean
  isUnread: boolean
  style?: React.CSSProperties
  onToggleMinimize: () => void
  onClose: () => void
  onMarkRead: () => void
  onFocus?: () => void
  focusRequest?: number
  socketReady: boolean
}

export function QuickChatBox({
  conversationId,
  conversation,
  currentAccountId,
  participantById,
  isMinimized,
  isUnread,
  style,
  onToggleMinimize,
  onClose,
  onMarkRead,
  onFocus,
  focusRequest = 1,
  socketReady,
}: QuickChatBoxProps) {
  const { t } = useTranslation()
  const { token } = theme.useToken()
  const inputRef = useRef<InputRef>(null)
  const can = useActionAccess()
  const scope = conversation?.shopId
    ? { scopeType: 'shop', scopeId: conversation.shopId }
    : { scopeType: 'own' }
  const maySend = can('CHAT:SEND_MESSAGE', true, scope)
  const draft = useChatDraft(
    maySend ? conversationId : null,
    () => inputRef.current?.focus({ preventScroll: true }),
    sendChatMessage,
  )
  const { replyTo, setReplyTo, send, canSend } = draft
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const lastReadMessageAt = useRef(conversation?.lastMessageAt)

  useEffect(() => {
    if (!isMinimized && focusRequest) inputRef.current?.focus({ preventScroll: true })
  }, [isMinimized, focusRequest])

  const quickMessages = useQuery({
    ...chatMessageOptions(conversationId),
    enabled: Boolean(conversationId) && can('CHAT:READ_MESSAGES', true, scope),
    refetchInterval: conversationId && !socketReady ? 30_000 : false,
  })

  const otherId = conversation?.participantAccountIds.find((id) => id !== currentAccountId)
  const otherParticipant = otherId ? participantById.get(otherId) : undefined
  const isOnline = otherParticipant?.presence === 'ONLINE'
  const isGroup = conversation?.type !== 'DIRECT'

  useTeamsChatSync(
    conversationId,
    !isMinimized &&
      conversation?.type === 'DIRECT' &&
      Boolean(otherId && participantById.get(otherId)?.email.toLowerCase().endsWith('@lngwork.co')),
  )

  const { feedRef, messageItems, jumpToMessage } = useChatReplyNavigation(
    conversationId,
    quickMessages.data,
  )

  useEffect(() => {
    // The shell marks open/restore as read. A stale list response can repeat the same unread flag.
    const latest = conversation?.lastMessageAt
    if (isMinimized || !latest || lastReadMessageAt.current === latest) return
    lastReadMessageAt.current = latest
    if (isUnread || (conversation?.unreadCount ?? 0) > 0) onMarkRead()
  }, [conversation?.lastMessageAt, conversation?.unreadCount, isMinimized, isUnread, onMarkRead])

  const latestMessageId = quickMessages.data?.items.at(-1)?.id
  useEffect(() => {
    if (isMinimized || quickMessages.isLoading) return
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView?.({ block: 'end' })
    })
  }, [isMinimized, latestMessageId, quickMessages.isLoading])

  const title = conversation
    ? conversationTitle(conversation, participantById, currentAccountId)
    : t('shell.navigation.chat')

  // This portal is outside the Ant Design app's CSS variable scope.
  const windowStyle = {
    '--ant-color-primary': token.colorPrimary,
    '--ant-color-primary-text': token.colorPrimaryText,
    '--ant-color-border': token.colorBorder,
    '--ant-border-radius-lg': token.borderRadiusLG + 'px',
    '--ant-color-fill-quaternary': token.colorFillQuaternary,
    ...style,
    display: isMinimized ? 'none' : 'flex',
  }

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      className={`${styles.quickChatWindow} ${isUnread ? styles.quickChatWindowUnread : ''}`}
      style={windowStyle}
      aria-label={title}
      onMouseDown={onFocus}
      onDragOver={draft.onDragOver}
      onDrop={draft.onDrop}
    >
      <div className={styles.quickChatHeader}>
        <div className={styles.quickChatHeaderInfo}>
          <div className={styles.quickChatHeaderAvatarWrapper}>
            {!isGroup ? (
              <EmployeeAvatar
                size={34}
                name={title}
                avatarUrl={otherParticipant?.avatarUrl}
                className={styles.headerAvatar}
              />
            ) : (
              <Avatar size={34} icon={<TeamOutlined />} className={styles.headerAvatarGroup} />
            )}
            {!isGroup ? (
              isOnline ? (
                <span className={styles.onlineDot} title={t('chat.activeNow')} />
              ) : isUnread ? (
                <span className={styles.unreadDot} />
              ) : null
            ) : isUnread ? (
              <span className={styles.unreadDot} />
            ) : null}
          </div>
          <div className={styles.quickChatHeaderInfoText}>
            <strong className={styles.quickChatTitle} title={title}>
              {title}
            </strong>
            <span
              className={
                !isGroup && isOnline ? styles.quickChatSubtitleActive : styles.quickChatSubtitle
              }
            >
              {!isGroup
                ? isOnline
                  ? t('chat.activeNow')
                  : t('chat.offline')
                : `${conversation?.participantAccountIds?.length ?? 0} ${t('chat.members')}`}
            </span>
          </div>
        </div>
        <div className={styles.quickChatHeaderActions}>
          <Button
            aria-label={t('chat.minimize')}
            className={styles.quickChatHeaderActionBtn}
            icon={<MinusOutlined />}
            size="small"
            shape="circle"
            type="text"
            onClick={(e) => {
              e.stopPropagation()
              onToggleMinimize()
            }}
          />
          <Button
            aria-label={t('common.close')}
            className={styles.quickChatHeaderActionBtn}
            icon={<CloseOutlined />}
            size="small"
            shape="circle"
            type="text"
            onClick={(e) => {
              e.stopPropagation()
              onClose()
            }}
          />
        </div>
      </div>
      <div className={styles.quickChatBody}>
        <div className={styles.quickChatMessages} ref={feedRef}>
          {messageItems.map((message, index) => {
            const isOwn = message.senderAccountId === currentAccountId
            const imageOnly = isImageOnlyMessage(message)
            const prev = index > 0 ? messageItems[index - 1] : null
            const next = index < messageItems.length - 1 ? messageItems[index + 1] : null

            const isSameSenderAsPrev = Boolean(
              prev &&
              prev.senderAccountId === message.senderAccountId &&
              Math.abs(new Date(message.createdAt).getTime() - new Date(prev.createdAt).getTime()) <
                10 * 60 * 1000,
            )
            const isSameSenderAsNext = Boolean(
              next &&
              next.senderAccountId === message.senderAccountId &&
              Math.abs(new Date(next.createdAt).getTime() - new Date(message.createdAt).getTime()) <
                10 * 60 * 1000,
            )

            const isFirstInGroup = !isSameSenderAsPrev
            const isLastInGroup = !isSameSenderAsNext

            let bubbleCornerClass = ''
            if (isOwn) {
              if (isFirstInGroup && isLastInGroup) bubbleCornerClass = styles.bubbleOwnSingle
              else if (isFirstInGroup && !isLastInGroup) bubbleCornerClass = styles.bubbleOwnFirst
              else if (!isFirstInGroup && !isLastInGroup) bubbleCornerClass = styles.bubbleOwnMiddle
              else bubbleCornerClass = styles.bubbleOwnLast
            } else {
              if (isFirstInGroup && isLastInGroup) bubbleCornerClass = styles.bubbleOtherSingle
              else if (isFirstInGroup && !isLastInGroup) bubbleCornerClass = styles.bubbleOtherFirst
              else if (!isFirstInGroup && !isLastInGroup)
                bubbleCornerClass = styles.bubbleOtherMiddle
              else bubbleCornerClass = styles.bubbleOtherLast
            }

            const marginClass = isLastInGroup
              ? styles.messageLastInGroup
              : styles.messageConsecutive
            const showSenderName = !isOwn && conversation?.type !== 'DIRECT' && isFirstInGroup
            const senderParticipant = participantById.get(message.senderAccountId)
            const senderName = showSenderName ? participantLabel(senderParticipant) : null

            return (
              <div
                key={message.id}
                className={`${messageStyles.message} ${isOwn ? styles.quickMessageGroupOwn : styles.quickMessageGroupOther} ${marginClass}`}
                data-chat-message-id={message.id}
                tabIndex={-1}
                onPointerDown={(event) => {
                  if (event.pointerType === 'touch') event.currentTarget.focus()
                }}
              >
                {senderName ? (
                  <span className={styles.quickMessageSender}>{senderName}</span>
                ) : null}
                <div className={styles.messageRow}>
                  {!isOwn ? (
                    isLastInGroup ? (
                      <EmployeeAvatar
                        size={28}
                        name={participantLabel(senderParticipant)}
                        avatarUrl={senderParticipant?.avatarUrl}
                        className={styles.messageAvatar}
                      />
                    ) : (
                      <div className={styles.messageAvatarSpacer} aria-hidden="true" />
                    )
                  ) : null}
                  <div
                    className={
                      imageOnly
                        ? attachmentStyles.imageOnly
                        : `${isOwn ? styles.quickMessageOwn : styles.quickMessageOther} ${bubbleCornerClass}`
                    }
                  >
                    {message.replyToMessageId ? (
                      <ChatReplyQuote
                        quote={message.replyToMessage}
                        participants={participantById}
                        isOwn={isOwn}
                        onJump={() => void jumpToMessage(message.replyToMessageId!)}
                      />
                    ) : null}
                    {!imageOnly ? message.body : null}
                    <ChatAttachments message={message} />
                  </div>
                </div>
                {!message.deletedAt && maySend ? (
                  <ChatReplyAction
                    disabled={draft.pending}
                    onClick={() => {
                      setReplyTo(message)
                      inputRef.current?.focus({ preventScroll: true })
                    }}
                  />
                ) : null}
              </div>
            )
          })}
          <div ref={messagesEndRef} aria-hidden="true" />
          {!quickMessages.isLoading && !messageItems.length ? (
            <Empty description={t('chat.noMessages')} />
          ) : null}
        </div>
        {maySend && (
          <>
            {replyTo ? (
              <ChatReplyQuote
                quote={replyTo}
                participants={participantById}
                onCancel={() => setReplyTo(null)}
                onJump={() => void jumpToMessage(replyTo.id)}
                disabled={draft.pending}
              />
            ) : null}
            <ChatDraftFiles draft={draft} />
            <div className={styles.quickChatComposer}>
              <Upload
                multiple
                fileList={[]}
                showUploadList={false}
                disabled={draft.pending}
                beforeUpload={draft.beforeUpload}
              >
                <Button
                  aria-label={t('chat.attach')}
                  title={t('chat.attach')}
                  icon={<PaperClipOutlined />}
                  type="text"
                  shape="circle"
                  className={styles.quickChatAttachBtn}
                  disabled={draft.pending}
                />
              </Upload>
              <Input
                ref={inputRef}
                aria-label={t('chat.messageInput')}
                placeholder={t('chat.messagePlaceholder')}
                value={draft.text}
                onPaste={draft.onPaste}
                onChange={(event) => draft.setText(event.target.value)}
                onPressEnter={(event) => {
                  if (event.nativeEvent.isComposing || event.repeat) return
                  event.preventDefault()
                  send()
                }}
                className={styles.quickChatInput}
              />
              <Button
                aria-label={t('chat.send')}
                disabled={!canSend}
                loading={draft.pending}
                icon={<SendOutlined />}
                shape="circle"
                type="primary"
                className={`${styles.quickChatSendButton} ${canSend ? styles.quickChatSendButtonActive : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={send}
              />
            </div>
          </>
        )}
      </div>
    </section>
  )
}
