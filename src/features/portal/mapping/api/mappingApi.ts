import { type OrderRecheckJob, waitForOrderRecheckJob } from '@/features/portal/orders/api/orderApi'
import { Paginated } from '@/server/type'
import { TRANSFER_TIMEOUT_MS, trackActivity } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { compactParams, unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

export type MappingRuleType =
  | 'skuNormalize'
  | 'skuConfig'
  | 'semanticRules'
  | 'valueAliases'
  | 'vendorRouting'
export type MappingContextParams = {
  shopId?: string
  salesChannelCode?: string
  marketplaceCode?: string
  configCode?: string
  productTypeGroupId?: string
  dateFrom?: string
  dateTo?: string
  sampleLimit?: number
}
export type MappingSummary = {
  readyPlanCount: number
  confirmedPlanCount: number
  totalPlanCount: number
  blockedSampleCount: number
  missingSkuConfigCount: number
  missingSemanticRuleCount: number
  missingVendorProductCount: number
  missingVendorCostCenterCount: number
  ambiguousSkuConfigCount: number
  stageCounts?: Partial<
    Record<
      'SKU_CLEANUP' | 'PRODUCT_MAPPING' | 'INPUT_SEMANTICS' | 'VALUE_ALIASES' | 'VENDOR_ROUTING',
      number
    >
  >
  byStatus?: Record<string, number>
  bySelectionMode?: Record<string, number>
}
export type MappingWorkbench = Record<string, unknown> & {
  unmatchedSamples?: UnmatchedMappingItem[]
}
export type NormalizedInput = {
  semanticRole?: string
  value?: string | null
  originalLabel?: string | null
  originalValue?: string | null
  label?: string | null
  rawValue?: string | null
  normalizedValue?: string | null
  source?: string | null
  reason?: string | null
}
export type VendorCandidate = {
  id?: string
  code?: string | null
  sku?: string | null
  productionLine?: string | null
  name?: string | null
  vendor?: { id?: string; code?: string | null; name?: string | null } | null
  vendorId?: string
  vendorName?: string
  vendorProductId?: string
  vendorProductName?: string | null
  vendorCostCenterId?: string
  vendorCostCenterCode?: string
  standardSize?: string | null
  standardColor?: string | null
  vendorSize?: string | null
  vendorColor?: string | null
  size?: string | null
  color?: string | null
  confidence?: string | null
  matchScore?: number | null
  baseCostAmount?: number | null
  currency?: string | null
  matchReasons?: string[]
}
export type MappingPreview = {
  ready: boolean
  blockingReasons?: string[]
  recommendedFixTypes?: string[]
  skuNormalization?: {
    originalSku?: string | null
    canonicalSku?: string | null
    appliedRuleIds?: string[]
    removedSegments?: unknown[]
    replacedSegments?: unknown[]
  }
  skuMapping?: {
    employeeCode?: string | null
    configCode?: string | null
    dateCode?: string | null
    sequence?: string | null
  }
  listing?: Record<string, unknown> | null
  productTypeGroup?: { id?: string; code?: string; name?: string } | null
  internalTemplate?: { id?: string; code?: string; name?: string } | null
  normalizedInputs?: NormalizedInput[]
  vendorProductCandidates?: VendorCandidate[]
  costCenterCandidates?: VendorCandidate[]
  autoMatch?: VendorCandidate | null
  plan?: FulfillmentPlan | null
}
export type FulfillmentPlan = {
  id?: string
  orderItemId?: string
  status?: string
  selectionMode?: string
  vendorProductId?: string
  vendorCostCenterId?: string
  snapshot?: Record<string, unknown>
}
export type MappingPreviewOrPlan = MappingPreview & { plan?: FulfillmentPlan | null }
export type UnmatchedMappingItem = {
  id: string
  orderItemId?: string
  externalOrderId?: string | null
  sku?: string | null
  asin?: string | null
  shop?: { id: string; name?: string | null } | null
  title?: string | null
  createdAt?: string | null
  blockingReasons: string[]
  recommendedFixTypes?: string[]
  blockedStage?:
    | 'SKU_CLEANUP'
    | 'PRODUCT_MAPPING'
    | 'INPUT_SEMANTICS'
    | 'VALUE_ALIASES'
    | 'VENDOR_ROUTING'
  skuNormalization?: MappingPreview['skuNormalization']
  skuMapping?: MappingPreview['skuMapping']
  normalizedInputs?: NormalizedInput[]
}
export type UnmatchedParams = MappingContextParams & {
  q?: string
  blocker?: string
  stage?: UnmatchedMappingItem['blockedStage']
  age?: 'TODAY' | 'OVER_24_HOURS' | 'OVER_3_DAYS'
  page?: number
  limit?: number
}
export type CandidateSearchInput = {
  q?: string
  vendorId?: string
  vendorProductId?: string
  productTypeGroupId?: string
  size?: string
  color?: string
  sku?: string
  lngCode?: string
  manualBrowse?: boolean
  includeDifferentProductType?: boolean
  includeTotal?: boolean
  page?: number
  limit?: number
}
export type VendorCandidateSearchRow = {
  vendor: { id: string; code?: string | null; name?: string | null }
  vendorProduct: { id: string; code?: string | null; name?: string | null }
  vendorCostCenter: {
    id: string
    code?: string | null
    sku?: string | null
    productionLine?: string | null
    name?: string | null
    standardSize?: string | null
    standardColor?: string | null
    baseCostAmount?: number | null
    currency?: string | null
  }
  match: { score?: number | null; confidence?: string | null; reasons?: string[] }
}
export type CandidateResult = {
  orderItemId: string
  signals: Record<string, unknown>
  items: VendorCandidateSearchRow[]
  products?: Array<{ id: string; code?: string | null; name?: string | null }>
  pagination: { total: number | null; page: number; limit: number }
}
export type CandidateSelection = { vendorProductId: string; vendorCostCenterId: string }
export type MappingVendor = { id: string; code?: string | null; name?: string | null }
export type MappingVendorProduct = {
  id: string
  code?: string | null
  name?: string | null
  vendor?: MappingVendor | null
}
export type MappingCostCenterOption = {
  facilityName?: string | null
  productionLine?: string | null
  printMethod?: string | null
  standardShipping?: { economyAmount: number; additionalAmount: number } | null
  id: string
  code?: string | null
  sku?: string | null
  size?: string | null
  color?: string | null
  baseCostAmount?: number | null
  totalCostAmount?: number | null
  currency?: string | null
}
export type MappingVendorProductOptions = {
  dimensions: { hasSize: boolean; hasColor: boolean }
  options: { sizes: string[]; colors: string[] }
  candidates: MappingCostCenterOption[]
  allCandidates?: MappingCostCenterOption[]
  combinations?: Pick<MappingCostCenterOption, 'size' | 'color' | 'productionLine'>[]
  stockRefreshing?: boolean
}
export type RecheckBatchInput = Pick<
  MappingContextParams,
  'shopId' | 'salesChannelCode' | 'marketplaceCode'
> & { limit: number; page?: number }
export type RecheckBatchResult = {
  checked: number
  resolved: number
  blocked: number
  skippedExisting: number
}
export type MappingRule = Record<string, unknown> & {
  id: string
  name?: string
  status?: 'ACTIVE' | 'INACTIVE'
  priority?: number
  shopId?: string | null
  asin?: string | null
  amazonAdsCampaignId?: string | null
  ordersEffectiveFrom?: string | null
  amazonAdsEffectiveFrom?: string | null
  createdAt?: string
  updatedAt?: string
}
export type MappingRuleInput = Record<string, unknown>
export type SellerMappingActivationPreview = {
  previewId: string
  orders: number
  finance: number
  ads: number
  adsSpendByCurrency: Array<{ currency: string; spend: number }>
  ordersEffectiveFrom: string
  amazonAdsEffectiveFrom: string | null
}
export type SellerMappingBackfill = {
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED'
  ordersProcessed: number
  financeProcessed: number
  adsProcessed: number
}
export type RuleListParams = MappingContextParams & {
  page?: number
  limit?: number
  q?: string
  status?: 'ACTIVE' | 'INACTIVE'
}
export type RulePreviewInput = {
  ruleType: MappingRuleType
  rule: MappingRuleInput
  samples?: string[]
}
export type RulePreviewResult = {
  items?: Array<Record<string, unknown>>
  samples?: Array<Record<string, unknown>>
  before?: unknown
  after?: unknown
}
export type RuleConflictInput = {
  ruleId?: string
  ruleType: MappingRuleType
  rule: MappingRuleInput
}
export type RuleConflict = {
  type?: string
  severity?: 'ERROR' | 'WARNING'
  message?: string
  ruleId?: string
}
export type RuleConflictResult = {
  conflicts?: RuleConflict[]
  errors?: RuleConflict[]
  warnings?: RuleConflict[]
  hasExactConflict?: boolean
}
export type RuleHistoryEvent = {
  id: string
  event?: string
  actor?: { displayName?: string | null; email?: string | null } | null
  before?: Record<string, unknown> | null
  after?: Record<string, unknown> | null
  createdAt?: string | null
}
export type AuthorableShopResult = {
  canCreateGlobal: boolean
  items: Array<{ id: string; name?: string; code?: string }>
}

const rulePaths: Record<MappingRuleType, string> = {
  skuNormalize: 'sku-normalize-rules',
  skuConfig: 'sku-config-rules',
  semanticRules: 'semantic-rules',
  valueAliases: 'value-aliases',
  vendorRouting: 'vendor-routing-rules',
}
const unwrap = unwrapResponse
const compact = compactParams

export async function getMappingWorkbench(params: MappingContextParams = {}, signal?: AbortSignal) {
  return unwrap<MappingWorkbench>(
    await apiClient.get('/api/mapping/config-workbench', { params: compact(params), signal }),
  )
}
export async function getMappingSummary(params: MappingContextParams = {}, signal?: AbortSignal) {
  return unwrap<MappingSummary>(
    await apiClient.get('/api/mapping/summary', { params: compact(params), signal }),
  )
}
export async function listAuthorableShops() {
  return unwrap<AuthorableShopResult>(await apiClient.get('/api/mapping/authorable-shops'))
}
export async function listUnmatchedItems(params: UnmatchedParams = {}, signal?: AbortSignal) {
  return unwrap<Paginated<UnmatchedMappingItem>>(
    await apiClient.get('/api/mapping/order-items/unmatched', {
      params: compact(params),
      ...(signal ? { signal } : {}),
    }),
  )
}
export async function previewOrderItem(orderItemId: string) {
  return unwrap<MappingPreview>(
    await apiClient.post(`/api/mapping/order-items/${orderItemId}/preview`),
  )
}
export async function resolveOrderItem(orderItemId: string) {
  return unwrap<MappingPreviewOrPlan>(
    await apiClient.post(`/api/mapping/order-items/${orderItemId}/resolve`),
  )
}
export async function recheckOrderItem(orderItemId: string) {
  return unwrap<MappingPreviewOrPlan>(
    await apiClient.post(`/api/mapping/order-items/${orderItemId}/recheck`),
  )
}
export async function recheckUnmatched(input: RecheckBatchInput) {
  return trackActivity({
    kind: 'batch',
    title: i18n.t('activity.batchMappingRecheck'),
    routeTo: '/portal/mapping',
    doneDetail: (res) =>
      i18n.t('activity.progressItems', { done: res.resolved, total: res.checked }),
    run: async () =>
      unwrap<RecheckBatchResult>(
        await apiClient.post('/api/mapping/recheck-unmatched', input, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
}
export async function searchVendorCandidates(
  orderItemId: string,
  input: CandidateSearchInput,
  signal?: AbortSignal,
) {
  const endpoint = `/api/mapping/order-items/${orderItemId}/vendor-candidates/search`
  const data = compact(input)
  const response = await (signal
    ? apiClient.post(endpoint, data, { signal })
    : apiClient.post(endpoint, data))
  return unwrap<CandidateResult>(response)
}
export async function searchMappingVendors(params: { q?: string; limit?: number } = {}) {
  return unwrap<{ items: MappingVendor[]; hasMore: boolean }>(
    await apiClient.get('/api/mapping/vendors', { params: compact(params) }),
  )
}
export async function listMappingVendorProducts(
  vendorId: string,
  params: {
    productTypeGroupId?: string
    includeDifferentProductType?: boolean
  },
) {
  return unwrap<MappingVendorProduct[]>(
    await apiClient.get(`/api/mapping/vendors/${vendorId}/products`, { params }),
  )
}
export async function searchMappingProducts(
  params: { q?: string; page?: number; limit?: number } = {},
) {
  return unwrap<Paginated<MappingVendorProduct>>(
    await apiClient.get('/api/mapping/vendor-products', { params: compact(params) }),
  )
}
export async function getMappingVendorProductOptions(
  productId: string,
  params: {
    scope?: 'dimensions' | 'selection'
    size?: string
    color?: string
    countryCode?: string
    shippingService?: string
    orderedAt?: string
  } = {},
) {
  return unwrap<MappingVendorProductOptions>(
    await apiClient.get(`/api/mapping/vendor-products/${productId}/options`, {
      params: compact(params),
    }),
  )
}
export async function selectFulfillmentCandidate(orderItemId: string, input: CandidateSelection) {
  type SelectionResult = FulfillmentPlan & { backgroundSyncPending?: true }
  type SelectionJob = OrderRecheckJob<SelectionResult> & { type: 'MANUAL_VENDOR_SELECTION' }
  const result = unwrap<SelectionResult | SelectionJob>(
    await apiClient.post(`/api/mapping/order-items/${orderItemId}/select`, input, {
      headers: { Prefer: 'respond-async' },
      params: { waitForSave: true },
    }),
  )
  return 'type' in result
    ? waitForOrderRecheckJob(result, 1000, [0, 350, 700, 1050, 1400, 1750])
    : result
}
export async function listMappingRules(
  type: MappingRuleType,
  params: RuleListParams = {},
  signal?: AbortSignal,
) {
  return unwrap<Paginated<MappingRule>>(
    await apiClient.get(`/api/mapping/${rulePaths[type]}`, {
      params: compact(params),
      ...(signal ? { signal } : {}),
    }),
  )
}
export async function createMappingRule(type: MappingRuleType, input: MappingRuleInput) {
  return unwrap<MappingRule>(await apiClient.post(`/api/mapping/${rulePaths[type]}`, input))
}
export async function updateMappingRule(
  type: MappingRuleType,
  id: string,
  input: Partial<MappingRuleInput>,
) {
  const patch = { ...input }
  // Shop is part of the preview scope but immutable on an existing rule.
  delete patch.shopId
  return unwrap<MappingRule>(await apiClient.patch(`/api/mapping/${rulePaths[type]}/${id}`, patch))
}
export async function previewSellerMappingActivation(id: string) {
  return unwrap<SellerMappingActivationPreview>(
    await apiClient.post(
      `/api/mapping/${rulePaths.skuNormalize}/${id}/activation-preview`,
      {},
      { timeout: 120_000 },
    ),
  )
}
export async function activateSellerMapping(id: string, previewId: string) {
  return unwrap<MappingRule>(
    await apiClient.post(`/api/mapping/${rulePaths.skuNormalize}/${id}/activate`, { previewId }),
  )
}
export async function getSellerMappingBackfill(id: string, signal?: AbortSignal) {
  return unwrap<SellerMappingBackfill | null>(
    await apiClient.get(`/api/mapping/${rulePaths.skuNormalize}/${id}/backfill`, { signal }),
  )
}
export async function previewMappingRule(input: RulePreviewInput) {
  return unwrap<RulePreviewResult>(await apiClient.post('/api/mapping/rule-preview', input))
}
export async function findMappingRuleConflicts(input: RuleConflictInput) {
  return unwrap<RuleConflictResult>(await apiClient.post('/api/mapping/rule-conflicts', input))
}
export async function listMappingRuleHistory(type: MappingRuleType, id: string) {
  return unwrap<{ items: RuleHistoryEvent[] }>(
    await apiClient.get(`/api/mapping/${type}/${id}/history`),
  ).items
}
