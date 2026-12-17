import { downloadExportBlob } from '@/shared/activity'
import { apiClient, uploadApiClient } from '@/shared/api'
import { getDefaultCalendarRange, useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { compactParams, unwrapResponse } from '@/shared/api/helpers'
import { downloadCsv } from '@/shared/api/downloadCsv'
import i18n from '@/shared/i18n/i18n'
import { uploadMultipartAsset } from '@/shared/media'

export type DesignAsset = {
  id: string
  originalFilename: string | null
  mimeType: string | null
  size: number | null
  downloadUrl: string | null
}
export type DesignSubmission = {
  submittedBy?: string | null
  submittedByMe?: boolean
  id: string
  version: number
  status: string
  assets: DesignAsset[]
  submittedAt: string | null
  note: string | null
  rejectReason: string | null
  approvedAssetId: string | null
}
export const ASIN_TYPE_OPTIONS = [
  { label: 'Custom Image', value: 'Custom Image' },
  { label: 'Outline', value: 'Outline' },
  { label: 'Normal', value: 'Normal' },
  { label: 'First Sale', value: 'First Sale' },
  { label: 'POD Lovers', value: 'POD Lovers' },
  { label: 'Style', value: 'Style' },
  { label: 'Tool', value: 'Tool' },
  { label: 'Auto Fulfill', value: 'Auto Fulfill' },
  { label: 'Other', value: 'Other' },
] as const

export type DesignTaskPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
export type DesignTask = {
  scaleFileSummary?: {
    totalFileCount: number
    scaledFileCount: number
    pendingFileCount: number
  }
  id: string
  taskType: string
  status: string
  priority: DesignTaskPriority
  listing: {
    sku: string | null
    salesChannelCode?: 'AMAZON' | 'ETSY' | string | null
    asin?: string | null
    etsyListingId?: string | null
    title: string | null
    psdStatus: string | null
    productTypeName: string | null
    productImageUrl?: string | null
    productImageFallbackUrl?: string | null
    asinType?: string | null
    asin_type?: string | null
    seller?: { name?: string | null; employeeCode?: string | null } | null
  } | null
  listingVariantId: string | null
  targetScope?: 'LISTING' | 'LISTING_VARIANT'
  orderContext?: {
    orderId: string | null
    orderItemId: string | null
    requestedByAccountId: string | null
    requestNote: string | null
  } | null
  internalTemplate: { code: string | null; name: string | null } | null
  targetListingId: string | null
  assignedDesignerId: string | null
  assignedDesigner: {
    id: string
    fullName: string | null
    avatarUrl?: string | null
  } | null
  shop: { id: string; name: string | null } | null
  brief: string | null
  expectedOutputs: string[]
  referenceAssetCount: number
  latestSubmission: DesignSubmission | null
  approvedAssetId?: string | null
  thumbnailAsset?: DesignAsset | null
  submissions?: DesignSubmission[]
  rejectReason?: string | null
  title?: string | null
  description?: string | null
  note?: string | null
  referenceLink?: string | null
  productType?: string | null
  image?: string | null
  imageUrl?: string | null
  seller?: {
    id?: string | null
    fullName?: string | null
    name?: string | null
    employeeCode?: string | null
    avatarUrl?: string | null
  } | null
  requestedBy?: {
    id?: string | null
    fullName?: string | null
    employeeCode?: string | null
    avatarUrl?: string | null
  } | null
  asinType?: string | null
  asin_type?: string | null
  createdBy?: {
    id: string
    fullName?: string | null
    full_name?: string | null
    employeeCode?: string | null
    avatarUrl?: string | null
  } | null
  createdAt: string
  updatedAt: string
}

export type DesignTaskRow = Omit<
  DesignTask,
  | 'listingVariantId'
  | 'targetScope'
  | 'orderContext'
  | 'internalTemplate'
  | 'targetListingId'
  | 'expectedOutputs'
  | 'referenceAssetCount'
  | 'latestSubmission'
  | 'submissions'
  | 'rejectReason'
  | 'updatedAt'
> & {
  latestSubmission: Pick<
    DesignSubmission,
    'note' | 'assets' | 'approvedAssetId' | 'submittedBy' | 'submittedByMe'
  > | null
}

export function parseEmployeeCodeFromSku(sku?: string | null): string | null {
  const match = String(sku || '')
    .trim()
    .match(/^(J\d{3,})(?:[-_]|$)/i)
  return match ? match[1].toUpperCase() : null
}

export type TaskSellerIdentity = {
  name?: string | null
  employeeCode?: string | null
  avatarUrl?: string | null
}

export function getTaskSellerIdentity(task: DesignTask | DesignTaskRow): TaskSellerIdentity | null {
  const codeFromSku = parseEmployeeCodeFromSku(task.listing?.sku)
  const listingSeller = task.listing?.seller

  if (listingSeller) {
    if (!codeFromSku || !listingSeller.employeeCode || listingSeller.employeeCode === codeFromSku) {
      if (listingSeller.name || listingSeller.employeeCode) {
        return {
          name: listingSeller.name || null,
          employeeCode: listingSeller.employeeCode || codeFromSku || null,
          avatarUrl: task.seller?.avatarUrl || null,
        }
      }
    }
  }

  const isShopPlaceholder = Boolean(
    task.seller?.name &&
    task.shop?.name &&
    task.seller.name === task.shop.name &&
    !task.seller.fullName &&
    !task.seller.employeeCode,
  )

  if (!isShopPlaceholder && task.seller) {
    if (!codeFromSku || !task.seller.employeeCode || task.seller.employeeCode === codeFromSku) {
      const name = task.seller.fullName || task.seller.name || null
      const code = task.seller.employeeCode || codeFromSku || null
      if (name || code) {
        return {
          name,
          employeeCode: code,
          avatarUrl: task.seller.avatarUrl || null,
        }
      }
    }
  }

  if (codeFromSku) {
    return {
      name: null,
      employeeCode: codeFromSku,
      avatarUrl: null,
    }
  }

  if (task.requestedBy) {
    const name = task.requestedBy.fullName || null
    const code = task.requestedBy.employeeCode || null
    if (name || code) {
      return {
        name,
        employeeCode: code,
        avatarUrl: task.requestedBy.avatarUrl || null,
      }
    }
  }

  const createdByName =
    task.createdBy?.fullName || (task.createdBy as { full_name?: string })?.full_name || null
  if (createdByName) {
    return {
      name: createdByName,
      employeeCode: (task.createdBy as { employeeCode?: string | null })?.employeeCode || null,
      avatarUrl: (task.createdBy as { avatarUrl?: string | null })?.avatarUrl || null,
    }
  }

  return null
}

export function formatTaskSeller(task: DesignTask | DesignTaskRow): string {
  const identity = getTaskSellerIdentity(task)
  if (identity) {
    if (identity.name && identity.employeeCode && identity.name !== identity.employeeCode) {
      return `${identity.name} (${identity.employeeCode})`
    }
    return identity.name || identity.employeeCode || '-'
  }
  return '-'
}
export type DesignListParams = {
  view?: 'table' | 'workbench'
  assignedDesignerId?: string
  sortBy?: 'urgency' | 'totalFileCount'
  sortOrder?: 'asc' | 'desc'

  page: number
  limit: number
  search?: string
  asin?: string
  requireAsin?: boolean
  etsyListingId?: string
  salesChannelCode?: 'AMAZON' | 'ETSY'
  status?: string
  taskType?: string
  priority?: DesignTaskPriority
  shopId?: string
  sellerId?: string
  dateFrom?: string
  dateTo?: string
  unassigned?: boolean
  asinType?: string
}
export type DesignAssignee = {
  id: string
  fullName?: string | null
  name?: string | null
  avatarUrl?: string | null
}
export type PsdFileListParams = {
  page: number
  limit: number
  search?: string
  role?: 'REFERENCE' | 'SUBMISSION' | 'APPROVED'
  designerId?: string
  submitterId?: string
  salesChannelCode?: 'AMAZON' | 'ETSY'
  taskStatus?: string
  dateFrom?: string
  dateTo?: string
  sortBy?: 'createdAt' | 'submittedAt'
  sortOrder?: 'asc' | 'desc'
}
export type PsdFileListItem = {
  rowKey: string
  linkedAt: string | null
  role: string
  asset: (DesignAsset & { createdAt?: string | null }) | null
  task: { id: string; taskType: string; status: string; title?: string | null }
  listing: {
    id: string
    code: string | null
    title: string | null
    salesChannelCode?: string | null
  }
  designer: { id: string | null; name: string | null }
  submission: {
    id: string | null
    version: number | null
    submittedAt: string | null
    submitter?: { id: string; name: string | null } | null
  }
}
export type DesignFileListParams = PsdFileListParams & {
  taskType?: CreateDesignTaskInput['taskType']
}
type DesignFileList = {
  batchMatched?: string[]
  items: PsdFileListItem[]
  total: number
  page: number
  limit: number
  byRole?: Partial<Record<NonNullable<PsdFileListParams['role']>, number>>
  submitters?: Array<{ id: string; name: string | null }>
}
export type DesignSummary = {
  total: number
  unassigned: number
  active: number
  byStatus: Record<string, number>
  byTaskType: Record<string, number>
}
export type CreateDesignTaskInput = {
  listingId?: string
  taskType: 'MOCKUP' | 'PNG_ASSET' | 'IDEA' | 'CLONE' | 'PSD_TEMPLATE'
  priority?: DesignTaskPriority
  title?: string
  description?: string
  referenceLink?: string
  productType?: string
  image?: string
  brief?: string
  note?: string
  referenceAssetIds?: string[]
  expectedOutputs?: Array<'PSD_TEMPLATE' | 'MOCKUP' | 'PNG_ASSET' | 'IDEA'>
  sourceListingId?: string
  sourceInternalTemplateId?: string
}
const compact = compactParams
const unwrap = unwrapResponse

type DesignTaskPage<T> = {
  batchMatched?: string[]
  items: T[]
  pagination: { total: number; page: number; limit: number }
}

export function listDesignTasks(
  params: DesignListParams & { view?: 'table' },
  signal?: AbortSignal,
): Promise<DesignTaskPage<DesignTask>>
export function listDesignTasks(
  params: DesignListParams,
  signal?: AbortSignal,
): Promise<DesignTaskPage<DesignTaskRow>>
export async function listDesignTasks(params: DesignListParams, signal?: AbortSignal) {
  return unwrap<DesignTaskPage<DesignTaskRow>>(
    await apiClient.get('/api/design/tasks', { params: compact(params), signal }),
  )
}
export const exportDesignTasksCsv = (params: DesignListParams) =>
  downloadExportBlob({
    path: '/api/design/tasks/export.csv',
    params: { ...params, page: 1, limit: 5000 },
    title: i18n.t('activity.exportDesignTasks'),
    autoDownload: false,
  })

export async function downloadPsdTasksXlsx(
  filters: Omit<DesignListParams, 'page' | 'limit' | 'view' | 'taskType'>,
) {
  await downloadExportBlob({
    path: '/api/design/tasks/psd-export.xlsx',
    params: filters,
    filename: `psd-tasks-${getDefaultCalendarRange(1, useReportTimeZone.getState().timeZone).dateTo}.xlsx`,
    title: i18n.t('activity.exportPsdTasks'),
    autoDownload: true,
  })
}

export const getDesignTask = async (id: string) =>
  unwrap<DesignTask>(await apiClient.get(`/api/design/tasks/${id}`))
export const listDesignAssignees = async () =>
  unwrap<{ items: DesignAssignee[] }>(await apiClient.get('/api/design/assignees', { params: {} }))
    .items
export const assignDesignTask = async (id: string, assignedDesignerId: string) =>
  unwrap<DesignTask>(
    await apiClient.patch(`/api/design/tasks/${id}/assign`, { assignedDesignerId }),
  )
export const updateDesignTaskPriority = async (id: string, priority: DesignTaskPriority) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}/priority`, { priority }))
export const bulkAssignDesignTasks = async (taskIds: string[], assignedDesignerId: string) =>
  unwrap<{
    assigned: DesignTask[]
    failed: Array<{ taskId: string; code: string; message: string }>
  }>(await apiClient.patch('/api/design/tasks/bulk-assign', { taskIds, assignedDesignerId }))
export const startDesignTask = async (id: string) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}/start`, {}))
export const uploadDesignAsset = async (
  file: File,
  options?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
): Promise<DesignAsset> => {
  const extension = file.name ? file.name.split('.').pop()?.toLowerCase() : ''
  if (extension === 'psd' || extension === 'zip' || extension === 'rar') {
    const asset = await uploadMultipartAsset(file, {
      assetPurpose: 'PSD_TEMPLATE',
      onProgress: options?.onProgress,
      signal: options?.signal,
    })
    return {
      id: asset.id,
      originalFilename: file.name || null,
      mimeType: file.type || 'image/vnd.adobe.photoshop',
      size: file.size || null,
      downloadUrl: `/api/media/assets/${asset.id}/download`,
    }
  }
  const body = new FormData()
  body.append('file', file)
  return unwrap<DesignAsset>(await uploadApiClient.post('/api/design/assets', body))
}
export const submitDesignTask = async (id: string, submittedAssetIds: string[], note?: string) =>
  unwrap<DesignTask>(
    await apiClient.patch(`/api/design/tasks/${id}/submit`, { submittedAssetIds, note }),
  )
