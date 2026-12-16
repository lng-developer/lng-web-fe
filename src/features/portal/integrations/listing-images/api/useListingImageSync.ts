import { useEffect } from 'react'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { syncPollingActivity } from '@/shared/activity'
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

function syncImageJobActivity(job: ImageJob) {
  const active = job.status === 'QUEUED' || job.status === 'RUNNING'
  const failed = job.status === 'COMPLETED_WITH_ERRORS'
  syncPollingActivity({
    id: `listing-image-sync-${job.id}`,
    kind: 'batch',
    title: i18n.t('activity.batchListingImageSync'),
    status: active ? 'running' : failed ? 'error' : 'done',
    percent: job.total > 0 ? Math.min(100, Math.round((job.processed / job.total) * 100)) : null,
    detail:
      job.total > 0
        ? i18n.t('activity.progressItems', { done: job.processed, total: job.total })
        : job.errorMessage || undefined,
    routeTo: '/portal/extensions/images',
  })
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

  return query
}

export function useListingImageSync(enabled: boolean, page: number) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.all })
  const schedules = useQuery({
    queryKey: keys.schedules,
    queryFn: listImageSchedules,
    enabled,
    retry: false,
    refetchInterval: 30_000,
  })
  const jobs = useQuery({
    queryKey: keys.jobs(page),
    queryFn: () => listImageJobs(page),
    enabled,
    retry: false,
    refetchInterval: 10_000,
  })

  useEffect(() => {
    jobs.data?.items.forEach(syncImageJobActivity)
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
