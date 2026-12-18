import { TRANSFER_TIMEOUT_MS, downloadExportBlob, trackActivity } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import type { ReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { compactParams, unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

const unwrap = unwrapResponse

export type FinanceSnapshot = {
  rowType?: 'ORDER'
  children?: FinanceSnapshot[]
  calculationVersion?: number
  estimatedFulfillmentCostAmount?: number | null
  effectiveFulfillmentCostAmount?: number | null
  recognizedNetRevenueAmount?: number | null
  profitBeforeAdsAmount?: number | null
  costSource?: 'ACTUAL' | 'ESTIMATED' | 'MISSING'
  costVarianceAmount?: number | null
  costComponents?: Array<{ code: string; amount: number; label?: string | null }>
  id: string
  orderId: string
  orderItemId: string | null
  productImageUrl?: string | null
  productTitle?: string | null
  productSku?: string | null
  shopId?: string | null
  externalOrderId: string | null
  salesChannelCode: string | null
  marketplaceCode: string | null
  seller: { employeeCode: string | null; name: string | null }
  team: { name: string | null; code: string | null }
  department: { name: string | null; code: string | null }
  revenue: {
    customerPaidAmount: number
    feeAmount: number
    feeSource?: string | null
    feeConfidence?: string | null
    refundAmount: number
    discountAmount: number
    netRevenueAmount?: number
    orderItemStatus?: string | null
    financialStatus?: 'ACTIVE' | 'CANCELLED' | 'PARTIALLY_REFUNDED' | 'REFUNDED'
    currency: string
  }
  cost: {
    baseCostAmount: number | null
    totalCostAmount: number | null
    costBasis?: string | null
    costLines: Array<{ code: string; label: string | null; amount: number }>
    costStatus: 'PRESENT' | 'MISSING'
    missingCostReason: string | null
  }
  actualVendorCost?: {
    allocation?: {
      vendorOrderId: string
      currency: string
      totalAmount: number
      basis: string
      orderItemIds: string[]
    } | null
    baseCostAmount: number | null
    shippingAmount: number | null
    taxAmount: number | null
    totalAmount: number | null
    currency: string | null
    source: string | null
    capturedAt: string | null
  }
  margin: { grossProfitAmount: number | null; grossMarginBps: number | null }
  financialStatus?: 'ACTIVE' | 'CANCELLED' | 'PARTIALLY_REFUNDED' | 'REFUNDED'
  orderPnl: {
    marketplaceFeeAmount: number
    refundAmount: number
    discountAmount: number
    baseCostAmount: number | null
    additionalFulfillmentCostAmount: number | null
    totalCostAmount: number | null
    totalDeductionAmount: number | null
    profitAmount: number | null
  } | null
  costRate?: { version: number | null; effectiveFrom: string | null }
  snapshotStatus: 'ESTIMATED' | 'MISSING_COST'
  profitStatus?: 'ACTUAL' | 'ESTIMATED' | 'INCOMPLETE_COST' | null
  evidence?: {
    sourceReferences: Array<{
      sourceKind: string
      sourceRef: string | null
      importBatchId: string | null
      occurredAt?: string | null
      settlementId?: string | null
      category?: string | null
      externalReference?: string | null
      amount?: number
    }>
  }
  calculatedAt: string
  calculationHistory: Array<{
    calculatedAt: string
    snapshotStatus: 'ESTIMATED' | 'MISSING_COST'
    costStatus: 'PRESENT' | 'MISSING'
    missingCostReason: string | null
  }>
}
export type OrderFinanceSummary = {
  missingSnapshotCount?: number
  recognizedNetRevenueAmount?: number | null
  revenueAdjustmentAmount?: number | null
  marketplaceFeeAmount?: number | null
  summaryByCurrency?: OrderFinanceSummary[]
  orderId: string
  itemCount: number
  currency: string | null
  customerPaidAmount: number | null
  baseCostAmount: number | null
  totalCostAmount: number | null
  grossProfitAmount: number | null
  grossMarginBps: number | null
  missingCostCount: number
  snapshots: FinanceSnapshot[]
}
export type FinanceParams = {
  currency?: string
  shopId?: string
  financialStatus?: string
  groupBy?: 'ORDER' | 'ITEM'
  page?: number
  limit?: number
  externalOrderId?: string
  search?: string
  salesChannelCode?: string
  marketplaceCode?: string
  snapshotStatus?: string
  costStatus?: string
  sellerEmployeeCode?: string
  teamId?: string
  departmentId?: string
  dateFrom?: string
  dateTo?: string
}
export type FinanceSnapshotSummary = {
  currency: string
  orderCount: number
  revenueAmount: number
  netRevenueAmount?: number
  marketplaceFeeAmount: number
  refundAmount: number
  discountAmount: number
  baseCostAmount: number | null
  additionalFulfillmentCostAmount: number
  knownCostAmount: number
  totalCostAmount: number | null
  profitAmount: number | null
  grossMarginBps: number | null
  missingCostCount: number
}
export type FinancePage = {
  batchMatched?: string[]
  missingSnapshotCount?: number
  items: FinanceSnapshot[]
  pagination: { total: number; page: number; limit: number }
  summaryByCurrency: FinanceSnapshotSummary[]
}
type FinancePageResponse = FinancePage & Partial<FinancePage['pagination']>
type Paginated<T> = {
  batchMatched?: string[]
  items: T[]
  pagination?: { total: number; page: number; limit: number }
  total?: number
  page?: number
  limit?: number
}
export type FinanceFilterOptions = {
  channels: string[]
  marketplaces: string[]
  sellers: Array<{ employeeCode: string; name: string | null }>
  teams: Array<{ id: string; code: string | null; name: string | null }>
  departments: Array<{ id: string; code: string | null; name: string | null }>
}
export type ImportBatch = {
  id: string
  sourceType: string
  originalFilename: string
  contentHash?: string | null
  sourceRef?: string | null
  shopId?: string | null
  salesChannelCode?: string | null
  marketplaceCode?: string | null
  dryRun: boolean
  status: string
  processedRows: number
  validRows: number
  skippedRows: number
  unlinkedRows: number
  errorCount: number
  errors: Array<{ row?: number; field?: string; message?: string; code?: string }>
  recalculationStatus: 'NOT_REQUIRED' | 'PROCESSING' | 'COMPLETED' | 'PARTIAL_FAILED'
  recalculationTotal: number
  recalculationCompleted: number
  recalculationFailed: number
  recalculationErrors: Array<{ orderItemId?: string | null; message?: string }>
  finishedAt?: string | null
  createdAt: string
}
export type Settlement = {
  id: string
  settlementId: string | null
  shopId: string
  salesChannelCode: string
  marketplaceCode: string
  currency: string
  periodStartDate?: string | null
  periodEndDate?: string | null
  depositDate?: string | null
  periodStartAt?: string | null
  periodEndAt?: string | null
  depositAt?: string | null
  totalAmount: number
  grossSalesAmount?: number | null
  refundAmount?: number | null
  feeAmount?: number | null
  advertisingCostAmount?: number | null
  netSettlementAmount?: number | null
  lineCount?: number
  sourceRef?: string | null
  importBatchId?: string | null
  ledgerSummary: {
    inflowAmount: number
    outflowAmount: number
    netAmount: number
    payoutAmount: number
    ledgerNetAmount: number
    cashVarianceAmount: number
    lineCount: number
    linkedCount: number
    unlinkedCount?: number
    linkCoverageBps: number | null
  }
  reconciliation?: {
    status: 'OPEN' | 'RECONCILED' | 'NEEDS_REVIEW'
    note: string | null
    reconciledAt: string | null
    reconciledByAccountId: string | null
  }
}
export type SettlementPage = Paginated<Settlement> & {
  summaryByCurrency: Array<{
    currency: string
    settlementCount: number
    totalAmount: number
    netSettlementAmount: number
  }>
}
export type AdsUnassignedRow = {
  id: string
  reportDate: string
  advertiserAccountId: string | null
  campaignId: string | null
  campaignName: string | null
  portfolioId: string | null
  portfolioName: string | null
  salesChannelCode: string | null
  marketplaceCode: string | null
  status: 'PENDING' | 'RESOLVED'
  sourceType?: 'SHOP_MAPPING' | 'SELLER_ATTRIBUTION'
  canMap?: boolean
  reason?: string
}
export type AdsShopMappingInput = {
  advertiserAccountId: string
  matchType: 'CAMPAIGN' | 'PORTFOLIO'
  externalId: string
  shopId: string
  salesChannelCode?: string
  marketplaceCode?: string
  active?: boolean
}
export type ImportedFinanceData = Record<string, unknown> & { id: string }
export type CashFlowStatus = 'LINKED' | 'UNLINKED' | 'NEEDS_REVIEW'
export type CashFlowSourceKind = 'TRANSACTION' | 'SETTLEMENT_ACTIVITY' | 'FEE'
export type CashFlowTransactionStatus = 'DEFERRED' | 'RELEASED'
export type CashFlowGroupBy = 'ORDER' | 'LINE'
export type CashFlowQuery = {
  timeZone?: ReportTimeZone
  shopId?: string
  salesChannelCode?: string
  marketplaceCode?: string
  currency?: string
  dateFrom?: string
  dateTo?: string
  status?: CashFlowStatus
  sourceKind?: CashFlowSourceKind
  transactionStatus?: CashFlowTransactionStatus
  externalOrderId?: string
  releaseDate?: string
  groupBy?: CashFlowGroupBy
  page?: number
  limit?: number
}
export type CashFlowSummary = {
  currency: string
  transactionNetAmount: number
  deferredOrderAmount?: number
  deferredRefundAmount?: number
  deferredNetAmount?: number
  deferredCount?: number
  releasedOrderAmount?: number
  releasedRefundAmount?: number
  releasedAdsAmount?: number
  releasedNetAmount?: number
  releasedCount?: number
  feeAmount: number
  settlementPayoutAmount: number
  settlementCount?: number
  settlementPrincipalAmount?: number
  settlementShippingAmount?: number
  settlementItemFeesAmount?: number
  settlementOrderNetAmount?: number
  settlementRefundAmount?: number
  settlementChargebackAmount?: number
  settlementAdsAmount?: number
  settlementOtherAmount?: number
  unlinkedCount: number
  payoutVarianceCount: number
}
export type CashFlowDailyTransaction = {
  currency: string
  date: string
  deferredOrderAmount: number
  deferredRefundAmount: number
  deferredNetAmount: number
  deferredCount: number
  releasedOrderAmount: number
  releasedRefundAmount: number
  releasedAdsAmount: number
  releasedNetAmount: number
  releasedCount: number
}
export type CashFlowDailySettlementActivity = {
  currency: string
  date: string
  orderNetAmount: number
  refundAmount: number
  chargebackAmount: number
  adsAmount: number
  otherAmount: number
  netAmount: number
  lineCount: number
}
export type CashFlowPayoutByDepositDate = {
  currency: string
  date: string
  settlementCount: number
  payoutAmount: number
  reconciledAmount: number
  openAmount: number
  varianceCount: number
}
export type CashFlowReleaseScheduleDay = {
  currency: string
  date: string
  deferredOrderAmount: number
  deferredRefundAmount: number
  deferredNetAmount: number
  txCount: number
}
export type CashFlowMovement = {
  id: string
  occurredDate?: string | null
  occurredAt: string | null
  sourceKind: 'TRANSACTION' | 'FEE' | 'SETTLEMENT_ACTIVITY' | 'PAYOUT_VARIANCE'
  transactionType?: string | null
  transactionStatus?: string | null
  expectedReleaseAt?: string | null
  deferralReason?: string | null
  amount: number
  lineCount?: number
  feeAmount?: number
  refundAmount?: number
  currency: string
  reconciliationStatus: CashFlowStatus
  orderId: string | null
  orderItemId: string | null
  externalOrderId: string | null
  settlementId: string | null
  settlementRecordId: string | null
  sourceRef: string | null
  importBatchId: string | null
  reason: string | null
  children?: CashFlowMovement[]
}
export type CashFlowPage = {
  summaryByCurrency: CashFlowSummary[]
  dailyTransactions?: CashFlowDailyTransaction[]
  dailySettlementActivity?: CashFlowDailySettlementActivity[]
  payoutByDepositDate?: CashFlowPayoutByDepositDate[]
  releaseScheduleByDate?: CashFlowReleaseScheduleDay[]
  importErrorCount: number
  items: CashFlowMovement[]
  pagination: { total: number; page: number; limit: number }
}
export type SettlementSummary = Settlement
export type SettlementLedgerLine = ImportedFinanceData & {
  settlementId: string | null
  orderId: string | null
  orderItemId: string | null
  externalOrderId: string | null
  externalItemId: string | null
  sku: string | null
  lineCount?: number
  children?: SettlementLedgerLine[]
  transactionType: string | null
  amountType: string | null
  amountDescription: string | null
  amount: number
  currency: string
  quantityPurchased: number | null
  postedDate?: string | null
  postedAt: string | null
}
export type SettlementDetail = {
  settlement: SettlementSummary
  ledger: {
    items: SettlementLedgerLine[]
    pagination: { total: number; page: number; limit: number }
    summary: Pick<
      Settlement['ledgerSummary'],
      'inflowAmount' | 'outflowAmount' | 'netAmount' | 'lineCount' | 'linkedCount' | 'unlinkedCount'
    >
  }
}

export type SettlementOrderStatus = 'MATCHED' | 'NEEDS_REVIEW' | 'WAITING_TRANSACTION'

export type SettlementOrderReconciliation = {
  externalOrderId: string
  currency: string
  status: SettlementOrderStatus
  reasons: string[]
  transactionFee: number | null
  settlementFee: number
  feeDelta: number | null
  transactionRefund: number | null
  settlementRefund: number
  refundDelta: number | null
}

export type SettlementOrderReconciliationPage = {
  items: SettlementOrderReconciliation[]
  pagination: { total: number; page: number; limit: number }
  counts: Record<SettlementOrderStatus, number>
}
export type FinanceImportInput = {
  kind: 'transactions' | 'settlements' | 'ads'
  file: File
  shopId: string
  salesChannelCode: string
  marketplaceCode: string
  dryRun: boolean
}

const params = compactParams
const normalizePagination = <T extends Paginated<unknown>>(
  data: T,
  fallback: { page?: number; limit?: number } = {},
) => ({
  ...data,
  pagination: data.pagination ?? {
    total: data.total ?? 0,
    page: data.page ?? fallback.page ?? 1,
    limit: data.limit ?? fallback.limit ?? 20,
  },
})
export async function listFinanceSnapshots(query: FinanceParams, signal?: AbortSignal) {
  const data = unwrap<FinancePageResponse>(
    await apiClient.get('/api/finance/snapshots', { params: params(query), signal }),
  )
  return normalizePagination(data, query)
}
export async function getSettlement(id: string, query: Record<string, unknown> = {}) {
  return unwrap<SettlementDetail>(
    await apiClient.get(`/api/finance/settlements/${id}`, { params: params(query) }),
  )
}
export async function getSettlementOrderReconciliation(
  id: string,
  query: { page: number; limit: number; status?: SettlementOrderStatus },
  signal?: AbortSignal,
) {
  return unwrap<SettlementOrderReconciliationPage>(
    await apiClient.get(`/api/finance/settlements/${id}/order-reconciliation`, {
      params: params(query),
      signal,
    }),
  )
}

export async function reconcileSettlement(
  id: string,
  input: { status: 'RECONCILED' | 'NEEDS_REVIEW'; note?: string },
) {
  return unwrap<SettlementDetail>(
    await apiClient.post(`/api/finance/settlements/${id}/reconcile`, input),
  )
}
export async function exportFinanceSnapshotsCsv(query: FinanceParams) {
  return downloadExportBlob({
    path: '/api/finance/snapshots/export.csv',
    params: { ...query, page: 1, limit: 5000 },
    title: i18n.t('activity.exportFinance'),
    autoDownload: false,
  })
}
export async function listFinanceFilterOptions() {
  return unwrap<FinanceFilterOptions>(await apiClient.get('/api/finance/filter-options'))
}
export async function getOrderFinanceSummary(orderId: string, filters?: FinanceParams) {
  return unwrap<OrderFinanceSummary>(
    await apiClient.get(
      `/api/finance/orders/${orderId}/summary`,
      filters ? { params: compactParams(filters) } : undefined,
    ),
  )
}
export type BulkRecalculateResponse = {
  totalRequested: number
  successCount: number
  failureCount: number
  recalculatedItemCount: number
  succeeded: Array<{
    orderId: string
    itemCount: number
    recalculatedCount: number
    missingCostCount: number
    summary?: {
      revenueAmount: number
      baseCostAmount: number
      grossProfitAmount: number
    }
  }>
  failed: Array<{
    orderId: string
    message: string
    code: string
  }>
}

export async function recalculateOrder(orderId: string) {
  return unwrap(await apiClient.post(`/api/finance/orders/${orderId}/recalculate`))
}

export async function recalculateOrders(orderIds: string[]): Promise<BulkRecalculateResponse> {
  return trackActivity({
    kind: 'batch',
    title: i18n.t('activity.batchFinanceRecalculate', { count: orderIds.length }),
    doneDetail: (res) =>
      i18n.t('activity.progressItems', { done: res.successCount, total: res.totalRequested }),
    run: async () =>
      unwrap<BulkRecalculateResponse>(
        await apiClient.post(
          '/api/finance/orders/recalculate-bulk',
          { orderIds },
          { timeout: TRANSFER_TIMEOUT_MS },
        ),
      ),
  })
}
export async function listImportBatches(query: Record<string, unknown> = {}) {
  const data = unwrap<Paginated<ImportBatch>>(
    await apiClient.get('/api/finance/import-batches', { params: params(query) }),
  )
  return normalizePagination(data, {
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 20,
  })
}
export async function listSettlements(query: Record<string, unknown> = {}, signal?: AbortSignal) {
  const data = unwrap<SettlementPage>(
    await apiClient.get('/api/finance/settlements', { params: params(query), signal }),
  )
  return normalizePagination(data, {
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 20,
  })
}
export async function listAdsUnassignedRows(query: Record<string, unknown> = {}) {
  const data = unwrap<Paginated<AdsUnassignedRow>>(
    await apiClient.get('/api/finance/ads-unassigned-rows', { params: params(query) }),
  )
  return normalizePagination(data, query)
}
export async function upsertAdsShopMapping(input: AdsShopMappingInput) {
  return unwrap(await apiClient.put('/api/finance/ads-shop-mappings', input))
}
export const getFinanceImportBatch = async (id: string) =>
  unwrap<ImportBatch>(await apiClient.get(`/api/finance/import-batches/${id}`))
export async function listImportedFinanceData(
  sourceType: 'transactions' | 'settlements' | 'ads',
  query: Record<string, unknown> = {},
  signal?: AbortSignal,
) {
  const data = unwrap<Paginated<ImportedFinanceData>>(
    await apiClient.get(`/api/finance/imported-data/${sourceType}`, {
      params: params(query),
      signal,
    }),
  )
  return normalizePagination(data, query)
}
export async function listCashFlow(query: CashFlowQuery = {}, signal?: AbortSignal) {
  const data = unwrap<CashFlowPage>(
    await apiClient.get('/api/finance/cash-flow', { params: params(query), signal }),
  )
  return normalizePagination(data, query)
}
export async function reprocessImportBatch(id: string) {
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.reprocessFinanceBatch'),
    detail: i18n.t('activity.processing'),
    routeTo: '/portal/integrations',
    run: async () =>
      unwrap(
        await apiClient.post(`/api/finance/import-batches/${id}/reprocess`, undefined, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
}
export async function allocateRefund(
  refundId: string,
  allocations: Array<{ orderItemId: string; amount: number }>,
) {
  return unwrap(
    await apiClient.post(`/api/finance/refunds/${refundId}/allocations`, { allocations }),
  )
}
export type UnallocatedRefund = {
  id: string
  externalOrderId: string | null
  currency: string
  refundedAt: string
  totalRefundAmount: number
  allocatedAmount: number
  remainingAmount: number
  items: Array<{ id: string; sku: string | null; quantity: number }>
}
export const listUnallocatedRefunds = async () =>
  unwrap<UnallocatedRefund[]>(await apiClient.get('/api/finance/refunds/unallocated'))
export type RefundReview = {
  orderItemId: string
  orderId: string | null
  currency: string
  allocatedAmount: number
  expectedCustomerChargeAmount: number
  reviewStatus: 'EXACT_FULL' | 'PARTIAL' | 'OVER'
  canConfirmRefund: boolean
  itemStatus: string | null
}
export const listRefundReviews = async () =>
  unwrap<RefundReview[]>(await apiClient.get('/api/finance/refunds/reviews'))
export async function confirmRefund(orderItemId: string) {
  return unwrap<{ orderItemId: string; status: string }>(
    await apiClient.post(`/api/finance/refunds/order-items/${orderItemId}/confirm`),
  )
}
export const getOrderItemFinanceSnapshot = async (id: string) =>
  unwrap<FinanceSnapshot | null>(await apiClient.get(`/api/finance/order-items/${id}/snapshot`))
export const recalculateOrderItem = async (id: string) =>
  unwrap(await apiClient.post(`/api/finance/order-items/${id}/recalculate`))
export async function importFinanceFile(
  kind: 'transactions' | 'settlements' | 'ads',
  file: File,
  context: { shopId: string; salesChannelCode: string; marketplaceCode: string; dryRun: boolean },
) {
  const body = new FormData()
  body.append('file', file)
  Object.entries(context).forEach(([key, value]) => body.append(key, String(value)))
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.importFinance', { kind }),
    routeTo: '/portal/integrations',
    run: async ({ onUploadProgress }) =>
      unwrap(
        await apiClient.post(`/api/finance/imports/${kind}`, body, {
          timeout: TRANSFER_TIMEOUT_MS,
          onUploadProgress,
        }),
      ),
  })
}
