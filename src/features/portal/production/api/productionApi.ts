import type { BatchSearch } from '@/shared/ui'
import { TRANSFER_TIMEOUT_MS, downloadExportBlob, trackActivity } from '@/shared/activity'
import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'
import { uploadMultipartAsset } from '@/shared/media'
import { getUploadPolicy } from '@/shared/media/mediaApi'
import { validateScaledOutputFile } from '../utils/productionFeedback'

const unwrap = unwrapResponse

export type ProductionStatus =
  | 'BLOCKED'
  | 'NEED_SCALE'
  | 'QC_PENDING'
  | 'QC_REJECTED'
  | 'READY_TO_SEND_VENDOR'
  | 'SENT_TO_VENDOR'
  | 'CANCELLED'
export type QcStatus = 'NOT_READY' | 'PENDING' | 'PASSED' | 'REJECTED'
export type CsStatus = 'UNASSIGNED' | 'ASSIGNED' | 'IN_PROGRESS' | 'DONE'
export type FileCheck = {
  id: string
  slotKey: string
  slotLabel: string | null
  sourceType?: string | null
  required: boolean
  outputRequired?: boolean
  inputAssetDownloadUrl: string | null
  inputImageName?: string | null
  outputAssetDownloadUrl: string | null
  outputAssetId?: string | null
  outputWorkerId?: string | null
  outputStatus: string
  scaleStatus?: string | null
  qcStatus: QcStatus
  note: string | null
}
export type ProductionUser = { id: string; fullName: string | null; employeeCode: string | null }
export type ProductionScaleContext = {
  use?: {
    psdTemplate?: { assetDownloadUrl?: string | null; status?: string | null }
    listing?: {
      salesChannelCode?: string | null
      sku?: string | null
      asin?: string | null
      etsyListingId?: string | null
      psdStatus?: string | null
      previewAssetDownloadUrl?: string | null
      scaleDifficulty?: { level?: string | null; reason?: string | null } | null
    }
  }
}
export type ProductionCustomizationImage = {
  assetId?: string | null
  filename?: string | null
  imageName?: string | null
  buyerFilename?: string | null
  label?: string | null
}
export type ProductionCustomization = {
  customerInputs?: (Record<string, unknown> & { images?: ProductionCustomizationImage[] }) | null
  imageAssets?: Array<{
    assetId?: string | null
    assetDownloadUrl?: string | null
    filename?: string | null
    mimeType?: string | null
  }> | null
}
export type ProductionTask = {
  detailProjection?: 'summary' | 'qc-summary'
  salesChannelCode?: string | null
  marketplaceCode?: string | null
  designType?: 'NORMAL' | 'CUSTOM_IMAGE' | null
  designTypeSource?: 'AUTO' | 'MANUAL' | 'LISTING' | null
  id: string
  status: ProductionStatus
  productionStatus?: ProductionStatus
  qcStatus: QcStatus
  blockers?: string[]
  assignedDesignUserId: string | null
  assignedDesigner?: ProductionUser
  csAssigneeId?: string | null
  csAssignee?: ProductionUser
  csStatus?: CsStatus
  csNote?: string | null
  designNote?: string | null
  mainListingImageUrl?: string | null
  amazonCustomizationPreviewUrl?: string | null
  productImageUrl?: string | null
  orderDate?: string | null
  shipByDate?: string | null
  readyAt?: string | null
  updatedAt: string
  orderItem?: {
    externalOrderId?: string | null
    externalItemId?: string | null
    externalListingId?: string | null
    salesChannelCode?: string | null
    marketplaceCode?: string | null
    asin?: string | null
    etsyListingId?: string | null
    variantRaw?: string | null
    sourceSku?: string | null
    sku?: string | null
    title?: string | null
  }
  listing?: {
    salesChannelCode?: string | null
    asin?: string | null
    etsyListingId?: string | null
    previewAssetDownloadUrl?: string | null
    psdTemplateAssetId?: string | null
  } | null
  order?: { id?: string | null }
  seller?: { name?: string | null; employeeCode?: string | null; avatarUrl?: string | null } | null
  shop?: { id?: string | null; name?: string | null }
  shopId?: string | null
  shopName?: string | null
  createdAt?: string
  fileChecks?: FileCheck[]
  qcPreviewFileChecks?: FileCheck[]
  vendorSubmission?: { id: string; status: string; failureReason?: string | null }
  scaleContext?: ProductionScaleContext
  customization?: ProductionCustomization | null
  asinType?: string | null
  asin_type?: string | null
  vendorProduct?: {
    id?: string | null
    code?: string | null
    name?: string | null
    vendor?: string | { name?: string | null } | null
  } | null
  vendorCostCenter?: {
    id?: string | null
    code?: string | null
    name?: string | null
    standardSize?: string | null
    standardColor?: string | null
    printMethod?: string | null
    facilityName?: string | null
  } | null
  fulfillQty?: number | null
}
export type ProductionList = {
  batchMatched?: string[]
  items: ProductionTask[]
  total: number
  page: number
  limit: number
}
export type ProductionSummary = Record<string, number>
export type ProductionFileFilters = {
  fileOutput?: 'PRESENT' | 'MISSING'
  outputFilename?: string
  fileQcStatus?: QcStatus
}
export type ProductionParams = ProductionFileFilters & {
  projection?: 'table'
  sort?: 'urgency'

  designType?: 'NORMAL' | 'CUSTOM_IMAGE' | 'UNCLASSIFIED'
  unassigned?: boolean
  csUnassigned?: boolean
  csAssigneeId?: string
  assignedDesignUserId?: string
  page: number
  limit: number
  view?: 'SCALE' | 'QC'
  batchSearch?: BatchSearch
  search?: string
  salesChannelCode?: 'AMAZON' | 'ETSY'
  psdReadyOnly?: boolean
  dateFrom?: string
  dateTo?: string
  status?: ProductionStatus
  scaleDifficultyLevel?: 'NORMAL' | 'HARD' | 'SPECIAL'
  qcStatus?: QcStatus
  shopId?: string
}
export type FileDecision = { fileCheckId: string; decision: 'PASSED' | 'REJECTED'; note?: string }
export type ManualScaledOutput = {
  file: File
  slotKey: string
  slotLabel?: string
}
export type ProductionAssignee = {
  id: string
  fullName: string | null
  employeeCode: string | null
}