export const approveDesignTask = async (id: string, approvedAssetId: string) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}/approve`, { approvedAssetId }))
export const rejectDesignTask = async (id: string, rejectReason: string) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}/reject`, { rejectReason }))
export const reopenDesignTask = async (id: string, reason: string) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}/reopen`, { reason }))
export const getDesignSummary = async (
  params: Omit<DesignListParams, 'page' | 'limit'>,
  signal?: AbortSignal,
) =>
  unwrap<DesignSummary>(
    await apiClient.get('/api/design/tasks/summary', {
      params: compact(params),
      ...(signal ? { signal } : {}),
    }),
  )
export const getDesignWorkload = async (params: Omit<DesignListParams, 'page' | 'limit'>) =>
  unwrap<{
    totals: { unassignedCount: number; activeCount: number }
    byDesigner: Array<{ assignedDesignerId: string; totalActive: number }>
  }>(await apiClient.get('/api/design/tasks/workload', { params: compact(params) }))
export const listPsdFiles = async (params: PsdFileListParams) =>
  unwrap<DesignFileList>(await apiClient.get('/api/design/psd-files', { params: compact(params) }))
export const listDesignFiles = async (params: DesignFileListParams, signal?: AbortSignal) =>
  unwrap<DesignFileList>(
    await apiClient.get('/api/design/files', { params: compact(params), signal }),
  )
export const downloadDesignFilesCsv = (filters: Omit<DesignFileListParams, 'page' | 'limit'>) =>
  downloadCsv(
    '/api/design/files/export.csv',
    filters,
    'design-files.csv',
    i18n.t('activity.exportDesignFiles'),
  )
export const createDesignTask = async (input: CreateDesignTaskInput) =>
  unwrap<DesignTask>(await apiClient.post('/api/design/tasks', input))
export const updateDesignTask = async (id: string, input: Partial<CreateDesignTaskInput>) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}`, input))
export const deleteDesignTask = async (id: string) =>
  unwrap<{ success: boolean }>(await apiClient.delete(`/api/design/tasks/${id}`))
