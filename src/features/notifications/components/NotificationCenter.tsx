import { useActionAccess } from '@/shared/auth/permissions'
import { useRef, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  BellOutlined,
  CheckOutlined,
  FileTextOutlined,
  NotificationOutlined,
  ShoppingOutlined,
  ToolOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { Avatar, Badge, Button, Popover, Typography } from 'antd'

import type { AppNotification } from '@/features/notifications/api/notificationApi'
import { useNotificationCenter } from '@/features/notifications/useNotificationCenter'
import { notificationTarget } from '@/features/notifications/notificationTarget'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { useCloseOnOutsideScroll } from '@/shared/hooks/useCloseOnOutsideScroll'
import {
  EmptyState,
  FeedbackAlert,
  FormattedDateTime,
  LoadingState,
  useFeedbackToast,
} from '@/shared/ui'

import styles from './NotificationCenter.module.scss'

const notificationIconConfig = (item: AppNotification) => {
  const source = `${item.type} ${item.relatedResource?.type ?? ''}`.toLowerCase()
  if (source.includes('order')) {
    return { icon: <ShoppingOutlined />, className: styles.iconOrder }
  }
  if (source.includes('design') || source.includes('production')) {
    return { icon: <ToolOutlined />, className: styles.iconProduction }
  }
  if (
    source.includes('hr') ||
    source.includes('employee') ||
    source.includes('staff') ||
    source.includes('leave')
  ) {
    return { icon: <UserOutlined />, className: styles.iconHr }
  }
  if (
    source.includes('issue') ||
    source.includes('fail') ||
    source.includes('error') ||
    source.includes('cancel')
  ) {
    return { icon: <WarningOutlined />, className: styles.iconWarning }
  }
  if (source.includes('file') || source.includes('asset') || source.includes('media')) {
    return { icon: <FileTextOutlined />, className: styles.iconMedia }
  }
  return { icon: <NotificationOutlined />, className: styles.iconDefault }
}

function formatNotificationCopy(item: AppNotification, t: TFunction) {
  const message = item.message || ''
  const isAnnouncement =
    item.type === 'ANNOUNCEMENT' && item.relatedResource?.type === 'announcement'
  const announcementTitle = isAnnouncement ? /^Announcement: (.+)$/s.exec(item.title)?.[1] : null
  const category = isAnnouncement
    ? /^A new (news|policy|event|other) announcement is available\.$/.exec(message)?.[1]
    : null

  return {
    title: announcementTitle
      ? t('notifications.announcementTitle', { title: announcementTitle })
      : item.title,
    message: category
      ? t(`hrOperations.overview.announcementCategories.${category.toUpperCase()}`)
      : message.replace(/\b([a-f0-9]{8})[a-f0-9]{16}\b/gi, '#$1'),
  }
}

const getNotificationAvatar = (item: AppNotification) => {
  const source = `${item.type} ${item.relatedResource?.type ?? ''} ${item.title}`.toLowerCase()
  if (
    source.includes('hr') ||
    source.includes('leave') ||
    source.includes('employee') ||
    source.includes('staff')
  ) {
    return {
      text: 'HR',
      style: { backgroundColor: '#fef3c7', color: '#b45309' },
    }
  }
  if (source.includes('design')) {
    return {
      text: 'DS',
      style: { backgroundColor: '#ede9fe', color: '#6d28d9' },
    }
  }
  if (source.includes('production')) {
    return {
      text: 'PR',
      style: { backgroundColor: '#dcfce7', color: '#15803d' },
    }
  }
  if (source.includes('order')) {
    return {
      text: 'OD',
      style: { backgroundColor: '#dbeafe', color: '#1d4ed8' },
    }
  }
  if (source.includes('shipment')) {
    return {
      text: 'SP',
      style: { backgroundColor: '#e0e7ff', color: '#4338ca' },
    }
  }
  if (source.includes('announcement') || source.includes('news')) {
    return {
      text: 'TB',
      style: { backgroundColor: '#fee2e2', color: '#b91c1c' },
    }
  }
  const cleanTitle = item.title.trim().replace(/^[^a-zA-Z0-9]+/, '')
  const parts = cleanTitle.split(/\s+/).filter(Boolean)
  const initials =
    parts.length > 1
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : cleanTitle.slice(0, 2).toUpperCase() || 'NT'
  return {
    text: initials,
    style: { backgroundColor: '#f1f5f9', color: '#334155' },
  }
}

export function NotificationCenter({ unreadCount }: { unreadCount: number }) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const canRead = can('NOTIFICATIONS:READ_SELF', true, { scopeType: 'own' })
  const canMark = can('NOTIFICATIONS:MARK_READ_SELF', true, { scopeType: 'own' })
  const toast = useFeedbackToast()
  const contentRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const { inboxQuery, readMutation, readAllMutation, refresh } = useNotificationCenter(
    open && canRead,
    DEFAULT_PAGE_SIZE,
    filter === 'unread',
  )
  const mutationError = (error: Error) =>
    toast('error', t('notifications.updateFailed'), error.message)
  const markRead = (id: string) => {
    if (!canMark) return
    if (readMutation.isPending && readMutation.variables === id) return
    readMutation.mutate(id, { onSuccess: refresh, onError: mutationError })
  }
  const notifications = inboxQuery.data?.pages.flatMap((page) => page.items) ?? []
  const hasMoreItems = inboxQuery.hasNextPage

  useCloseOnOutsideScroll(open, contentRef, setOpen)

  if (!canRead) return null
  const content = (
    <div ref={contentRef} className={styles.content}>
      <div className={styles.header}>
        <div className={styles.headerTitleGroup}>
          <Typography.Title level={4} className={styles.title}>
            {t('notifications.title')}
          </Typography.Title>
          {unreadCount > 0 ? (
            <span className={styles.headerUnreadBadge}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </div>
        {unreadCount > 0 && can('NOTIFICATIONS:MARK_ALL_READ_SELF', true, { scopeType: 'own' }) ? (
          <Button
            type="link"
            size="small"
            className={styles.markAllReadButton}
            loading={readAllMutation.isPending}
            onClick={() =>
              readAllMutation.mutate(undefined, { onSuccess: refresh, onError: mutationError })
            }
          >
            {t('notifications.markAllRead')}
          </Button>
        ) : null}
      </div>

      <div className={styles.tabs}>
        <button
          type="button"
          className={`${styles.tabPill} ${filter === 'all' ? styles.tabPillActive : ''}`}
          onClick={() => setFilter('all')}
        >
          {t('notifications.all', 'All')}
        </button>
        <button
          type="button"
          className={`${styles.tabPill} ${filter === 'unread' ? styles.tabPillActive : ''}`}
          onClick={() => setFilter('unread')}
        >
          {t('notifications.unread', 'Unread')}
          {unreadCount > 0 ? <span className={styles.tabBadge}>{unreadCount}</span> : null}
        </button>
      </div>

      <div className={styles.list}>
        {inboxQuery.isPending ? (
          <LoadingState variant="card" />
        ) : notifications.length ? (
          <ul className={styles.items}>
            {notifications.map((item) => {
              const unread = !item.readAt
              const target = notificationTarget(item)
              const iconConfig = notificationIconConfig(item)
              const avatarMeta = getNotificationAvatar(item)
              const copy = formatNotificationCopy(item, t)
              const preview = (
                <>
                  <div className={styles.avatarWrapper}>
                    <Avatar
                      size={48}
                      className={styles.notificationAvatar}
                      style={avatarMeta.style}
                    >
                      {avatarMeta.text}
                    </Avatar>
                    <span className={`${styles.subBadge} ${iconConfig.className}`}>
                      {iconConfig.icon}
                    </span>
                  </div>
                  <div className={styles.itemContent}>
                    <div className={styles.itemHeader}>
                      <span className={unread ? styles.itemTitleUnread : styles.itemTitle}>
                        {copy.title}
                      </span>
                      {unread ? (
                        <span
                          className={styles.unreadDot}
                          aria-hidden="true"
                          title={t('notifications.unread')}
                        />
                      ) : null}
                    </div>
                    <div className={styles.message} title={copy.message}>
                      {copy.message}
                    </div>
                    <div className={styles.itemFooter}>
                      <FormattedDateTime value={item.createdAt} className={styles.timestamp} />
                    </div>
                  </div>
                </>
              )
              return (
                <li key={item.id} className={`${styles.item} ${unread ? styles.unreadItem : ''}`}>
                  {target ? (
                    <Link
                      to={target}
                      className={`${styles.itemPreview} ${styles.itemLink}`}
                      aria-label={copy.title}
                      onClick={() => {
                        if (unread) markRead(item.id)
                        setOpen(false)
                      }}
                    >
                      {preview}
                    </Link>
                  ) : (
                    <div className={styles.itemPreview}>{preview}</div>
                  )}
                  {unread && canMark ? (
                    <Button
                      type="text"
                      size="small"
                      shape="circle"
                      className={styles.readButton}
                      aria-label={t('notifications.markRead')}
                      icon={<CheckOutlined />}
                      title={t('notifications.markRead')}
                      loading={readMutation.isPending && readMutation.variables === item.id}
                      onClick={() => markRead(item.id)}
                    />
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : inboxQuery.isSuccess ? (
          <div className={styles.emptyContainer}>
            <EmptyState
              title={
                filter === 'unread' ? t('notifications.markedAllRead') : t('notifications.empty')
              }
            />
          </div>
        ) : null}
      </div>
      {inboxQuery.isError && (
        <FeedbackAlert
          type="error"
          title={inboxQuery.error.message}
          action={
            <Button
              type="link"
              loading={inboxQuery.isFetching}
              onClick={() =>
                void (inboxQuery.isFetchNextPageError
                  ? inboxQuery.fetchNextPage()
                  : inboxQuery.refetch())
              }
            >
              {t('common.retry')}
            </Button>
          }
        />
      )}
      {hasMoreItems && !inboxQuery.isError ? (
        <div className={styles.footer}>
          <Button
            block
            type="link"
            className={styles.loadMoreButton}
            loading={inboxQuery.isFetchingNextPage}
            onClick={() => void inboxQuery.fetchNextPage()}
          >
            {t('notifications.loadMore')}
          </Button>
        </div>
      ) : null}
    </div>
  )

  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      open={open}
      overlayClassName={styles.popover}
      content={content}
      onOpenChange={setOpen}
    >
      <Badge count={unreadCount} size="small" offset={[-5, 5]}>
        <Button
          type="text"
          aria-expanded={open}
          data-unread={unreadCount > 0 || undefined}
          aria-label={t('notifications.open')}
          icon={<BellOutlined aria-hidden />}
        />
      </Badge>
    </Popover>
  )
}
