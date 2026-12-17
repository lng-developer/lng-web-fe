import { ApiError, apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'

const base = '/api/hr/integrations/sql-attendance/device-control'
type SyncDateRange = { fromDate: string; toDate: string }

export type DeviceControl = {
  enabled: boolean
  time: string
  online: boolean
  lastSeenAt: string | null
  job: {
    id: string
    type: 'MANUAL' | 'SCHEDULED'
    fromDate: string
    toDate: string
    status: 'PENDING' | 'RUNNING'
    retryAt: string | null
  } | null
  lastResult: {
    status: 'SUCCESS' | 'FAILED'
    fromDate: string
    toDate: string
    count: number
    finishedAt: string
    errorCode: string | null
    failures?: { employeeCode: string; reason: string }[]
  } | null
}
export const getDeviceControl = async (signal?: AbortSignal) =>
  unwrapResponse<DeviceControl>(await apiClient.get(base, { signal }))
export const updateDeviceSchedule = async (input: { enabled: boolean; time: string }) =>
  unwrapResponse<DeviceControl>(await apiClient.put(`${base}/schedule`, input))
export const cancelDeviceSync = async (id: string) =>
  unwrapResponse<DeviceControl>(await apiClient.post(`${base}/cancel`, { id }))

export function canReplacePendingDeviceSync(
  job: NonNullable<DeviceControl['job']>,
  range: SyncDateRange,
) {
  const includesQueuedRange = range.fromDate <= job.fromDate && range.toDate >= job.toDate
  const expandsQueuedRange = range.fromDate < job.fromDate || range.toDate > job.toDate

  return (
    job.type === 'MANUAL' &&
    job.status === 'PENDING' &&
    includesQueuedRange &&
    (expandsQueuedRange || Boolean(job.retryAt))
  )
}

export async function requestDeviceSync(input: SyncDateRange) {
  try {
    return unwrapResponse<DeviceControl>(await apiClient.post(`${base}/runs`, input))
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 409 || error.code !== 'CONFLICT_ERROR') {
      throw error
    }

    // Servers with a single active slot require replacing the pending request before resubmitting.
    const { job } = await getDeviceControl()
    if (!job || !canReplacePendingDeviceSync(job, input)) {
      throw error
    }

    await cancelDeviceSync(job.id)
    return unwrapResponse<DeviceControl>(await apiClient.post(`${base}/runs`, input))
  }
}
