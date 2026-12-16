import { ApiResponse } from '@/server/type'
import { downloadExportBlob } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import i18n from '@/shared/i18n/i18n'

export type AuditEvent = {
  id: string
  actorType: string
  actorAccountId: string | null
  actorSnapshot: Record<string, unknown>
  actorLabel: string | null
  actorEmail: string | null
  actorEmployeeCode: string | null
  action: string
  entityType: string
  entityId: string
  entityLabel: string | null
  scopeType: string | null
  scopeId: string | null
  scopeLabel: string | null
  outcome: 'SUCCEEDED' | 'FAILED'
  source: 'HTTP' | 'WORKER' | 'SYSTEM' | 'IMPORT'
  requestId: string | null
  ipAddress: string | null
  userAgent: string | null
  changes: Record<string, unknown> | null
  metadata: Record<string, unknown>
  createdAt: string
}

export type AuditFilters = {
  importantOnly?: boolean
  action?: string
  entityType?: string
  entityId?: string
  outcome?: AuditEvent['outcome']
  source?: AuditEvent['source']
  dateFrom?: string
  dateTo?: string
}

export type AuditPage = { items: AuditEvent[]; nextCursor: string | null }

export async function listAuditEvents(
  filters: AuditFilters,
  cursor?: string,
  limit = DEFAULT_PAGE_SIZE,
): Promise<AuditPage> {
  const response = (await apiClient.get('/api/audit/events', {
    params: { ...filters, cursor, limit },
  })) as ApiResponse<AuditPage>
  return response.data
}

export async function exportAuditEventsCsv(filters: AuditFilters): Promise<Blob> {
  return downloadExportBlob({
    path: '/api/audit/events/export.csv',
    params: { ...filters, limit: 5000 },
    title: i18n.t('activity.exportAuditLog'),
    autoDownload: false,
  })
}

export async function getAuditEvent(eventId: string): Promise<AuditEvent> {
  const response = (await apiClient.get(`/api/audit/events/${eventId}`)) as ApiResponse<AuditEvent>
  return response.data
}
