import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'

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
  items: VendorSubmission[]
  pagination: { total: number; page: number; limit: number }
}
export type VendorSubmissionParams = {
  page: number
  limit: number
  status?: VendorSubmissionStatus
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
  return (await apiClient.get(`${basePath}/export.csv`, {
    params: { ...params, page: 1, limit: 5000 },
    responseType: 'blob',
  })) as unknown as Blob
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

export type VendorProductionLine = {
  id: string
  name: string
  isActive: boolean
  supportedShippingMethods: string[]
  supportedFacilities: string[]
  supportsLabelUrl: boolean
}

export async function getVendorProductionLines(vendorId: string, providerKey: string) {
  return unwrap<{ items: VendorProductionLine[] }>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/${providerKey}/production-lines`),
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

export async function submitVendorSubmission(id: string, productionLineId?: string) {
  return unwrap<VendorSubmission>(
    await apiClient.post(`${basePath}/${id}/submit-to-vendor`, {
      dryRun: false,
      ...(productionLineId ? { productionLineId } : {}),
    }),
  )
}

export async function retryVendorSubmission(id: string, reason: string) {
  return unwrap<VendorSubmission>(await apiClient.post(`${basePath}/${id}/retry`, { reason }))
}

export async function reconcileVendorSubmission(
  id: string,
  input:
    | { outcome: 'REMOTE_FOUND'; vendorExternalOrderId: string; reason?: string }
    | { outcome: 'REMOTE_NOT_FOUND'; reason?: string },
) {
  return unwrap<VendorSubmission>(await apiClient.post(`${basePath}/${id}/reconcile`, input))
}
