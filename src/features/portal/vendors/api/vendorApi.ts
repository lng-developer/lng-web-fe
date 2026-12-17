import { Paginated } from '@/server/type'
import { TRANSFER_TIMEOUT_MS, trackActivity } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import type { PrintMethod } from '@/shared/constants/printMethods'
import i18n from '@/shared/i18n/i18n'

export type RecordStatus = 'ACTIVE' | 'INACTIVE'
export type VendorFulfillmentType = 'FBM' | 'FBA' | 'POD' | 'DROPSHIP' | 'CUSTOM'
export type VendorIntegrationAuthType = 'API_KEY' | 'ACCESS_REFRESH' | 'LOGIN_PASSWORD'
export type VendorIntegrationStatus = 'CONNECTED' | 'DISCONNECTED'
export type VendorIntegrationMode = 'MANUAL' | 'GENERIC_API' | 'NATIVE'

export type Vendor = {
  id: string
  code: string
  name: string
  providerKey: string | null
  fulfillmentType: VendorFulfillmentType | null
  unitSurchargeAmount?: number | null
  status: RecordStatus
  metadata?: Record<string, unknown>
}

export type VendorProduct = {
  id: string
  vendor: Pick<Vendor, 'code' | 'id' | 'name' | 'providerKey' | 'fulfillmentType' | 'status'> | null
  productTypeGroup: { id: string; code?: string; name?: string; status?: RecordStatus } | null
  code: string
  name: string
  externalProductId: string | null
  mangoteeProductionLineId?: string | null
  imageUrl: string | null
  productUrl: string | null
  designTemplateUrl: string | null
  minProductionDays: number | null
  maxProductionDays: number | null
  baseCostAmount?: number
  unitSurchargeAmount?: number | null
  currency?: string
  costCenterCount: number
  status: RecordStatus
  metadata?: Record<string, unknown>
}

export type ShippingCost = { economyAmount?: number; additionalAmount?: number }
export type VendorShippingRate = Required<ShippingCost> & { countryCode: string; method: string }
export type AdditionalCosts = {
  embroideryAmount?: number
  twoSidedPrintAmount?: number
  twoPositionPrintAmount?: number
}

export type VendorCostCenter = {
  stock?: number | null
  priceMissing?: boolean
  id: string
  vendorProductId: string
  code: string
  name: string
  sku: string | null
  lngCode: string | null
  vendorSize: string | null
  vendorColor: string | null
  standardSize: string | null
  standardColor: string | null
  printMethod: PrintMethod | null
  attributes: Record<string, unknown>
  weight: number | null
  weightUnit: string | null
  width: number | null
  length: number | null
  height: number | null
  dimensionUnit: string | null
  baseCostAmount?: number
  unitSurchargeAmount?: number | null
  currency?: string
  domesticShipping: ShippingCost
  internationalShipping: ShippingCost
  priorityShipping: ShippingCost
  shippingRates?: VendorShippingRate[]
  facilityName?: string | null
  importTaxAmount?: number
  printSurcharges?: { name: string; amounts: number[] }[]
  additionalCosts: AdditionalCosts
  status: RecordStatus
  metadata?: Record<string, unknown>
}

export type VendorIntegrationConfig = {
  id: string
  vendorId: string
  mode?: VendorIntegrationMode
  adapterKey?: string | null
  providerKey: string | null
  baseUrl: string | null
  orderEndpointUrl?: string | null
  trackingEndpointUrl?: string | null
  pushOrderEndpointUrl?: string | null
  authType: VendorIntegrationAuthType | null
  status: VendorIntegrationStatus
  expiresAt: string | null
  lastCheckedAt: string | null
  lastError: string | null
  accessTokenConfigured: boolean
  refreshTokenConfigured: boolean
  usernameConfigured: boolean
  passwordConfigured: boolean
  apiKeyConfigured?: boolean
  apiSecretConfigured?: boolean
  metadata: Record<string, unknown>
}

export type LenfulOrder = {
  id: string
  orderNumber: string
  shortId: string | null
  status: string | null
  paymentStatus: string | null
  currency: string | null
  totalItems: number | null
  totalPrice: number | null
  createdAt: string | null
  shippingMethod: { name: string | null; description: string | null; price: number | null } | null
  items: Array<{
    id: string
    productId: string | null
    productName: string | null
    quantity: number | null
    fulfillment: string | null
    status: string | null
    variant: { id: string | null; name: string | null; sku: string | null } | null
  }>
}