const basePath = '/api/production'

function normalizeProductionTask(task: ProductionTask) {
  return {
    ...task,
    status: task.status ?? task.productionStatus!,
    shop: task.shop ?? (task.shopName ? { id: task.shopId, name: task.shopName } : undefined),
    updatedAt: task.updatedAt ?? task.createdAt!,
    qcPreviewFileChecks: task.qcPreviewFileChecks?.map((check) => ({
      ...check,
      required: check.required ?? Boolean(check.outputRequired),
    })),
  }
}

export const listProductionTasks = async (params: ProductionParams, signal?: AbortSignal) => {
  const result = unwrap<ProductionList>(
    await apiClient.get(`${basePath}/tasks`, { params, signal }),
  )
  return {
    ...result,
    items: result.items.map(normalizeProductionTask),
  }
}
export const summarizeProductionTasks = async (
  params: Omit<ProductionParams, 'page' | 'limit'>,
  signal?: AbortSignal,
) => {
  const result = unwrap<ProductionSummary>(
    await apiClient.get(`${basePath}/tasks/summary`, { params, signal }),
  )
  return { ...result, ready: result.ready ?? result.readyToSendVendor ?? 0 } as ProductionSummary
}
export const summarizeProductionQueueCounts = async (
  params: Omit<ProductionParams, 'page' | 'limit'>,
  signal?: AbortSignal,
) =>
  unwrap<ProductionSummary>(
    await apiClient.get(`${basePath}/tasks/queue-summary`, { params, signal }),
  )
export const getProductionTask = async (
  id: string,
  signal?: AbortSignal,
  projection?: ProductionTask['detailProjection'],
) => {
  const task = unwrap<ProductionTask>(
    await apiClient.get(`${basePath}/tasks/${id}`, {
      signal,
      ...(projection && { params: { projection } }),
    }),
  )
  return projection ? normalizeProductionTask(task) : task
}
export const claimProductionTask = async (id: string) =>
  unwrap<ProductionTask>(await apiClient.patch(`${basePath}/tasks/${id}/claim`))
export const listScaleAssignees = async (params: { search?: string; limit?: number } = {}) =>
  unwrap<{ items: ProductionAssignee[] }>(
    await apiClient.get(`${basePath}/tasks/scale-assignees`, { params }),
  )
export const listCsAssignees = async (params: { search?: string; limit?: number } = {}) =>
  unwrap<{ items: ProductionAssignee[] }>(
    await apiClient.get(`${basePath}/tasks/cs-assignees`, { params }),
  )
