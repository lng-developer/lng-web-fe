import { apiClient } from '@/shared/api'
import { unwrapResponse } from '@/shared/api/helpers'

const base = '/api/hr/integrations/sql-attendance/device-control'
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
export const requestDeviceSync = async (input: { fromDate: string; toDate: string }) =>
  unwrapResponse<DeviceControl>(await apiClient.post(`${base}/runs`, input))
export const cancelDeviceSync = async (id: string) =>
  unwrapResponse<DeviceControl>(await apiClient.post(`${base}/cancel`, { id }))
