import type { BatchSearch } from '@/shared/ui'
import type { Shipment } from '@/features/portal/shipments/api/shipmentApi'
import type { VendorSubmission } from '@/features/portal/vendor-submissions/api/vendorSubmissionApi'
import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'

export const FULFILLMENT_PROGRESS = [
  'SUBMISSION_FAILED',
  'TRACKING_PENDING',
  'READY',
  'DELIVERED',
] as const

export type FulfillmentProgress = (typeof FULFILLMENT_PROGRESS)[number]

const FULFILLMENT_DATE_FIELDS = ['lastTrackingCheckedAt', 'updatedAt'] as const
export type FulfillmentDateField = (typeof FULFILLMENT_DATE_FIELDS)[number]
export type FulfillmentSort = FulfillmentDateField | `-${FulfillmentDateField}`
export const FULFILLMENT_SORTS: readonly FulfillmentSort[] = FULFILLMENT_DATE_FIELDS.flatMap(
  (field) => [field, `-${field}`] as const,
)

export type FulfillmentOrdersParams = {
  page: number
  limit: number
  batchSearch?: BatchSearch
  search?: string
  externalOrderId?: string
  externalOrderIds?: string
  progress?: FulfillmentProgress
  shopId?: string
  provider?: string
  trackingNumber?: string
  timeZone?: string
  dateFrom?: string
  dateTo?: string
  sort?: FulfillmentSort
}

type FulfillmentSubmission = Pick<
  VendorSubmission,
  | 'id'
  | 'status'
  | 'provider'
  | 'vendorName'
  | 'vendorExternalOrderId'
  | 'vendorOrderCode'
  | 'submittedAt'
  | 'failureReason'
  | 'awaitingPaymentAmount'
> & {
  manual?: boolean
  vendorId?: string | null
  sku?: string | null
  orderItemId?: string | null
  failureDetails?: { sku: string | null; field?: string; message: string }[]
}

type FulfillmentShipment = Pick<
  Shipment,
  | 'id'
  | 'shopId'
  | 'orderItemId'
  | 'vendorSubmissionId'
  | 'provider'
  | 'vendorExternalOrderId'
  | 'carrier'
  | 'trackingNumber'
  | 'awaitingVendorTracking'
  | 'trackingChanged'
  | 'status'
  | 'vendorShipDate'
  | 'marketplaceConfirmationStatus'
> & {
  isCurrent?: boolean
  lastCheckedAt?: string | null
  vendorShipMethod?: string | null
  amazonPreview?: {
    trackingNumber: string | null
    carrierCode: string | null
    shipMethod: string | null
    shipDate: string | null
    shipDateEstimated?: boolean
  }
  updatedAt?: string
}

export type FulfillmentOrder = {
  orderId: string
  shopId: string
  externalOrderId: string | null
  shopName: string | null
  itemCount: number
  submissions: FulfillmentSubmission[]
  shipments: FulfillmentShipment[]
  lastSubmittedAt: string | null
  lastShippedAt: string | null
  lastTrackingCheckedAt?: string | null
  updatedAt: string | null
}

export type FulfillmentAccess = {
  submissions: boolean
  shipments: boolean
}

type FulfillmentOrders = {
  batchMatched?: string[]
  items: FulfillmentOrder[]
  pagination: { total: number; page: number; limit: number }
  access?: FulfillmentAccess
}

const ordersPath = '/api/fulfillment/orders'
export const fulfillmentOrdersKey = ['fulfillment', 'orders'] as const

export async function listFulfillmentOrders(
  params: FulfillmentOrdersParams,
  signal?: AbortSignal,
  fresh = false,
) {
  return unwrapResponse<FulfillmentOrders>(
    await apiClient.get(ordersPath, {
      params: { ...params, view: 'table', ...(fresh && { fresh: true }) },
      signal,
    }),
  )
}

export type TrackingRecheckJob = {
  id: string
  provider: string
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'MISSING'
  total: number
  processed: number
  applied: number
  skipped: number
  failed: number
}

const jobsPath = '/api/fulfillment/tracking-recheck-jobs'
export const trackingRecheckJobKey = (id: string) => ['fulfillment', 'tracking-recheck', id]

export async function startTrackingRecheckJob(params: FulfillmentOrdersParams) {
  const {
    provider,
    shopId,
    externalOrderId,
    externalOrderIds,
    trackingNumber,
    timeZone,
    dateFrom,
    dateTo,
  } = params
  return unwrapResponse<TrackingRecheckJob>(
    await apiClient.post(jobsPath, {
      provider,
      shopId,
      externalOrderId,
      externalOrderIds,
      ...(params.search && { search: params.search }),
      ...(params.batchSearch && { batchSearch: params.batchSearch }),
      trackingNumber,
      timeZone,
      dateFrom,
      dateTo,
    }),
  )
}

export async function getTrackingRecheckJob(id: string, signal?: AbortSignal) {
  return unwrapResponse<TrackingRecheckJob>(await apiClient.get(`${jobsPath}/${id}`, { signal }))
}
