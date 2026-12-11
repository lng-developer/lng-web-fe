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

const FULFILLMENT_DATE_FIELDS = ['lastSubmittedAt', 'lastShippedAt', 'updatedAt'] as const
export type FulfillmentDateField = (typeof FULFILLMENT_DATE_FIELDS)[number]
export type FulfillmentSort = FulfillmentDateField | `-${FulfillmentDateField}`
export const FULFILLMENT_SORTS: readonly FulfillmentSort[] = FULFILLMENT_DATE_FIELDS.flatMap(
  (field) => [field, `-${field}`] as const,
)

export type FulfillmentOrdersParams = {
  page: number
  limit: number
  externalOrderId?: string
  progress?: FulfillmentProgress
  shopId?: string
  provider?: string
  trackingNumber?: string
  dateFrom?: string
  dateTo?: string
  sort?: FulfillmentSort
}

type FulfillmentSubmission = VendorSubmission & {
  failureDetails?: { sku: string | null; field?: string; message: string }[]
}

export type FulfillmentOrder = {
  orderId: string
  shopId: string
  externalOrderId: string | null
  shopName: string | null
  itemCount: number
  submissions: FulfillmentSubmission[]
  shipments: (Shipment & { isCurrent?: boolean })[]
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
  items: FulfillmentOrder[]
  pagination: { total: number; page: number; limit: number }
  access?: FulfillmentAccess
}

const ordersPath = '/api/fulfillment/orders'
export const fulfillmentOrdersKey = ['fulfillment', 'orders'] as const

export async function listFulfillmentOrders(params: FulfillmentOrdersParams, signal?: AbortSignal) {
  return unwrapResponse<FulfillmentOrders>(await apiClient.get(ordersPath, { params, signal }))
}
