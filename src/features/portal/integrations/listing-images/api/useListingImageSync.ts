import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  actOnImageJob,
  createImageJob,
  getImageJobDetails,
  listImageJobs,
  listImageSchedules,
  saveImageSchedule,
} from './listingImageApi'
import type { ImageJobAction } from './listingImageApi'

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
  return useQuery({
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
