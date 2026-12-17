import type { BatchSearch } from '@/shared/ui'
import { downloadExportBlob } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { getDefaultCalendarRange, useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { compactParams, unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

export type OrderWorkbenchParams = {
  view?: 'table'
  recordId?: string
  page: number
  limit: number
  tab?: string
  status?: string
  stage?: string
  batchSearch?: BatchSearch
  search?: string
  shopId?: string
  vendorId?: string
  employeeCode?: string
  addressValidationStatus?: string
  salesChannelCode?: string
  dateFrom?: string
  dateTo?: string
  sort?: 'shipByDate' | '-shipByDate' | 'orderedAt' | '-orderedAt'
}
export type OrderWorkflow = {
  stage: string
  owner: string
  blockers: Array<{ code: string }>
  nextActions: string[]
}
export type ShippingAddress = {
  name?: string | null
  company?: string | null
  addressLine1?: string | null
  addressLine2?: string | null
  addressLine3?: string | null
  addressType?: string | null
  city?: string | null
  stateOrProvince?: string | null
  stateOrProvinceCode?: string | null
  postalCode?: string | null
  country?: string | null
  countryCode?: string | null
  phoneMasked?: string | null
}
export type ShippingService = { name?: string | null; level?: string | null }
export type OrderBuyer = {
  name?: string | null
  emailMasked?: string | null
  phoneMasked?: string | null
  externalBuyerId?: string | null
}
export type OrderTimelineEvent = {
  id: string
  orderId: string
  orderItemId: string | null
  eventType: string
  message: string | null
  fromStatus: string | null
  toStatus: string | null
  source: string | null
  metadata: Record<string, unknown> | null
  actor: { displayName: string | null; employeeCode: string | null } | null
  createdAt: string | null
}
export type OrderCase = {
  id: string
  orderId: string
  orderItemId: string | null
  caseType: 'REFUND' | 'RETURN' | 'REPLACEMENT' | 'ADDRESS' | 'CUSTOMIZATION' | 'SHIPMENT' | 'OTHER'
  status: 'OPEN' | 'RESOLVED' | 'CANCELLED'
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  title: string
  description: string | null
  resolutionNote?: string | null
  cancelReason?: string | null
  comments?: Array<{ body: string | null; createdBy: string | null; createdAt: string | null }>
}
export type OrderCaseInput = Pick<OrderCase, 'caseType' | 'severity' | 'title'> & {
  orderId: string
  orderItemId?: string
  description?: string
}
export type ScaledOutputFile = {
  id?: string | null
  slotKey?: string | null
  slotLabel?: string | null
  outputAssetId?: string | null
  outputAssetDownloadUrl?: string | null
  scaleStatus?: string | null
  qcStatus?: string | null
}

export type OrderWorkbenchItem = {
  item: {
    salesChannelCode?: string | null
    externalListingId?: string | null
    externalItemId?: string | null
    variations?: string | null
    listingImageUrl?: string | null
    listingImageAssetId?: string | null
    listingImageThumbnailUrl?: string | null
    id: string
    sourceSku: string | null
    sku: string | null
    originalSku?: string | null
    asin: string | null
    title: string | null
    quantity: number
    status: string | null
    csNote: string | null
  }
  seller: { employeeCode: string | null; name: string | null } | null
  listing: {
    title: string | null
    productImageUrl?: string | null
  } | null
  psd?: {
    listingVariant?: {
      id: string
      psdReadiness?: { status?: string | null } | null
      psdTemplate?: { downloadUrl?: string | null } | null
    } | null
    listingPsd?: {
      psdReadiness?: { status?: string | null } | null
      psdTemplate?: { downloadUrl?: string | null } | null
    } | null
  } | null
  customization: {
    status: string | null
    needsReview: boolean
    customizationUrl?: string | null
    sourceCustomizationUrl?: string | null
    downloadedZip?: { status?: string | null; sourceUrlRedacted?: string | null } | null
    previewImageUrl?: string | null
    extractedImages?: Array<{ assetDownloadUrl: string | null; filename: string | null }>
    inputs: Array<{
      type: string
      label: string | null
      value?: string | null
      assetDownloadUrl?: string | null
    }>
  } | null
  mapping: {
    status: string | null
    listingVariant?: {
      id: string
      productTypeGroup?: { id?: string | null; code?: string | null; name?: string | null } | null
      internalTemplate?: { id?: string | null; code?: string | null; name?: string | null } | null
      psdReadiness?: { status?: string | null } | null
      psdTemplate?: { downloadUrl?: string | null } | null
    } | null
    listingPsd?: {
      psdReadiness?: { status?: string | null } | null
      psdTemplate?: { downloadUrl?: string | null } | null
    } | null
    vendor?: { id?: string | null; code?: string | null; name: string | null } | null
    vendorProduct?: { id?: string | null; name: string | null } | null
    vendorCostCenter?: {
      id?: string | null
      code: string | null
      sku?: string | null
      productionLine?: string | null
      size: string | null
      color: string | null
    } | null
  } | null
  pricing: {
    customerPaidAmount: number
    baseCostAmount: number | null
    totalCostAmount?: number | null
    costSource?: 'ACTUAL' | 'ESTIMATED'
    vendorShipping?: { amount: number; currency: string }
    currency: string | null
  }
  production: {
    status: string | null
    scaleStatus: string | null
    qcStatus: string | null
    scaledOutputs?: ScaledOutputFile[]
    qcPreviewFileChecks?: ScaledOutputFile[]
    scaleBy?: { employeeCode: string | null; name: string | null } | null
    scaleWorkers?: { employeeCode: string | null; name: string | null }[]
    scaleContext?: {
      use?: {
        psdTemplate?: {
          id?: string | null
          status?: string | null
          assetDownloadUrl?: string | null
          downloadUrl?: string | null
        } | null
        scaleSlots?: ScaledOutputFile[]
      }
    } | null
  } | null
  tracking: {
    shipmentId?: string
    trackingNumber?: string | null
    status?: string | null
    marketplaceConfirmationStatus?: string
    deliveredAt?: string | null
  } | null
  workflow: OrderWorkflow
}
export type OrderWorkbenchRow = {
  order: {
    id: string
    externalOrderId: string
    createdAt: string | null
    orderedAt: string | null
    status: string | null
    displayStatus?: string | null
    psdStatus?: string | null
    buyer: OrderBuyer
    shopId?: string | null
    shop: { id: string; name: string | null } | null
    shippingService: ShippingService
    shippingAddress: ShippingAddress
    addressValidationStatus: string | null
    pricing: {
      customerPaidAmount: number
      baseCostAmount: number | null
      totalCostAmount?: number | null
      costSource?: 'ACTUAL' | 'ESTIMATED'
      currency: string | null
    }
    shipByDate?: string | null
    handlingLabel: string | null
    caseStatus: string | null
    caseTitle?: string | null
    assignedStaffIds: string[]
  }
  items: OrderWorkbenchItem[]
}
export type OrderWorkbenchResult = {
  batchMatched?: string[]
  items: OrderWorkbenchRow[]
  pagination: { total: number; page: number; limit: number; totalItems?: number }
  totalItems?: number
}
export type OrderSummary = { tabCounts: Record<string, number> }
export type OrderRecheckJob<Result = unknown> = {
  id: string
  orderItemId: string
  type: 'MAPPING' | 'PRODUCTION' | 'MANUAL_VENDOR_SELECTION'
  status: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
  result: Result | null
  errorMessage: string | null
  startedAt: string | null
  finishedAt: string | null
  reused?: boolean
}

const compact = compactParams
const unwrap = unwrapResponse

export type AddressValidationDetails = {
  provider: string | null
  reason: string | null
  checkedAt: string | null
  cached: boolean
  normalizedAddress: ShippingAddress | null
}

export async function getOrderAddressValidation(orderId: string, signal?: AbortSignal) {
  return (
    unwrap<{ addressValidation?: AddressValidationDetails | null }>(
      await apiClient.get(`/api/orders/${orderId}`, { signal }),
    ).addressValidation ?? null
  )
}

export async function listOrderWorkbench(params: OrderWorkbenchParams, signal?: AbortSignal) {
  return unwrap<OrderWorkbenchResult>(
    await apiClient.get('/api/orders/workbench', { params: compact(params), signal }),
  )
}

export async function listOrderWorkbenchDetails(orderIds: readonly string[], signal: AbortSignal) {
  return unwrap<OrderWorkbenchResult>(
    await apiClient.get('/api/orders/workbench/details', {
      params: { recordIds: orderIds.join(',') },
      signal,
    }),
  )
}

export async function getOrderSummary(params: OrderWorkbenchParams, signal?: AbortSignal) {
  return unwrap<OrderSummary>(
    await apiClient.get('/api/orders/summary', { params: compact(params), signal }),
  )
}

export async function downloadOrdersCsv(params: OrderWorkbenchParams) {
  await downloadExportBlob({
    path: '/api/orders/export.csv',
    params: { ...params, page: 1, limit: 5000 },
    filename: `orders-export-${getDefaultCalendarRange(1, useReportTimeZone.getState().timeZone).dateTo}.csv`,
    title: i18n.t('activity.exportOrders'),
    autoDownload: true,
  })
}

export async function updateShippingAddress(orderId: string, input: ShippingAddress) {
  return unwrap(await apiClient.patch(`/api/orders/${orderId}/shipping-address`, input))
}

export async function updateOrderBuyer(orderId: string, input: OrderBuyer) {
  return unwrap(await apiClient.patch(`/api/orders/${orderId}/buyer`, input))
}

const timelineParams = { page: 1, limit: 50 }

export async function listOrderTimeline(orderId: string) {
  return unwrap<{
    items: OrderTimelineEvent[]
    pagination: { total: number; page: number; limit: number }
  }>(await apiClient.get(`/api/orders/${orderId}/timeline`, { params: timelineParams }))
}

export async function listOrderItemTimeline(orderItemId: string) {
  return unwrap<{
    items: OrderTimelineEvent[]
    pagination: { total: number; page: number; limit: number }
  }>(await apiClient.get(`/api/orders/items/${orderItemId}/timeline`, { params: timelineParams }))
}

export async function updateShippingService(orderId: string, input: ShippingService) {
  return unwrap(await apiClient.patch(`/api/orders/${orderId}/shipping-service`, input))
}

export async function validateShippingAddress(orderId: string) {
  return unwrap(await apiClient.post(`/api/orders/${orderId}/validate-address`))
}

export async function overrideShippingAddress(orderId: string, reason?: string) {
  return unwrap(await apiClient.post(`/api/orders/${orderId}/override-address`, { reason }))
}

export async function updateOrderItemQuantity(
  orderItemId: string,
  input: { quantity: number; expectedQuantity: number; reason: string },
) {
  return unwrap(await apiClient.patch(`/api/orders/items/${orderItemId}/quantity`, input))
}

export async function updateOrderItemCsNote(orderItemId: string, csNote: string) {
  return unwrap(await apiClient.patch(`/api/orders/items/${orderItemId}/cs-note`, { csNote }))
}

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

export async function getOrderRecheckJob<Result = unknown>(jobId: string) {
  return unwrap<OrderRecheckJob<Result>>(await apiClient.get(`/api/orders/recheck-jobs/${jobId}`))
}

export async function waitForOrderRecheckJob<Result>(
  job: OrderRecheckJob<Result>,
  intervalMs = 2000,
  earlyPollOffsetsMs: readonly number[] = [],
) {
  const pollingStartedAt = Date.now()
  for (let attempt = 0; attempt < earlyPollOffsetsMs.length + 60; attempt += 1) {
    if (job.status === 'COMPLETED' || job.status === 'FAILED') break
    const earlyOffsetMs = earlyPollOffsetsMs[attempt]
    const waitMs =
      earlyOffsetMs === undefined ? intervalMs : pollingStartedAt + earlyOffsetMs - Date.now()
    if (waitMs > 0) await delay(waitMs)
    job = await getOrderRecheckJob<Result>(job.id)
  }
  if (job.status === 'COMPLETED') return job.result
  if (job.status === 'FAILED') {
    throw new Error(job.errorMessage || i18n.t('globalFeedback.actionFailed'))
  }
  throw new Error(i18n.t('globalFeedback.actionPending'))
}

export async function recheckMapping(orderItemId: string) {
  return waitForOrderRecheckJob(
    unwrap<OrderRecheckJob>(
      await apiClient.post(`/api/mapping/order-items/${orderItemId}/recheck`),
    ),
  )
}

export async function recheckProduction(orderItemId: string) {
  return waitForOrderRecheckJob(
    unwrap<OrderRecheckJob>(
      await apiClient.post(`/api/production/order-items/${orderItemId}/recheck`),
    ),
  )
}

export async function retryCustomizationAssets(orderItemId: string) {
  await unwrap(
    await apiClient.post(`/api/customizations/order-items/${orderItemId}/download-assets`, {
      retryFailed: true,
    }),
  )
  await unwrap(
    await apiClient.post(`/api/customizations/order-items/${orderItemId}/inspect-zip`, {}),
  )
  return unwrap(
    await apiClient.post(`/api/customizations/order-items/${orderItemId}/extract-zip-images`, {}),
  )
}

export async function markOrderItemFulfillmentReady(orderItemId: string) {
  return unwrap(await apiClient.post(`/api/orders/items/${orderItemId}/mark-fulfillment-ready`))
}

export async function cancelOrderItem(orderItemId: string, reason: string) {
  return unwrap(await apiClient.post(`/api/orders/items/${orderItemId}/cancel`, { reason }))
}

export type ShippedRematch = {
  shipmentId: string
  trackingNumber: string
  notProducedConfirmed: true
  expectedAmount: number
  refundAmount: number
  currency: string
}

export async function recoverOrderItemForVendorRematch(
  orderItemId: string,
  reason: string,
  options?: { requireRework?: boolean; shipped?: ShippedRematch },
) {
  return unwrap(
    await apiClient.post(`/api/orders/items/${orderItemId}/vendor-rematch-recovery`, {
      externalCancellationConfirmed: true,
      reason,
      requireRework: Boolean(options?.requireRework),
      ...(options?.shipped && { shipped: options.shipped }),
    }),
  )
}

export async function createOrderItemReplacement(
  orderItemId: string,
  input: { reason?: string; quantity?: number },
) {
  return unwrap(await apiClient.post(`/api/orders/items/${orderItemId}/replacement`, input))
}

export async function createOrderReplacement(
  orderId: string,
  input: { reason?: string; items: Array<{ orderItemId: string; quantity: number }> },
) {
  return unwrap(await apiClient.post(`/api/orders/${orderId}/replacement`, input))
}

export async function listOrderCases(orderId: string, page = 1, limit = 50) {
  return unwrap<{ items: OrderCase[]; pagination: { total: number; page: number; limit: number } }>(
    await apiClient.get('/api/orders/cases', { params: { orderId, page, limit } }),
  )
}

export async function getOrderCase(caseId: string) {
  return unwrap<OrderCase>(await apiClient.get(`/api/orders/cases/${caseId}`))
}

export async function addOrderCaseComment(caseId: string, body: string) {
  return unwrap<OrderCase>(await apiClient.post(`/api/orders/cases/${caseId}/comments`, { body }))
}

export async function createOrderCase(input: OrderCaseInput) {
  return unwrap<OrderCase>(await apiClient.post('/api/orders/cases', input))
}

export async function updateOrderCase(
  caseId: string,
  input: Partial<Pick<OrderCase, 'caseType' | 'severity' | 'title' | 'description'>>,
) {
  return unwrap<OrderCase>(await apiClient.patch(`/api/orders/cases/${caseId}`, input))
}

export async function resolveOrderCase(caseId: string, resolutionNote: string) {
  return unwrap<OrderCase>(
    await apiClient.post(`/api/orders/cases/${caseId}/resolve`, { resolutionNote }),
  )
}

export async function cancelOrderCase(caseId: string, cancelReason: string) {
  return unwrap<OrderCase>(
    await apiClient.post(`/api/orders/cases/${caseId}/cancel`, { cancelReason }),
  )
}