export type VendorMigrationReviewItem = {
  id: string
  vendorCode: string | null
  vendorName: string | null
  code: string
  name: string
  externalProductId: string | null
  imageUrl: string | null
  variantCount: number
}
export type VendorMigrationReview = Paginated<VendorMigrationReviewItem> & {
  summary: { pending: number; ready: number; orphaned: number }
}

export type VendorListParams = {
  page?: number
  limit?: number
  q?: string
  status?: RecordStatus
  providerKey?: string
  fulfillmentType?: VendorFulfillmentType
}
export type ProductListParams = VendorListParams & {
  vendorId?: string
  productTypeGroupId?: string
}
export type CostCenterListParams = VendorListParams & { freshStock?: boolean }

export type VendorInput = {
  code: string
  name: string
  providerKey?: string | null
  fulfillmentType: VendorFulfillmentType
  unitSurchargeAmount?: number | null
  status?: RecordStatus
  metadata?: Record<string, unknown>
}
export type VendorUpdateInput = Omit<Partial<VendorInput>, 'code'>
export type VendorProductInput = {
  vendorId: string
  productTypeGroupId: string
  code: string
  name: string
  externalProductId?: string | null
  mangoteeProductionLineId?: string | null
  imageUrl?: string | null
  productUrl?: string | null
  designTemplateUrl?: string | null
  minProductionDays?: number | null
  maxProductionDays?: number | null
  baseCostAmount?: number
  unitSurchargeAmount?: number | null
  currency?: string
  status?: RecordStatus
  metadata?: Record<string, unknown>
}
export type VendorProductUpdateInput = Omit<Partial<VendorProductInput>, 'code' | 'vendorId'>
export type VendorCostCenterInput = Omit<Partial<VendorCostCenter>, 'id' | 'vendorProductId'> & {
  code: string
  name: string
}
export type VendorCostCenterUpdateInput = Omit<Partial<VendorCostCenterInput>, 'code'> & {
  costRate?: {
    effectiveFrom: string
    baseCostAmount?: number
    unitSurchargeAmount?: number | null
    currency?: string
    domesticShipping?: ShippingCost
    internationalShipping?: ShippingCost
    priorityShipping?: ShippingCost
    importTaxAmount?: number
    additionalCosts?: AdditionalCosts
  }
}
export type VendorImportRow = Record<string, string>
export type VendorProductImportPayload = {
  vendorId: string
  rows: VendorImportRow[]
  dryRun?: boolean
}
export type VendorCostCenterImportPayload = {
  rows: Array<Record<string, unknown>>
  dryRun?: boolean
}
export type VendorImportSummary = {
  total: number
  created: number
  failed: string[]
}
export type VendorTemplateImportPayload = {
  vendors: VendorImportRow[]
  vendorProducts: VendorImportRow[]
  vendorCostCenters: VendorImportRow[]
  dryRun: boolean
}
export type VendorTemplateImportSummary = {
  dryRun: boolean
  valid: boolean
  counts: { vendors: number; vendorProducts: number; vendorCostCenters: number }
  created: { vendors: number; vendorProducts: number; vendorCostCenters: number }
  updated: { vendors: number; vendorProducts: number; vendorCostCenters: number }
  skipped: { vendors: number; vendorProducts: number; vendorCostCenters: number }
  errors: Array<{ type?: string; message?: string; [key: string]: unknown }>
}
export type VendorIntegrationConfigInput = {
  mode?: VendorIntegrationMode
  adapterKey?: string | null
  providerKey: string
  baseUrl: string
  orderEndpointUrl?: string | null
  trackingEndpointUrl?: string | null
  pushOrderEndpointUrl?: string | null
  authType: VendorIntegrationAuthType
  accessToken?: string
  refreshToken?: string
  username?: string
  password?: string
  apiKey?: string
  apiSecret?: string
  expiresAt?: string | null
  status?: VendorIntegrationStatus
  metadata?: Record<string, unknown>
}

const unwrap = unwrapResponse

