import { MemoryRouter, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { notificationKeys } from '@/features/notifications/api/notificationKeys'
import { NotificationCenter } from '@/features/notifications/components/NotificationCenter'
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notifications/api/notificationApi'
import { useResourceSelection } from '@/shared/ui'
import { ApiError } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/notifications/api/notificationApi', () => ({
  getUnreadCount: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn().mockResolvedValue({}),
  markAllNotificationsRead: vi.fn().mockResolvedValue({}),
}))
const item = {
  id: 'notification-1',
  type: 'SHIPMENT_EXCEPTION',
  title: 'Shipment needs attention',
  message: 'Review shipment',
  relatedResource: { type: 'shipment', id: 'shipment-1' },
  readAt: null,
  createdAt: '2026-10-14T00:00:00Z',
  updatedAt: '2026-10-14T00:00:00Z',
}
function NotificationCenterWithUnread() {
  const unreadCount = useQuery({ queryKey: notificationKeys.unread, queryFn: getUnreadCount })
  return <NotificationCenter unreadCount={unreadCount.data?.unreadCount ?? 0} />
}
function Location() {
  const loc = useLocation()
  return <output>{loc.pathname + loc.search}</output>
}
beforeEach(async () => {
  vi.clearAllMocks()
  queryClient.clear()
  vi.mocked(getUnreadCount).mockResolvedValue({ unreadCount: 1 })
  await i18n.changeLanguage('en')
  vi.mocked(listNotifications).mockResolvedValue({
    items: [item],
    pagination: { page: 1, limit: 10, total: 1 },
  })
})
afterEach(cleanup)
it('shows retry instead of an empty inbox when loading fails', async () => {
  vi.mocked(listNotifications).mockRejectedValueOnce(
    new ApiError('Inbox unavailable', { status: 403 }),
  )
  render(
    <MemoryRouter>
      <AppProviders>
        <NotificationCenter unreadCount={1} />
      </AppProviders>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Open notifications' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Inbox unavailable')
  expect(screen.queryByText(i18n.t('notifications.empty'))).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('common.retry') }))
  expect(await screen.findByRole('link', { name: item.title })).toBeVisible()
})

it('opens the exact resource, marks the notification as read and updates the bell', async () => {
  const readItem = { ...item, readAt: '2026-12-08T02:30:00Z' }
  const page = { page: 1, limit: 10, total: 1 }
  vi.mocked(markNotificationRead).mockImplementationOnce(async () => {
    vi.mocked(getUnreadCount).mockResolvedValue({ unreadCount: 0 })
    vi.mocked(listNotifications).mockResolvedValue({ items: [readItem], pagination: page })
    return readItem
  })
  render(
    <MemoryRouter>
      <AppProviders>
        <NotificationCenterWithUnread />
        <Location />
      </AppProviders>
    </MemoryRouter>,
  )
  const bell = screen.getByRole('button', { name: 'Open notifications' })
  const visibleBadge = () => bell.parentElement?.querySelector('sup[data-show="true"]')
  await waitFor(() => expect(visibleBadge()).toHaveTextContent('1'))
  expect(bell).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(bell)
  const notification = await screen.findByRole('link', { name: item.title })
  expect(bell).toHaveAttribute('aria-expanded', 'true')
  expect(listNotifications).toHaveBeenCalledWith(false, 10, 1, expect.any(AbortSignal))
  fireEvent.click(within(notification).getByText(item.message))

  expect(screen.getByText('/portal/shipments?resourceId=shipment-1')).toBeInTheDocument()
  await waitFor(() =>
    expect(markNotificationRead).toHaveBeenCalledWith(item.id, expect.any(Object)),
  )
  await waitFor(() => expect(visibleBadge()).toBeNull())
  expect(bell).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByText('Action succeeded')).not.toBeInTheDocument()

  fireEvent.click(bell)
  const readNotification = await screen.findByRole('link', { name: item.title })
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Mark as read' })).toBeNull())
  fireEvent.click(readNotification)
  expect(markNotificationRead).toHaveBeenCalledOnce()
})
it('localizes announcement copy and displays a single relative time in the open inbox', async () => {
  vi.setSystemTime(new Date('2026-12-08T02:30:00+07:00'))
  await i18n.changeLanguage('vi')
  vi.mocked(listNotifications).mockResolvedValue({
    items: [
      {
        ...item,
        type: 'ANNOUNCEMENT',
        title: 'Announcement: Tắt đèn, đóng cửa',
        message: 'A new news announcement is available.',
        relatedResource: { type: 'announcement', id: 'announcement-1' },
        createdAt: '2026-11-10T03:00:00Z',
      },
    ],
    pagination: { page: 1, limit: 10, total: 1 },
  })

  render(
    <MemoryRouter>
      <AppProviders>
        <NotificationCenterWithUnread />
      </AppProviders>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Mở thông báo' }))
  const row = (await screen.findByRole('link', { name: 'Thông báo: Tắt đèn, đóng cửa' })).closest(
    'li',
  )!

  expect.soft(row).not.toHaveTextContent('{{count}}')
  expect.soft(row).toHaveTextContent('Thông báo: Tắt đèn, đóng cửa')
  expect.soft(within(row).getByText('10/11/2026')).toBeInTheDocument()
  expect.soft(within(row).getAllByText(/trước/)).toHaveLength(1)
  expect(within(row).getByText('Tin tức')).toBeInTheDocument()

  await act(async () => i18n.changeLanguage('en'))
  expect(row).toHaveTextContent('Announcement: Tắt đèn, đóng cửa')
  expect(within(row).getByText('News')).toBeInTheDocument()
})

it('keeps mark-read available independently of navigation', async () => {
  render(
    <MemoryRouter>
      <AppProviders>
        <NotificationCenterWithUnread />
        <Location />
      </AppProviders>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Open notifications' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }))
  await waitFor(() =>
    expect(markNotificationRead).toHaveBeenCalledWith('notification-1', expect.any(Object)),
  )
  expect(screen.getByText('/')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: item.title })).toBeVisible()
})
it('marks all notifications as read without showing either success toast', async () => {
  render(
    <MemoryRouter>
      <AppProviders>
        <NotificationCenterWithUnread />
      </AppProviders>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Open notifications' }))
  const markAllRead = await screen.findByRole('button', { name: 'Mark all as read' })
  vi.mocked(getUnreadCount).mockResolvedValueOnce({ unreadCount: 0 })

  fireEvent.click(markAllRead)

  await waitFor(() => expect(markAllRead).not.toBeInTheDocument())
  expect(markAllNotificationsRead).toHaveBeenCalledOnce()
  expect.soft(screen.queryByText('Action succeeded')).not.toBeInTheDocument()
  expect(screen.queryByText('All notifications marked as read')).not.toBeInTheDocument()
})

it('selects URL resources and closes them without dropping unrelated filters', () => {
  function Selection() {
    const [selected, select] = useResourceSelection()
    return (
      <>
        <span>{selected || 'closed'}</span>
        <button onClick={() => select(undefined)}>Close</button>
        <Location />
      </>
    )
  }
  render(
    <MemoryRouter initialEntries={['/portal/shipments?resourceId=shipment-9&status=EXCEPTION']}>
      <Selection />
    </MemoryRouter>,
  )
  expect(screen.getByText('shipment-9')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.getByText('closed')).toBeInTheDocument()
  expect(screen.getByText('/portal/shipments?status=EXCEPTION')).toBeInTheDocument()
})
