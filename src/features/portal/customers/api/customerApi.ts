import type { BatchSearch } from '@/shared/ui'
import { downloadExportBlob } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { compactParams, unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

const unwrap = unwrapResponse
const compact = compactParams

export type CustomerLifecycle = 'NEW' | 'RETURNING' | 'VIP' | 'AT_RISK' | 'ISSUE_PRONE'
export type CustomerCareStatus = 'NONE' | 'NEEDS_FOLLOW_UP' | 'IN_PROGRESS' | 'RESOLVED'

export type CustomerListParams = {
  page: number
  limit: number
  batchSearch?: BatchSearch
  search?: string
  lifecycle?: CustomerLifecycle
  careStatus?: CustomerCareStatus
  sort?: string
}

export type Customer = {
  id: string
  name: string | null
  emailMasked: string | null
  phoneMasked: string | null
  lifecycle: CustomerLifecycle
  careStatus: CustomerCareStatus
  orderCount: number
  totalRevenueAmount?: number
  averageOrderValue: number
  currency: string
  firstOrderAt: string | null
  lastOrderAt: string | null
  countries: string[]
  shops: Array<{ shopId: string | null; name: string | null }>
  riskFlags: Array<{ code: string; count: number; lastSeenAt: string | null }>
  latestEvents?: CustomerEvent[]
  latestNotes?: CustomerNote[]
}

export type CustomerEvent = {
  id: string
  eventType: string
  message: string | null
  occurredAt: string | null
  metadata?: Record<string, unknown>
}

export type CustomerNote = {
  id: string
  body: string
  type: string
  createdBy: string | null
  createdAt: string | null
}

export type CustomerSummary = {
  total: number
  newCount: number
  returningCount: number
  vipCount: number
  atRiskCount: number
  issueProneCount: number
  needsFollowUpCount: number
  totalRevenueAmount?: number
  averageOrderValue: number
}

export type CustomerListResponse = {
  batchMatched?: string[]
  items: Customer[]
  page: number
  limit: number
  total: number
}

export async function listCustomers(params: CustomerListParams, signal?: AbortSignal) {
  return unwrap<CustomerListResponse>(
    await apiClient.get('/api/customers', { params: compact(params), signal }),
  )
}

export async function exportCustomersCsv(params: CustomerListParams) {
  return downloadExportBlob({
    path: '/api/customers/export.csv',
    params: { ...params, page: 1, limit: 5000 },
    title: i18n.t('activity.exportCustomers'),
    autoDownload: false,
  })
}

export async function getCustomerSummary(
  params: Partial<CustomerListParams> = {},
  signal?: AbortSignal,
) {
  return unwrap<CustomerSummary>(
    await apiClient.get('/api/customers/summary', { params: compact(params), signal }),
  )
}

export async function getCustomer(customerId: string, signal?: AbortSignal) {
  return unwrap<Customer>(await apiClient.get(`/api/customers/${customerId}`, { signal }))
}

export async function getCustomerTimeline(customerId: string, signal?: AbortSignal) {
  return unwrap<{ events: CustomerEvent[]; notes: CustomerNote[] }>(
    await apiClient.get(`/api/customers/${customerId}/timeline`, { params: { limit: 40 }, signal }),
  )
}

export async function updateCustomerCareStatus(
  customerId: string,
  careStatus: CustomerCareStatus,
  note?: string,
) {
  return unwrap<Customer>(
    await apiClient.patch(`/api/customers/${customerId}/care-status`, { careStatus, note }),
  )
}

export async function addCustomerNote(customerId: string, body: string) {
  const data = unwrap<{ note: CustomerNote }>(
    await apiClient.post(`/api/customers/${customerId}/notes`, { body }),
  )
  return data.note
}