async function importVendorProviderCatalog(
  vendorId: string,
  provider: string,
  slug: string,
  body: unknown,
) {
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.importVendorProvider', { provider }),
    detail: i18n.t('activity.processing'),
    run: async () =>
      unwrap<VendorUnifiedImportSummary>(
        await apiClient.post(`/api/vendors/${vendorId}/integration/${slug}/catalog/import`, body, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
}

function toListParams<T extends { q?: string }>({ q, ...params }: T) {
  const search = q?.trim()
  return { ...params, ...(search ? { q: search } : {}) }
}

export async function listVendors(params: VendorListParams = {}, signal?: AbortSignal) {
  return unwrap<Paginated<Vendor>>(
    await apiClient.get('/api/vendors', { params: toListParams(params), signal }),
  )
}

export async function getVendor(vendorId: string) {
  return unwrap<Vendor>(await apiClient.get(`/api/vendors/${vendorId}`))
}

export async function createVendor(input: VendorInput) {
  return unwrap<Vendor>(await apiClient.post('/api/vendors', input))
}

export async function updateVendor(vendorId: string, input: VendorUpdateInput) {
  return unwrap<Vendor>(await apiClient.patch(`/api/vendors/${vendorId}`, input))
}

export async function listVendorProducts(params: ProductListParams = {}) {
  return unwrap<Paginated<VendorProduct>>(
    await apiClient.get('/api/vendors/products', { params: toListParams(params) }),
  )
}

export async function getVendorProduct(productId: string) {
  return unwrap<VendorProduct>(await apiClient.get(`/api/vendors/products/${productId}`))
}

export async function syncVendorProduct(
  productId: string,
  options?: { usePaidSecondSide?: boolean; usePaidSleeveArea?: boolean },
) {
  return unwrap<{ total: number; matched: number; updated: number; missing: string[] }>(
    await apiClient.post(`/api/vendors/products/${productId}/sync`, options),
  )
}

export async function createVendorProduct(input: VendorProductInput) {
  return unwrap<VendorProduct>(await apiClient.post('/api/vendors/products', input))
}

export async function importVendorProducts(payload: VendorProductImportPayload) {
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.importVendorProducts'),
    detail: i18n.t('activity.processing'),
    run: async () =>
      unwrap<VendorImportSummary>(
        await apiClient.post('/api/vendors/products/import', payload, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
}

export async function importVendorTemplate(payload: VendorTemplateImportPayload) {
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.importVendorTemplate'),
    detail: i18n.t('activity.processing'),
    run: async () =>
      unwrap<VendorTemplateImportSummary>(
        await apiClient.post('/api/vendors/catalog-import', payload, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
}

export async function updateVendorProduct(productId: string, input: VendorProductUpdateInput) {
  return unwrap<VendorProduct>(await apiClient.patch(`/api/vendors/products/${productId}`, input))
}

export async function cloneVendorProduct(
  productId: string,
  input: { vendorId: string; code?: string; name?: string },
) {
  return unwrap<VendorProduct>(
    await apiClient.post(`/api/vendors/products/${productId}/clone`, input),
  )
}

export async function listVendorMigrationReview(
  params: { page?: number; limit?: number; q?: string; vendorId?: string } = {},
) {
  return unwrap<VendorMigrationReview>(
    await apiClient.get('/api/vendors/migration/review', { params: toListParams(params) }),
  )
}

export async function bulkAssignVendorMigrationProductTypeGroup(input: {
  productIds: string[]
  productTypeGroupId: string
}) {
  return unwrap<{ updated: number }>(
    await apiClient.patch('/api/vendors/migration/review/product-type-group', input),
  )
}

export async function listVendorCostCenters(
  productId: string,
  params: CostCenterListParams = {},
  signal?: AbortSignal,
) {
  return unwrap<Paginated<VendorCostCenter>>(
    await apiClient.get(`/api/vendors/products/${productId}/cost-centers`, {
      params: toListParams(params),
      ...(signal ? { signal } : {}),
    }),
  )
}

export async function createVendorCostCenter(productId: string, input: VendorCostCenterInput) {
  return unwrap<VendorCostCenter>(
    await apiClient.post(`/api/vendors/products/${productId}/cost-centers`, input),
  )
}

export async function importVendorCostCenters(
  productId: string,
  payload: VendorCostCenterImportPayload,
) {
  return trackActivity({
    kind: 'import',
    title: i18n.t('activity.importVendorCostCenters'),
    detail: i18n.t('activity.processing'),
    run: async () =>
      unwrap<VendorImportSummary>(
        await apiClient.post(`/api/vendors/products/${productId}/cost-centers/import`, payload, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
}

export async function updateVendorCostCenter(
  productId: string,
  costCenterId: string,
  input: VendorCostCenterUpdateInput,
) {
  return unwrap<VendorCostCenter>(
    await apiClient.patch(`/api/vendors/products/${productId}/cost-centers/${costCenterId}`, input),
  )
}

export async function cloneVendorCostCenter(productId: string, costCenterId: string) {
  return unwrap<VendorCostCenter>(
    await apiClient.post(`/api/vendors/products/${productId}/cost-centers/${costCenterId}/clone`),
  )
}

export async function getVendorIntegrationConfig(
  vendorId: string,
): Promise<VendorIntegrationConfig | null> {
  const config = unwrap<VendorIntegrationConfig & Record<string, unknown>>(
    await apiClient.get(`/api/vendors/${vendorId}/integration`),
  )
  if (!config) return null
  const {
    accessToken: ignoredAccessToken,
    password: ignoredPassword,
    refreshToken: ignoredRefreshToken,
    username: ignoredUsername,
    ...redacted
  } = config
  void ignoredAccessToken
  void ignoredPassword
  void ignoredRefreshToken
  void ignoredUsername
  return redacted as VendorIntegrationConfig
}

export async function updateVendorIntegrationConfig(
  vendorId: string,
  input: VendorIntegrationConfigInput | { mode: 'MANUAL' },
) {
  return unwrap<VendorIntegrationConfig>(
    await apiClient.patch(`/api/vendors/${vendorId}/integration`, input),
  )
}

export async function deleteVendorIntegrationConfig(vendorId: string) {
  return unwrap<{ deleted: boolean }>(
    await apiClient.delete(`/api/vendors/${vendorId}/integration`),
  )
}

export async function testVendorIntegrationConnection(vendorId: string) {
  return unwrap<VendorIntegrationConfig>(
    await apiClient.post(`/api/vendors/${vendorId}/integration/test-connection`),
  )
}

export async function getLenfulOrder(vendorId: string, orderNumber: string) {
  return unwrap<LenfulOrder>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/lenful/order`, {
      params: { orderNumber: orderNumber.trim() },
    }),
  )
}

export async function getBeefulOrder(vendorId: string, orderNumber: string) {
  return unwrap<{ orderNumber?: string; status?: string }>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/beeful/order`, {
      params: { orderNumber },
    }),
  )
}

export async function getLenfulTracking(vendorId: string, externalOrderId: string) {
  return unwrap<{ trackingNumber?: string; carrier?: string }>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/lenful/tracking`, {
      params: { externalOrderId },
    }),
  )
}

export async function getMangoteeProductionLines(vendorId: string) {
  return unwrap<{ items: { id: string; name: string; isActive: boolean }[] }>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/MANGOTEE/production-lines`),
  )
}

export async function fetchVendorCatalog(
  vendorId: string,
  provider: 'beeful' | 'lenful',
  q: string,
) {
  return unwrap<{ items: Record<string, unknown>[] }>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/${provider}/catalog`, {
      params: { q },
    }),
  )
}

export async function refreshVendorIntegrationCredential(
  vendorId: string,
  input: { providerKey: string },
) {
  return unwrap<
    Pick<VendorIntegrationConfig, 'authType' | 'baseUrl' | 'expiresAt' | 'providerKey' | 'status'>
  >(await apiClient.post(`/api/vendors/${vendorId}/integration/refresh`, input))
}

export type VendorUnifiedImportSummary = {
  total: number
  created: number
  createdProducts: number
  updatedProducts: number
  createdCostCenters: number
  updatedCostCenters: number
  failed: string[]
}

export type MerchizeCatalogVariant = {
  _id?: string
  sku: string
  attributes?: Array<{ name?: string; type?: string; value_text?: string; value?: string }>
  tiers?: Array<{ name: string; price: number }>
  shipping_prices?: Array<{
    to_zone: string
    first_item?: number
    first_item_price?: number
    additional_item?: number
    additional_item_price?: number
  }>
}

export type MerchizeCatalogProduct = {
  _id?: string
  sku: string
  title: string
  printing_methods?: string[]
  fulfillment_location?: { name?: string; code?: string }
  mockup_and_templates_link?: string
  variants?: MerchizeCatalogVariant[]
}

export type MerchizeCatalogResponse = {
  items: MerchizeCatalogProduct[]
  pagination: {
    page: number
    limit: number
    total: number
  }
}

export async function fetchMerchizeCatalog(
  vendorId: string,
  query: { q?: string; page?: number; limit?: number },
) {
  return unwrap<MerchizeCatalogResponse>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/merchize/catalog`, {
      params: query,
    }),
  )
}

export async function importMerchizeCatalogProducts(
  vendorId: string,
  payload: { products: MerchizeCatalogProduct[]; tierName?: string },
) {
  return importVendorProviderCatalog(vendorId, 'Merchize', 'merchize', payload)
}

export type MangoteeCatalogVariant = {
  id: string
  product_id?: string
  name?: string
  sku: string
  color?: string
  size?: string
  price?: number
  is_available?: boolean
  stock_quantity?: number
  attributes?: {
    tier?: string
    print_areas?: string[]
    [key: string]: unknown
  }
}

export type MangoteeCatalogProduct = {
  id: string
  imageUrl?: string | null
  sku?: string
  name: string
  title?: string
  catalog_name?: string
  base_price?: number | string
  currency?: string
  is_active?: boolean
  images?: string[]
  attributes?: Record<string, unknown>
  variants?: MangoteeCatalogVariant[]
  variations?: MangoteeCatalogVariant[]
}

export type MangoteeCatalogResponse = {
  items: MangoteeCatalogProduct[]
  pagination: {
    page: number
    limit: number
    total: number
    pages?: number
  }
}

export async function fetchMangoteeCatalog(
  vendorId: string,
  query: { q?: string; page?: number; limit?: number },
) {
  return unwrap<MangoteeCatalogResponse>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/mangotee/catalog`, {
      params: query,
    }),
  )
}

export async function importMangoteeCatalogProducts(
  vendorId: string,
  payload: { products: MangoteeCatalogProduct[] },
) {
  return importVendorProviderCatalog(vendorId, 'Mangotee', 'mangotee', payload)
}

export type BeefulProduct = {
  id: string
  name: string
  brand: string | null
  inStock: number
  total: number
}

export async function fetchBeefulProducts(vendorId: string, signal?: AbortSignal) {
  return unwrap<{ items: BeefulProduct[] }>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/beeful/products`, { signal }),
  )
}

export async function importBeefulCatalogProducts(vendorId: string, styles: string[]) {
  return importVendorProviderCatalog(vendorId, 'Beeful', 'beeful', { styles })
}

export async function fetchBurgerprintsCatalog(vendorId: string, page: number, q = '') {
  return unwrap<MangoteeCatalogResponse>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/burgerprints/catalog`, {
      params: { page, limit: DEFAULT_PAGE_SIZE, q },
    }),
  )
}

export async function importBurgerprintsCatalogProducts(
  vendorId: string,
  products: MangoteeCatalogProduct[],
) {
  return importVendorProviderCatalog(vendorId, 'BurgerPrints', 'burgerprints', { products })
}

export async function fetchTwinklprintCatalog(vendorId: string, page: number, q = '') {
  return unwrap<MangoteeCatalogResponse>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/twinklprint/catalog`, {
      params: { page, limit: DEFAULT_PAGE_SIZE, q },
    }),
  )
}

