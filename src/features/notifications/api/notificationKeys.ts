export const notificationKeys = {
  all: ['notifications'] as const,
  unread: ['notifications', 'unread-count'] as const,
  inbox: ['notifications', 'inbox'] as const,
}