export const assignProductionTask = async (
  id: string,
  assignedDesignUserId: string,
  designNote?: string,
) =>
  unwrap<ProductionTask>(
    await apiClient.patch(`${basePath}/tasks/${id}/assign`, { assignedDesignUserId, designNote }),
  )
export const assignCsTask = async (id: string, csAssigneeId: string | null, csNote?: string) =>
  unwrap<ProductionTask>(
    await apiClient.patch(`${basePath}/tasks/${id}/assign-cs`, { csAssigneeId, csNote }),
  )
export const updateProductionCsNote = async (id: string, csNote: string) =>
  unwrap<ProductionTask>(await apiClient.patch(`${basePath}/tasks/${id}/cs-note`, { csNote }))
export const updateProductionCsStatus = async (id: string, csStatus: CsStatus) =>
  unwrap<ProductionTask>(await apiClient.patch(`${basePath}/tasks/${id}/cs-status`, { csStatus }))
export const exportProductionQcTasks = (
  params: Omit<ProductionParams, 'page' | 'limit' | 'view'>,
) =>
  downloadExportBlob({
    path: `${basePath}/tasks/qc/export`,
    params,
    title: i18n.t('activity.exportProductionQc'),
    autoDownload: false,
  })
export const exportProductionTasksCsv = (params: ProductionParams) =>
  downloadExportBlob({
    path: `${basePath}/tasks/export.csv`,
    params: { ...params, page: 1, limit: 5000 },
    title: i18n.t('activity.exportProductionCsv'),
    autoDownload: false,
  })
export const bulkAssignProductionTasks = async (taskIds: string[], assignedDesignUserId: string) =>
  unwrap<{
    assigned: ProductionTask[]
    failed: { taskId: string; code: string; message: string }[]
  }>(await apiClient.patch(`${basePath}/tasks/bulk-assign`, { taskIds, assignedDesignUserId }))
export const bulkAssignCsTasks = async (taskIds: string[], csAssigneeId: string, csNote?: string) =>
  unwrap<{ assigned: ProductionTask[]; failed: unknown[] }>(
    await apiClient.patch(`${basePath}/tasks/bulk-assign-cs`, { taskIds, csAssigneeId, csNote }),
  )
export const submitScaleForQc = async (id: string) =>
  unwrap<ProductionTask>(await apiClient.patch(`${basePath}/tasks/${id}/submit-scale-qc`))
export const recheckPsdBlockedTasks = async (input: { shopId?: string; limit?: number } = {}) =>
  trackActivity({
    kind: 'batch',
    title: i18n.t('activity.batchProductionPsdRecheck'),
    run: async () =>
      unwrap<unknown>(
        await apiClient.post(`${basePath}/tasks/recheck-psd-blocked`, input, {
          timeout: TRANSFER_TIMEOUT_MS,
        }),
      ),
  })
export const updateDesignNote = async (id: string, designNote: string) =>
  unwrap<ProductionTask>(
    await apiClient.patch(`${basePath}/tasks/${id}/design-note`, { designNote }),
  )
export const submitProductionQc = async (id: string, fileDecisions: FileDecision[]) =>
  unwrap<ProductionTask>(await apiClient.patch(`${basePath}/tasks/${id}/qc`, { fileDecisions }))
export async function uploadScaledOutput(id: string, fileCheckId: string, file: File) {
  const asset = await uploadPrintReady(file)
  return unwrap<ProductionTask>(
    await apiClient.patch(
      `${basePath}/tasks/${id}/file-checks/${fileCheckId}/scaled-output-asset`,
      { mediaAssetId: asset.id },
    ),
  )
}

export async function uploadManualScaledOutput(id: string, input: ManualScaledOutput) {
  const asset = await uploadPrintReady(input.file)
  return unwrap<ProductionTask>(
    await apiClient.post(`${basePath}/tasks/${id}/file-checks/manual/scaled-output-asset`, {
      mediaAssetId: asset.id,
      slotKey: input.slotKey,
      slotLabel: input.slotLabel,
    }),
  )
}

async function uploadPrintReady(file: File) {
  const policy = await getUploadPolicy()
  const validation = validateScaledOutputFile(file, policy)
  if (!validation.valid) throw new Error(validation.errorDescription || validation.errorTitle)
  return uploadMultipartAsset(file, { assetPurpose: 'PRINT_READY' })
}

export const deleteFileCheck = async (taskId: string, fileCheckId: string) =>
  unwrap<ProductionTask>(
    await apiClient.delete(`${basePath}/tasks/${taskId}/file-checks/${fileCheckId}`),
  )