export const listDesignSubmissions = async (taskId: string) =>
  unwrap<{ items: DesignSubmission[] }>(
    await apiClient.get(`/api/design/tasks/${taskId}/submissions`),
  ).items
export const cancelDesignTask = async (taskId: string, cancelReason: string) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${taskId}/cancel`, { cancelReason }))

export type DesignScoreLevel = 'STANDARD' | 'HARD'
export type DesignScoreStatus = 'ACTIVE' | 'VOIDED'
export type DesignSubmissionScore = {
  id: string
  taskId: string
  submissionId: string
  assetId: string
  designerId: string
  designerName: string | null
  designerTeam: string | null
  designerDepartment: string | null
  shopId: string | null
  shopName: string | null
  taskType: string
  priority: DesignTaskPriority
  basePoints: number
  finalPoints: number
  scoreLevel: DesignScoreLevel
  status: DesignScoreStatus
  scoredAt: string | null
  approvedAsset: { id: string; originalFilename: string | null; downloadUrl: string | null } | null
  overrideReason: string | null
  voidReason: string | null
  version: number
}
export type DesignScoreListParams = {
  page: number
  limit: number
  search?: string
  designerId?: string
  scoreLevel?: DesignScoreLevel
  scoreStatus?: DesignScoreStatus | 'ALL'
  dateFrom?: string
  dateTo?: string
  sortBy?: 'scoredAt' | 'finalPoints' | 'updatedAt'
  sortOrder?: 'asc' | 'desc'
}
export type DesignScoreSummary = {
  total: number
  totalPoints: number
  totalFiles: number
  byTaskType: Array<{ _id: string | null; totalPoints: number; totalFiles: number }>
  byDesigner: Array<{
    _id: string
    designerName: string | null
    totalPoints: number
    totalFiles: number
  }>
}

export const listDesignScores = async (params: DesignScoreListParams) =>
  unwrap<{ items: DesignSubmissionScore[]; total: number; page: number; limit: number }>(
    await apiClient.get('/api/design/submission-scores', { params: compact(params) }),
  )
export const getDesignScoreSummary = async (
  params: Omit<DesignScoreListParams, 'page' | 'limit' | 'sortBy' | 'sortOrder'>,
) =>
  unwrap<DesignScoreSummary>(
    await apiClient.get('/api/design/score-summary', { params: compact(params) }),
  )
export const overrideDesignScore = async (
  scoreId: string,
  input: { points: number; scoreLevel?: DesignScoreLevel; overrideReason: string },
) =>
  unwrap<DesignSubmissionScore>(
    await apiClient.patch(`/api/design/submission-scores/${scoreId}/override`, input),
  )
export const voidDesignScore = async (
  taskId: string,
  submissionId: string,
  assetId: string,
  voidReason: string,
) =>
  unwrap<DesignSubmissionScore>(
    await apiClient.patch(
      `/api/design/tasks/${taskId}/submissions/${submissionId}/assets/${assetId}/score/void`,
      { voidReason },
    ),
  )

export const replacePsdTaskAsset = async (id: string, approvedAssetId: string) =>
  unwrap<DesignTask>(await apiClient.patch(`/api/design/tasks/${id}/psd`, { approvedAssetId }))
