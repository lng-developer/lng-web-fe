import type { AxiosInstance, AxiosProgressEvent } from 'axios'

import { apiClient } from '@/shared/api'
import { extractApiErrorMessage } from '@/shared/api/apiError'
import { compactParams } from '@/shared/api/helpers'
import i18n from '@/shared/i18n/i18n'

import {
  type ActivityKind,
  clearTaskCleanup,
  registerTaskCleanup,
  useActivityStore,
} from './activityStore'

export const TRANSFER_TIMEOUT_MS = 120_000

function resolveErrorDetail(error: unknown): string {
  const { title, description } = extractApiErrorMessage(error, i18n.t('activity.failed'))
  return description || title
}

export function formatActivityBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
  } finally {
    link.remove()
    URL.revokeObjectURL(url)
  }
}

export interface DownloadExportOptions {
  readonly path: string
  readonly params?: object
  readonly filename?: string
  readonly title?: string
  readonly autoDownload?: boolean
  readonly timeout?: number
  readonly client?: AxiosInstance
}

export async function downloadExportBlob({
  path,
  params,
  filename,
  title,
  autoDownload = true,
  timeout = TRANSFER_TIMEOUT_MS,
  client = apiClient,
}: DownloadExportOptions): Promise<Blob> {
  const store = useActivityStore.getState()
  const label = title || filename || path
  const id = store.startTask({
    kind: 'export',
    title: label,
    percent: null,
    detail: i18n.t('activity.preparingExport'),
  })

  try {
    const blob = (await client.get(path, {
      params: params ? compactParams(params) : undefined,
      responseType: 'blob',
      timeout,
      onDownloadProgress: (event: AxiosProgressEvent) => {
        const loaded = event.loaded ?? 0
        const total = event.total ?? 0
        if (total > 0) {
          const percent = Math.min(99, Math.round((loaded / total) * 100))
          useActivityStore.getState().updateTask(id, {
            percent,
            loadedBytes: loaded,
            detail: i18n.t('activity.downloadingProgress', {
              loaded: formatActivityBytes(loaded),
              total: formatActivityBytes(total),
            }),
          })
        } else if (loaded > 0) {
          useActivityStore.getState().updateTask(id, {
            percent: null,
            loadedBytes: loaded,
            detail: i18n.t('activity.downloadingBytes', {
              loaded: formatActivityBytes(loaded),
            }),
          })
        }
      },
    })) as Blob

    if (autoDownload && filename) {
      triggerBrowserDownload(blob, filename)
    }
    useActivityStore
      .getState()
      .completeTask(
        id,
        typeof blob?.size === 'number' && blob.size > 0
          ? i18n.t('activity.exportDoneWithSize', { size: formatActivityBytes(blob.size) })
          : i18n.t('activity.completed'),
      )
    return blob
  } catch (error) {
    useActivityStore.getState().failTask(
      id,
      resolveErrorDetail(error),
      autoDownload && filename
        ? () => {
            void downloadExportBlob({
              path,
              params,
              filename,
              title,
              autoDownload,
              timeout,
              client,
            }).catch(() => {
              // Error is already captured in the activity tray.
            })
          }
        : undefined,
    )
    throw error
  }
}

export interface ActivityTrackerContext {
  readonly id: string
  readonly setProgress: (percent: number | null, detail?: string) => void
  readonly onUploadProgress: (event: AxiosProgressEvent) => void
}

export interface TrackActivityOptions<T> {
  readonly id?: string
  readonly kind: ActivityKind
  readonly title: string
  readonly detail?: string
  readonly routeTo?: string
  readonly routeLabel?: string
  readonly doneDetail?: string | ((result: NoInfer<T>) => string | undefined)
  readonly run: (ctx: ActivityTrackerContext) => Promise<T>
}

