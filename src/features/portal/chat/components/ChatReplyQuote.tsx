import { useTranslation } from 'react-i18next'
import { CloseOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import type { ChatMessage, ChatParticipant } from '../api/chatApi'
import { participantLabel } from './chatViewUtils'
import styles from './ChatMessageActions.module.scss'

type Quote = Pick<ChatMessage, 'senderAccountId' | 'body'> & {
  attachmentCount?: number
  assetIds?: string[]
}

export function ChatReplyQuote({
  quote,
  participants,
  onCancel,
  onJump,
  disabled,
  isOwn,
}: {
  quote?: Quote | null
  participants: Map<string, ChatParticipant>
  onCancel?: () => void
  onJump?: () => void
  disabled?: boolean
  isOwn?: boolean
}) {
  const { t } = useTranslation()
  const quoteVariantClass = onCancel
    ? styles.quoteDraft
    : isOwn
      ? styles.quoteOwn
      : styles.quoteOther

  const content = (
    <>
      <strong className={styles.quoteSender}>
        {quote
          ? participantLabel(participants.get(quote.senderAccountId)) ||
            t('chatReply.unknownSender')
          : t('chatReply.unavailable')}
      </strong>
      {quote ? (
        <span className={styles.quoteText}>
          {quote.body ||
            t('chatReply.attachments', {
              count: quote.attachmentCount ?? quote.assetIds?.length ?? 0,
            })}
        </span>
      ) : null}
    </>
  )

  return (
    <div className={`${styles.quote} ${quoteVariantClass}`} aria-label={t('chatReply.quote')}>
      {quote && onJump ? (
        <button
          type="button"
          className={styles.quoteJump}
          aria-label={t('chatReply.jump')}
          onClick={onJump}
        >
          {content}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{content}</div>
      )}
      {onCancel ? (
        <Button
          size="small"
          type="text"
          icon={<CloseOutlined />}
          aria-label={t('chatReply.cancel')}
          onClick={onCancel}
          disabled={disabled}
        />
      ) : null}
    </div>
  )
}