export async function importTwinklprintCatalogProducts(
  vendorId: string,
  products: MangoteeCatalogProduct[],
) {
  return importVendorProviderCatalog(vendorId, 'Twinklprint', 'twinklprint', {
    products: products.map(({ id, name }) => ({ id, name })),
  })
}

export type PrintwayCatalogVariantLocation = {
  name?: string
  code?: string
  made_in_location?: string
  product_location?: string[]
  base_cost?: number
  tier_cost?: number
}

export type PrintwayCatalogVariant = {
  variant_id: string
  variant_title: string
  item_sku?: string
  availability?: string
  attributes?: Array<{ name: string; value: string; hexColor?: string | null }>
  locations?: PrintwayCatalogVariantLocation[]
}

export type PrintwayCatalogProduct = {
  _id?: string
  code: string
  product_name: string
  mockup_url?: string
  template_mockup_url?: string | null
  categories?: Array<{ name: string; slug?: string }>
  variants?: PrintwayCatalogVariant[]
}

export type PrintwayCatalogResponse = {
  items: PrintwayCatalogProduct[]
  pagination: {
    page: number
    limit: number
    total: number
    pages?: number
  }
}

export async function fetchPrintwayCatalog(
  vendorId: string,
  query: { q?: string; page?: number; limit?: number },
) {
  return unwrap<PrintwayCatalogResponse>(
    await apiClient.get(`/api/vendors/${vendorId}/integration/printway/catalog`, {
      params: query,
    }),
  )
}

export async function importPrintwayCatalogProducts(
  vendorId: string,
  payload: {
    products: PrintwayCatalogProduct[]
    tierName?: string
    preferredLocation?: string
    fetchShipping?: boolean
  },
) {
  return importVendorProviderCatalog(vendorId, 'Printway', 'printway', payload)
}
