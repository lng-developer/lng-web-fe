import { useEffect } from 'react'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useActionAccess } from '@/shared/auth/permissions'
import { keepPollingActivity, syncPollingActivity, useActivityStore } from '@/shared/activity'
import { extractApiErrorMessage } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'

import {
  actOnImageJob,
  createImageJob,
  getImageJobDetails,
  listImageJobs,
  listImageSchedules,
  saveImageSchedule,
} from './listingImageApi'
import type { ImageJob, ImageJobAction } from './listingImageApi'

function syncImageJobActivity(job: ImageJob, fromBackgroundPoller = false) {
  const id = `listing-image-sync-${job.id}`
  if (job.status === 'PAUSED') {
    useActivityStore.getState().dismissTask(id)
    return
  }
  const active = job.status === 'QUEUED' || job.status === 'RUNNING'
  const failed = job.status === 'COMPLETED_WITH_ERRORS'
  syncPollingActivity({
    id,
    kind: 'batch',
    title: i18n.t('activity.batchListingImageSync'),
    status: active ? 'running' : failed ? 'error' : 'done',
    percent: job.total > 0 ? Math.min(100, Math.round((job.processed / job.total) * 100)) : null,
    detail:
      job.total > 0
        ? i18n.t('activity.progressItems', { done: job.processed, total: job.total })
        : job.errorMessage || undefined,
    routeTo: '/portal/extensions/logs?tab=images',
    fromBackgroundPoller,
  })
}

function handoffImageJobPolling(jobId: string) {
  keepPollingActivity(
    `listing-image-sync-${jobId}`,
    async () => {
      const details = await getImageJobDetails(jobId, 1, new AbortController().signal)
      syncImageJobActivity(details.job, true)
    },
    5_000,
  )
}

const keys = {
  all: ['listing-image-sync'],
  schedules: ['listing-image-sync', 'schedules'],
  jobs: (page: number) => ['listing-image-sync', 'jobs', page],
  details: (jobId: string | undefined, page: number) => [
    'listing-image-sync',
    'details',
    jobId,
    page,
  ],
}

export function useImageJobDetails(jobId: string | undefined, page: number) {
  const query = useQuery({
    queryKey: keys.details(jobId, page),
    queryFn: jobId ? ({ signal }) => getImageJobDetails(jobId, page, signal) : skipToken,
    placeholderData: (previous) => (previous?.job.id === jobId ? previous : undefined),
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (query) => {
      const status = query.state.data?.job.status
      return status === 'QUEUED' || status === 'RUNNING' ? 3_000 : false
    },
  })

  useEffect(() => {
    if (query.data?.job) syncImageJobActivity(query.data.job)
  }, [query.data?.job])

  useEffect(() => {
    if (!jobId || !query.isError) return
    const { title, description } = extractApiErrorMessage(query.error, i18n.t('activity.failed'))
    syncPollingActivity({
      id: `listing-image-sync-${jobId}`,
      kind: 'batch',
      title: i18n.t('activity.batchListingImageSync'),
      status: 'error',
      percent: null,
      detail: description || title,
      routeTo: '/portal/extensions/logs?tab=images',
    })
  }, [jobId, query.error, query.isError])

  return query
}

export function useListingImageSync(enabled: boolean, page: number) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.all })
  const can = useActionAccess()
  const schedules = useQuery({
    queryKey: keys.schedules,
    queryFn: listImageSchedules,
    enabled: enabled && can('LISTING_IMAGE_SYNC:LIST_SCHEDULES', true),
    retry: false,
    refetchInterval: 30_000,
  })
  const jobs = useQuery({
    queryKey: keys.jobs(page),
    queryFn: () => listImageJobs(page),
    enabled: enabled && can('LISTING_IMAGE_SYNC:LIST', true),
    retry: false,
    refetchInterval: 10_000,
  })

  useEffect(() => {
    const items = jobs.data?.items
    if (!items) return
    items.forEach((job) => syncImageJobActivity(job))
    const activeIds = items
      .filter((job) => job.status === 'QUEUED' || job.status === 'RUNNING')
      .map((job) => job.id)
    return () => {
      activeIds.forEach(handoffImageJobPolling)
    }
  }, [jobs.data?.items])
  const save = useMutation({
    mutationFn: ({ agentId, enabled: active }: { agentId: string; enabled: boolean }) =>
      saveImageSchedule(agentId, active),
    onSuccess: refresh,
  })
  const create = useMutation({ mutationFn: createImageJob, onSuccess: refresh })
  const action = useMutation({
    mutationFn: ({ jobId, action }: { jobId: string; action: ImageJobAction }) =>
      actOnImageJob(jobId, action),
    onSuccess: refresh,
  })
  return { schedules, jobs, save, create, action }
}
