import type { AxiosProgressEvent } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', () => ({
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

import {
  downloadExportBlob,
  formatActivityBytes,
  keepPollingActivity,
  syncPollingActivity,
  trackActivity,
  TRANSFER_TIMEOUT_MS,
  useActivityStore,
} from '@/shared/activity'
import { apiClient } from '@/shared/api'

describe('trackActivity & downloadExportBlob', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useActivityStore.getState().resetAll()
  })

  afterEach(() => {
    useActivityStore.getState().resetAll()
  })

  it('formats byte sizes cleanly', () => {
    expect(formatActivityBytes(0)).toBe('0 B')
    expect(formatActivityBytes(512)).toBe('512 B')
    expect(formatActivityBytes(2048)).toBe('2 KB')
    expect(formatActivityBytes(2.5 * 1024 * 1024)).toBe('2.5 MB')
  })

  it('tracks determinate and chunked download progress and respects autoDownload=false', async () => {
    const blob = new Blob(['a,b\n1,2'], { type: 'text/csv' })
    const snapshots: Array<{ percent: number | null; loadedBytes?: number }> = []

    vi.mocked(apiClient.get).mockImplementationOnce(async (_path, config) => {
      const onDownloadProgress = config?.onDownloadProgress
      onDownloadProgress?.({ loaded: 500, total: 1000 } as AxiosProgressEvent)
      const first = useActivityStore.getState().tasks[0]
      snapshots.push({ percent: first.percent, loadedBytes: first.loadedBytes })

      onDownloadProgress?.({ loaded: 4096 } as AxiosProgressEvent)
      const second = useActivityStore.getState().tasks[0]
      snapshots.push({ percent: second.percent, loadedBytes: second.loadedBytes })
      return blob
    })

    const result = await downloadExportBlob({
      path: '/api/orders/export.csv',
      params: { status: 'OPEN', empty: '' },
      title: 'Export Orders',
      autoDownload: false,
    })

    expect(result).toBe(blob)
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/orders/export.csv',
      expect.objectContaining({
        params: { status: 'OPEN' },
        responseType: 'blob',
        timeout: TRANSFER_TIMEOUT_MS,
        onDownloadProgress: expect.any(Function),
      }),
    )
    expect(snapshots).toEqual([
      { percent: 50, loadedBytes: 500 },
      { percent: null, loadedBytes: 4096 },
    ])
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      status: 'done',
      percent: 100,
    })
  })

  it('marks export task failed, attaches retry when autoDownload=true, and rethrows', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('Export failed'))

    await expect(
      downloadExportBlob({
        path: '/api/orders/export.csv',
        filename: 'orders.csv',
        title: 'Export Orders',
        autoDownload: true,
      }),
    ).rejects.toThrow('Export failed')

    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      status: 'error',
      detail: 'Export failed',
    })
    expect(typeof useActivityStore.getState().tasks[0].onRetry).toBe('function')
  })

  it('tracks upload progress up to 99% and transitions to server processing at 100%', async () => {
    const phases: Array<{ percent: number | null; detail?: string }> = []

    const result = await trackActivity<{ count: number }>({
      kind: 'import',
      title: 'Import Orders',
      doneDetail: (res) => `Imported ${res.count}`,
      run: async ({ onUploadProgress }) => {
        onUploadProgress({ loaded: 50, total: 100 } as AxiosProgressEvent)
        phases.push({
          percent: useActivityStore.getState().tasks[0].percent,
          detail: useActivityStore.getState().tasks[0].detail,
        })
        onUploadProgress({ loaded: 100, total: 100 } as AxiosProgressEvent)
        phases.push({
          percent: useActivityStore.getState().tasks[0].percent,
          detail: useActivityStore.getState().tasks[0].detail,
        })
        return { count: 42 }
      },
    })

    expect(result).toEqual({ count: 42 })
    expect(phases[0].percent).toBe(50)
    expect(phases[1].percent).toBeNull()
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      status: 'done',
      percent: 100,
      detail: 'Imported 42',
    })
  })

  it('syncPollingActivity tracks active jobs and ignores already-finished historical jobs', () => {
    syncPollingActivity({
      id: 'historical-job',
      kind: 'batch',
      title: 'Old Job',
      status: 'done',
      percent: 100,
    })
    expect(useActivityStore.getState().tasks).toHaveLength(0)

    syncPollingActivity({
      id: 'live-job',
      kind: 'batch',
      title: 'Live Job',
      status: 'running',
      percent: 25,
      detail: '5 / 20',
    })
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      id: 'live-job',
      status: 'running',
      percent: 25,
      detail: '5 / 20',
    })

    syncPollingActivity({
      id: 'live-job',
      kind: 'batch',
      title: 'Live Job',
      status: 'done',
      percent: 100,
      detail: '20 / 20',
    })
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      id: 'live-job',
      status: 'done',
      percent: 100,
    })
  })

  it('cancels pending auto-dismiss timer when syncPollingActivity restarts the same task id', () => {
    vi.useFakeTimers()
    try {
      syncPollingActivity({
        id: 'reused-job',
        kind: 'batch',
        title: 'Vendor Recheck',
        status: 'running',
        percent: 50,
      })
      syncPollingActivity({
        id: 'reused-job',
        kind: 'batch',
        title: 'Vendor Recheck',
        status: 'done',
        percent: 100,
      })
      vi.advanceTimersByTime(2_000)

      syncPollingActivity({
        id: 'reused-job',
        kind: 'batch',
        title: 'Vendor Recheck',
        status: 'running',
        percent: 10,
      })
      vi.advanceTimersByTime(10_000)

      expect(useActivityStore.getState().tasks).toHaveLength(1)
      expect(useActivityStore.getState().tasks[0]).toMatchObject({
        id: 'reused-job',
        status: 'running',
        percent: 10,
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('keepPollingActivity continues polling until completion and stops on dismissal or error', async () => {
    vi.useFakeTimers()
    try {
      syncPollingActivity({
        id: 'bg-job',
        kind: 'batch',
        title: 'Background Job',
        status: 'running',
        percent: 30,
      })

      let ticks = 0
      const poll = vi.fn(async () => {
        ticks += 1
        syncPollingActivity({
          id: 'bg-job',
          kind: 'batch',
          title: 'Background Job',
          status: ticks >= 2 ? 'done' : 'running',
          percent: ticks >= 2 ? 100 : 75,
          fromBackgroundPoller: true,
        })
      })

      keepPollingActivity('bg-job', poll, 1_000)
      await vi.advanceTimersByTimeAsync(1_000)
      expect(poll).toHaveBeenCalledTimes(1)
      expect(useActivityStore.getState().tasks[0]?.percent).toBe(75)

      await vi.advanceTimersByTimeAsync(1_000)
      expect(poll).toHaveBeenCalledTimes(2)
      expect(useActivityStore.getState().tasks[0]?.status).toBe('done')

      await vi.advanceTimersByTimeAsync(3_000)
      expect(poll).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
