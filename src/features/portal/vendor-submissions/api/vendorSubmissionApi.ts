import type { BatchSearch } from '@/shared/ui'
import { downloadExportBlob } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

export type VendorSubmissionStatus =
  | 'READY'
  | 'SUBMITTING'
  | 'SUBMITTED'
  | 'FAILED'
  | 'NEEDS_REVIEW'
  | 'CANCELLED'
export type VendorSubmission = {
  id: string
  productionTaskId: string
  shopId: string
  status: VendorSubmissionStatus
  provider: string | null
  externalOrderId: string | null
  vendorExternalOrderId: string | null
  vendorOrderCode?: string | null
  vendorOrderReference?: string | null
  listingTitle: string | null
  sku: string | null
  vendorName: string | null
  vendorId: string | null
  vendorProductName: string | null
  costCenterCode: string | null
  submitClaimedAt: string | null
  submitAttemptCount: number
  submittedAt: string | null
  awaitingPaymentAmount?: number
  submittedResponse?: { placed?: boolean; status?: string } | null
  failedAt: string | null
  failureReason: string | null
  vendorCost?: {
    vendorBaseCostAmount: number | null
    baseCostAmount: number | null
    shippingAmount: number | null
    taxAmount: number | null
    additionalFeesAmount: number | null
    totalAmount: number | null
    currency: string | null
    source: string | null
    capturedAt: string | null
  } | null
  statusHistory?: Array<{
    status: VendorSubmissionStatus
    reason: string | null
    at: string | null
  }>
}
export type VendorSubmissionList = {
  batchMatched?: string[]
  items: VendorSubmission[]
  pagination: { total: number; page: number; limit: number }
}
export type VendorSubmissionParams = {
  page: number
  limit: number
  status?: VendorSubmissionStatus
  batchSearch?: BatchSearch
  search?: string
  externalOrderId?: string
  dateFrom?: string
  dateTo?: string
}
export type VendorSubmissionSummary = {
  total: number
  ready: number
  submitted: number
  failed: number
  cancelled: number
  byStatus: Record<string, number>
}

const basePath = '/api/vendor-submissions'
const unwrap = unwrapResponse

export async function listVendorSubmissions(params: VendorSubmissionParams, signal?: AbortSignal) {
  return unwrap<VendorSubmissionList>(await apiClient.get(basePath, { params, signal }))
}

export async function exportVendorSubmissionsCsv(params: VendorSubmissionParams) {
  return downloadExportBlob({
    path: `${basePath}/export.csv`,
    params: { ...params, page: 1, limit: 5000 },
    title: i18n.t('activity.exportVendorSubmissions'),
    autoDownload: false,
  })
}

export async function getVendorSubmission(id: string, signal?: AbortSignal) {
  return unwrap<VendorSubmission>(
    await apiClient.get(`${basePath}/${id}`, ...(signal ? [{ signal }] : [])),
  )
}

export async function getVendorSubmissionSummary(
  params: Partial<VendorSubmissionParams> = {},
  signal?: AbortSignal,
) {
  return unwrap<VendorSubmissionSummary>(
    await apiClient.get(`${basePath}/summary`, { params, signal }),
  )
}

export async function getVendorSubmissionPayloadPreview(id: string, signal?: AbortSignal) {
  return unwrap<unknown>(
    await apiClient.get(`${basePath}/${id}/payload-preview`, ...(signal ? [{ signal }] : [])),
  )
}

export async function markVendorSubmissionFailed(id: string, failureReason: string) {
  return unwrap<VendorSubmission>(
    await apiClient.post(`${basePath}/${id}/mark-failed`, { failureReason }),
  )
}

export async function cancelVendorSubmission(id: string, cancelReason = '') {
  return unwrap<VendorSubmission>(
    await apiClient.post(`${basePath}/${id}/cancel`, { cancelReason }),
  )
}

export async function submitVendorSubmission(id: string) {
  return unwrap<VendorSubmission>(
    await apiClient.post(`${basePath}/${id}/submit-to-vendor`, {
      dryRun: false,
    }),
  )
}

export async function placeTwinklprintOrder({
  id,
  vendorExternalOrderId,
  expectedTotalAmount,
}: {
  id: string
  vendorExternalOrderId: string
  expectedTotalAmount: number
}) {
  return unwrap<VendorSubmission>(
    await apiClient.post(`${basePath}/${id}/place`, { vendorExternalOrderId, expectedTotalAmount }),
  )
}

export async function retryVendorSubmission(id: string, reason: string, resend = false) {
  return unwrap<VendorSubmission>(
    await apiClient.post(`${basePath}/${id}/retry`, { reason, ...(resend && { resend }) }),
  )
}

export async function reconcileVendorSubmission(
  id: string,
  input:
    | { outcome: 'REMOTE_FOUND'; vendorExternalOrderId: string; reason?: string }
    | { outcome: 'REMOTE_NOT_FOUND'; reason?: string },
) {
  return unwrap<VendorSubmission>(await apiClient.post(`${basePath}/${id}/reconcile`, input))
}
