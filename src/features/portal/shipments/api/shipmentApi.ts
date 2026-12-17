import type { BatchSearch } from '@/shared/ui'
import { TRANSFER_TIMEOUT_MS, downloadExportBlob, trackActivity } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { ApiError } from '@/shared/api/apiError'
import { unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

export type ShipmentStatus =
  | 'TRACKING_PENDING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'EXCEPTION'
  | 'RETURNED'
  | 'CANCELLED'

export type MarketplaceConfirmationStatus = 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED'

export type Shipment = {
  id: string
  vendorSubmissionId: string
  orderId: string
  orderItemId: string
  shopId: string
  provider: string | null
  externalOrderId: string | null
  vendorExternalOrderId: string | null
  vendorOrderCode?: string | null
  vendorOrderReference?: string | null
  carrier: string | null
  trackingNumber: string | null
  awaitingVendorTracking?: boolean
  trackingChanged?: boolean
  trackingUrl: string | null
  status: ShipmentStatus
  shippedAt: string | null
  vendorShipDate?: string | null
  deliveredAt: string | null
  note: string | null
  marketplaceConfirmationStatus?: MarketplaceConfirmationStatus
  marketplaceConfirmedAt?: string | null
  createdAt: string
  updatedAt: string
}
export type ShipmentParams = {
  page: number
  limit: number
  shopId?: string
  status?: ShipmentStatus
  marketplaceConfirmationStatus?: MarketplaceConfirmationStatus
  provider?: string
  carrier?: string
  batchSearch?: BatchSearch
  search?: string
  externalOrderId?: string
  vendorExternalOrderId?: string
  trackingNumber?: string
  dateFrom?: string
  dateTo?: string
}
export type ShipmentList = {
  batchMatched?: string[]
  items: Shipment[]
  pagination: { total: number; page: number; limit: number }
}
export type ShipmentSummary = {
  total: number
  trackingPending: number
  shipped: number
  delivered: number
  exception: number
  cancelled: number
}
export type WebhookLog = {
  id: string
  provider: string
  outcome: 'SUCCESS' | 'ERROR' | 'SKIPPED'
  httpStatus: number | null
  message: string
  vendorSubmissionId: string | null
  orderItemId: string | null
  carrier: string | null
  vendorStatus: string | null
  payloadHash: string | null
  createdAt: string
}
export type ShipmentTrackingInput = {
  carrier: string
  trackingNumber: string
  trackingUrl?: string | null
  note?: string | null
}
export type ShipmentStatusInput = {
  status: Extract<ShipmentStatus, 'DELIVERED' | 'EXCEPTION' | 'RETURNED' | 'CANCELLED'>
  note?: string | null
}
export type TrackingProviderProgress = {
  provider: string
  waiting: number
  processing: number
  scheduled: number
  completed: number
  errors: number
  lastAttemptAt: string | null
}
export type TrackingSyncConfig = {
  queueEnabled?: boolean
  monitoring?: { available: boolean; capturedAt?: string; providers: TrackingProviderProgress[] }
  enabled: boolean
  intervalMinutes: 5 | 15 | 30 | 60
  batchSize: 10 | 25 | 50 | 100
  lastRunAt: string | null
  lastRunFinishedAt: string | null
  lastRunSummary: {
    queued?: number
    failedProviders?: string[]
    checked: number
    applied: number
    skipped: number
    failed: number
  } | null
  updatedAt: string | null
}
export type TrackingSyncRunResult = {
  checked: number
  applied: number
  skipped: number
  failed: number
}

export const MANUAL_TRACKING_ALLOCATION_REQUIRED = 'MANUAL_TRACKING_ALLOCATION_REQUIRED'

export type ShipmentRecheckResult = {
  applied: boolean
  reason?: string
  shipment: Shipment | null
}

type SelectedShipmentsRecheckResult = {
  items: Array<{
    shipmentId: string
    status: 'APPLIED' | 'SKIPPED' | 'FAILED'
    reason?: string
  }>
}

const basePath = '/api/shipments'
const unwrap = unwrapResponse

export const listShipments = async (params: ShipmentParams, signal?: AbortSignal) =>
  unwrap<ShipmentList>(await apiClient.get(basePath, { params, signal }))
export const exportShipmentsCsv = async (params: ShipmentParams) =>
  downloadExportBlob({
    path: `${basePath}/export.csv`,
    params: { ...params, page: 1, limit: 5000 },
    title: i18n.t('activity.exportShipments'),
    autoDownload: false,
  })
export const summarizeShipments = async (
  params: Omit<ShipmentParams, 'page' | 'limit'>,
  signal?: AbortSignal,
) => unwrap<ShipmentSummary>(await apiClient.get(`${basePath}/summary`, { params, signal }))
export const getShipment = async (id: string) =>
  unwrap<Shipment>(await apiClient.get(`${basePath}/${id}`))
export const listWebhookLogs = async (params: {
  page: number
  limit: number
  vendorSubmissionId?: string
}) =>
  unwrap<{ items: WebhookLog[]; pagination: ShipmentList['pagination'] }>(
    await apiClient.get(`${basePath}/vendor-webhooks/logs`, { params }),
  )
export const recheckShipment = async (id: string): Promise<ShipmentRecheckResult> => {
  try {
    return unwrap<ShipmentRecheckResult>(await apiClient.post(`${basePath}/${id}/recheck`))
  } catch (error) {
    const details = error instanceof ApiError && error.status === 409 ? error.details : undefined
    if (
      details &&
      typeof details === 'object' &&
      'reason' in details &&
      details.reason === MANUAL_TRACKING_ALLOCATION_REQUIRED
    ) {
      return { applied: false, reason: MANUAL_TRACKING_ALLOCATION_REQUIRED, shipment: null }
    }
    throw error
  }
}
export const recheckSelectedShipments = async (shipmentIds: string[], pendingProvider?: string) =>
  unwrap<SelectedShipmentsRecheckResult>(
    await apiClient.post(
      `${basePath}/recheck-selected`,
      { shipmentIds, ...(pendingProvider && { pendingProvider }) },
      { timeout: 120_000 },
    ),
  )
export const updateShipmentTracking = async (id: string, input: ShipmentTrackingInput) =>
  unwrap<Shipment>(await apiClient.patch(`${basePath}/${id}/tracking`, input))
export const updateShipmentStatus = async (id: string, input: ShipmentStatusInput) =>
  unwrap<Shipment>(await apiClient.patch(`${basePath}/${id}/status`, input))
export const recheckVendorTracking = async (input: {
  vendorSubmissionId: string
  provider?: string
  externalOrderId?: string
  dateFrom?: string
  dateTo?: string
}) => unwrap<unknown>(await apiClient.post(`${basePath}/vendor-tracking/recheck`, input))
export const recheckSubmittedShipments = async (input: {
  provider?: string
  shopId?: string
  limit?: number
  perVendor?: boolean
}) =>
  trackActivity({
    kind: 'batch',
    title: i18n.t('activity.batchRecheckSubmitted'),
    doneDetail: (result) =>
      result.failed > 0
        ? i18n.t('portal.shipments.recheckFailures', result)
        : i18n.t('portal.shipments.recheckComplete'),
    run: async () =>
      unwrap<{ checked: number; failed: number }>(
        await apiClient.post(`${basePath}/vendor-tracking/recheck-submitted`, input, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
export const getTrackingSyncConfig = async () =>
  unwrap<TrackingSyncConfig>(await apiClient.get(`${basePath}/tracking-sync/config`))
export const updateTrackingSyncConfig = async (
  input: Pick<TrackingSyncConfig, 'enabled' | 'intervalMinutes' | 'batchSize'>,
) => unwrap<TrackingSyncConfig>(await apiClient.patch(`${basePath}/tracking-sync/config`, input))
export const runTrackingSyncNow = async () =>
  trackActivity({
    kind: 'batch',
    title: i18n.t('activity.batchTrackingSync'),
    doneDetail: (res) =>
      i18n.t('activity.progressItems', { done: res.applied, total: res.checked }),
    run: async () =>
      unwrap<TrackingSyncRunResult>(
        await apiClient.post(`${basePath}/tracking-sync/run`, undefined, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })

export const updateMarketplaceConfirmation = async (
  id: string,
  input: {
    status: 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED'
    expectedStatus: 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED'
  },
) => unwrap<Shipment>(await apiClient.patch(`${basePath}/${id}/marketplace-confirmation`, input))
