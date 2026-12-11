import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'

const basePath = '/api/integration/listing-image-sync'
const unwrap = unwrapResponse
export type ImageJobAction = 'pause' | 'resume' | 'retry'
export type ImageJob = {
  id: string
  shopId: string
  agentId: string | null
  autoAssign?: boolean
  status: 'QUEUED' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'COMPLETED_WITH_ERRORS'
  total: number
  processed: number
  updated: number
  unchanged: number
  skipped: number
  failed: number
  createdAt: string
  updatedAt: string
  errorMessage: string | null
}
export type ImageJobItem = {
  id: string
  listingId: string
  asin: string
  marketplaceCode: string
  status: 'PENDING' | 'IN_PROGRESS' | 'SUCCEEDED' | 'UNCHANGED' | 'SKIPPED' | 'FAILED'
  startedAt: string | null
  completedAt: string | null
  errorCode: string | null
  errorMessage: string | null
}
export type ImageSchedule = {
  id: string
  shopId: string
  agentId: string
  enabled: boolean
  nextRunAt: string
  lastError: string | null
}
export async function listImageSchedules() {
  return unwrap<{ items: ImageSchedule[] }>(await apiClient.get(`${basePath}/schedules`))
}
export async function saveImageSchedule(agentId: string, enabled: boolean) {
  return unwrap<ImageSchedule>(await apiClient.put(`${basePath}/schedules/${agentId}`, { enabled }))
}
export async function listImageJobs(page = 1, limit = DEFAULT_PAGE_SIZE) {
  return unwrap<{ items: ImageJob[]; total: number; page: number; limit: number }>(
    await apiClient.get(`${basePath}/jobs`, { params: { page, limit } }),
  )
}
export async function getImageJobDetails(jobId: string, page: number, signal: AbortSignal) {
  return unwrap<{
    job: ImageJob
    items: ImageJobItem[]
    total: number
    page: number
    limit: number
  }>(
    await apiClient.get(`${basePath}/jobs/${jobId}`, {
      params: { page, limit: DEFAULT_PAGE_SIZE },
      signal,
    }),
  )
}
export async function createImageJob(input: { shopId: string; agentId: string }) {
  return unwrap<ImageJob>(await apiClient.post(`${basePath}/jobs`, input))
}
export async function actOnImageJob(jobId: string, action: ImageJobAction) {
  return unwrap<ImageJob>(await apiClient.post(`${basePath}/jobs/${jobId}/${action}`))
}
