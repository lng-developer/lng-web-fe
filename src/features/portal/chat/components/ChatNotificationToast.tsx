import { MessageOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'

import { AuthenticatedMediaImage } from '@/shared/media'
import { EmployeeAvatar } from '@/shared/ui'
import type { ChatMessage } from '../api/chatApi'
import styles from './ChatShell.module.scss'

type ChatNotificationToastProps = {
  senderName?: string
  senderAvatarUrl?: string | null
  message: string
  image?: NonNullable<ChatMessage['assets']>[number]
  onOpen: () => void
}

export const ChatNotificationToast = ({
  senderName,
  senderAvatarUrl,
  message,
  image,
  onOpen,
}: ChatNotificationToastProps) => {
  const { t } = useTranslation()
  const title = senderName
    ? t('notificationAlerts.newMessageFrom', { sender: senderName })
    : t('notificationAlerts.newMessage')

  return (
    <button type="button" className={styles.chatNotificationToast} onClick={onOpen}>
      <span className={styles.chatNotificationAvatar} aria-hidden>
        {senderName ? (
          <EmployeeAvatar name={senderName} avatarUrl={senderAvatarUrl} size={36} />
        ) : (
          <MessageOutlined />
        )}
      </span>
      <span className={styles.chatNotificationContent}>
        <strong>{title}</strong>
        {message || !image?.downloadUrl ? <span>{message || t('chat.newMessage')}</span> : null}
        {image?.downloadUrl ? (
          <AuthenticatedMediaImage
            alt={image.originalFilename || t('media.resourceTypes.image')}
            downloadUrl={image.downloadUrl}
            className={styles.chatNotificationImage}
            lazy={false}
          />
        ) : null}
      </span>
    </button>
  )
}