export async function trackActivity<T>({
  id: stableId,
  kind,
  title,
  detail,
  routeTo,
  routeLabel,
  doneDetail,
  run,
}: TrackActivityOptions<T>): Promise<T> {
  const id = useActivityStore.getState().startTask({
    id: stableId,
    kind,
    title,
    percent: null,
    detail:
      detail ??
      (kind === 'import'
        ? i18n.t('activity.uploading')
        : kind === 'export'
          ? i18n.t('activity.preparingExport')
          : i18n.t('activity.processing')),
    routeTo,
    routeLabel,
  })

  const setProgress = (percent: number | null, nextDetail?: string) => {
    useActivityStore.getState().updateTask(id, {
      percent: percent == null ? null : Math.max(0, Math.min(100, Math.round(percent))),
      ...(nextDetail !== undefined ? { detail: nextDetail } : {}),
    })
  }

  const onUploadProgress = (event: AxiosProgressEvent) => {
    const loaded = event.loaded ?? 0
    const total = event.total ?? 0
    if (total > 0) {
      const ratio = loaded / total
      if (ratio >= 1) {
        useActivityStore.getState().updateTask(id, {
          percent: null,
          loadedBytes: loaded,
          detail: i18n.t('activity.serverProcessing'),
        })
      } else {
        const percent = Math.min(99, Math.round(ratio * 100))
        useActivityStore.getState().updateTask(id, {
          percent,
          loadedBytes: loaded,
          detail: i18n.t('activity.uploadingPercent', { percent }),
        })
      }
    } else if (loaded > 0) {
      useActivityStore.getState().updateTask(id, {
        percent: null,
        loadedBytes: loaded,
        detail: i18n.t('activity.uploadingBytes', { loaded: formatActivityBytes(loaded) }),
      })
    }
  }

  try {
    const result = await run({ id, setProgress, onUploadProgress })
    const resolvedDoneDetail =
      typeof doneDetail === 'function'
        ? doneDetail(result)
        : (doneDetail ?? i18n.t('activity.completed'))
    useActivityStore.getState().completeTask(id, resolvedDoneDetail)
    return result
  } catch (error) {
    useActivityStore.getState().failTask(id, resolveErrorDetail(error))
    throw error
  }
}

export function syncPollingActivity(input: {
  readonly id: string
  readonly kind: ActivityKind
  readonly title: string
  readonly status: 'running' | 'done' | 'error'
  readonly percent: number | null
  readonly detail?: string
  readonly routeTo?: string
  readonly routeLabel?: string
  readonly fromBackgroundPoller?: boolean
}) {
  if (!input.fromBackgroundPoller) {
    clearTaskCleanup(input.id)
  }
  const store = useActivityStore.getState()
  const existing = store.tasks.find((task) => task.id === input.id)
  const clampedPercent =
    input.percent == null ? null : Math.max(0, Math.min(100, Math.round(input.percent)))

  if (input.status === 'running') {
    if (!existing || existing.status !== 'running') {
      store.startTask({
        id: input.id,
        kind: input.kind,
        title: input.title,
        percent: clampedPercent,
        detail: input.detail,
        routeTo: input.routeTo,
        routeLabel: input.routeLabel,
        dismissible: true,
      })
    } else {
      store.updateTask(input.id, {
        title: input.title,
        status: 'running',
        percent: clampedPercent,
        detail: input.detail,
        routeTo: input.routeTo,
        routeLabel: input.routeLabel,
        dismissible: true,
      })
    }
  } else if (existing && existing.status === 'running') {
    if (input.status === 'done') {
      store.completeTask(input.id, input.detail ?? i18n.t('activity.completed'))
    } else {
      store.failTask(input.id, input.detail ?? i18n.t('activity.failed'))
    }
  }
}

export function keepPollingActivity(id: string, poll: () => Promise<void>, intervalMs = 5_000) {
  const existing = useActivityStore.getState().tasks.find((task) => task.id === id)
  if (!existing || existing.status !== 'running') return

  let cancelled = false
  let inFlight = false
  const timer = setInterval(() => {
    if (cancelled || inFlight) return
    const current = useActivityStore.getState().tasks.find((task) => task.id === id)
    if (!current || current.status !== 'running') {
      clearTaskCleanup(id)
      return
    }
    inFlight = true
    void poll()
      .catch((error) => {
        if (cancelled) return
        useActivityStore.getState().failTask(id, resolveErrorDetail(error))
      })
      .finally(() => {
        inFlight = false
      })
  }, intervalMs)

  registerTaskCleanup(id, () => {
    cancelled = true
    clearInterval(timer)
  })
}
