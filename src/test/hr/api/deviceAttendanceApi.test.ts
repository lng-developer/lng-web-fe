import { beforeEach, describe, expect, it, vi } from 'vitest'

import { requestDeviceSync, type DeviceControl } from '@/features/hr/api/deviceAttendanceApi'
import { ApiError, apiClient } from '@/shared/api'

vi.mock('@/shared/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

const endpoint = '/api/hr/integrations/sql-attendance/device-control'
const range = { fromDate: '2026-12-16', toDate: '2026-12-16' }
const waiting: NonNullable<DeviceControl['job']> = {
  ...range,
  id: 'waiting-retry',
  type: 'MANUAL',
  status: 'PENDING',
  retryAt: '2026-12-16T04:25:00Z',
}
const accepted = { job: { ...waiting, id: 'new-request', retryAt: null } }
const conflict = new ApiError('Already queued or running', { status: 409, code: 'CONFLICT_ERROR' })

describe('requestDeviceSync', () => {
  beforeEach(() => vi.resetAllMocks())

  it('uses the normal sync endpoint when the backend accepts the request', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: accepted })

    await expect(requestDeviceSync(range)).resolves.toEqual(accepted)

    expect(apiClient.post).toHaveBeenCalledExactlyOnceWith(`${endpoint}/runs`, range)
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('resubmits the same manual range when a delayed retry causes a 409', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { job: waiting } })
    vi.mocked(apiClient.post)
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ data: { job: null } })
      .mockResolvedValueOnce({ data: accepted })

    await expect(requestDeviceSync(range)).resolves.toEqual(accepted)

    expect(apiClient.post).toHaveBeenNthCalledWith(1, `${endpoint}/runs`, range)
    expect(apiClient.post).toHaveBeenNthCalledWith(2, `${endpoint}/cancel`, { id: waiting.id })
    expect(apiClient.post).toHaveBeenNthCalledWith(3, `${endpoint}/runs`, range)
  })

  it('replaces a queued manual run when the new range includes every queued day', async () => {
    const widerRange = { ...range, fromDate: '2026-12-01' }
    const widerJob = { job: { ...accepted.job, ...widerRange } }
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { job: { ...waiting, retryAt: null } } })
    vi.mocked(apiClient.post)
      .mockRejectedValueOnce(conflict)
      .mockResolvedValueOnce({ data: { job: null } })
      .mockResolvedValueOnce({ data: widerJob })

    await expect(requestDeviceSync(widerRange)).resolves.toEqual(widerJob)

    expect(apiClient.post).toHaveBeenNthCalledWith(2, `${endpoint}/cancel`, { id: waiting.id })
    expect(apiClient.post).toHaveBeenNthCalledWith(3, `${endpoint}/runs`, widerRange)
  })

  it.each([
    ['an automatic retry', { ...waiting, type: 'SCHEDULED' }],
    ['a different date range', { ...waiting, fromDate: '2026-12-15' }],
    ['a run already in progress', { ...waiting, status: 'RUNNING' }],
    ['a new queued run', { ...waiting, retryAt: null }],
  ])('leaves %s alone', async (_name, job) => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { job } })
    vi.mocked(apiClient.post).mockRejectedValueOnce(conflict)

    await expect(requestDeviceSync(range)).rejects.toBe(conflict)

    expect(apiClient.post).toHaveBeenCalledExactlyOnceWith(`${endpoint}/runs`, range)
  })

  it('does not resubmit if the worker claims the retry before it can be cancelled', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: { job: waiting } })
    vi.mocked(apiClient.post).mockRejectedValueOnce(conflict).mockRejectedValueOnce(conflict)

    await expect(requestDeviceSync(range)).rejects.toBe(conflict)

    expect(apiClient.post).toHaveBeenCalledTimes(2)
  })
})
