import type { StatusTagProps } from '@/shared/ui'

export function getStatusTagTone(status?: string | null): StatusTagProps['status'] {
  switch (status) {
    case 'OPEN':
    case 'REQUESTED':
    case 'NEW':
      return 'pending'
    case 'ASSIGNED':
    case 'IN_PROGRESS':
      return 'processing'
    case 'SUBMITTED':
      return 'ready'
    case 'APPROVED':
      return 'operational'
    case 'REJECTED':
      return 'critical'
    case 'CANCELLED':
      return 'cancelled'
    default:
      return 'draft'
  }
}
