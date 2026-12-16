import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { syncPollingActivity } from '@/shared/activity'
import i18n from '@/shared/i18n/i18n'

import { getImportJobProgress, type ImportJobStatus } from '../api/integrationApi'
import { integrationKeys } from '../api/integrationKeys'

const ACTIVE_STATUSES = new Set<ImportJobStatus>(['PENDING', 'PARSING', 'IMPORTING'])

function isActive(status: ImportJobStatus | undefined) {
  return Boolean(status && ACTIVE_STATUSES.has(status))
}

export function useImportJobPolling(jobId?: string, status?: ImportJobStatus) {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')

  useEffect(() => {
    if (!jobId) return
    const handleVisibility = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [jobId])

  const query = useQuery({
    queryKey: integrationKeys.jobProgress(jobId ?? ''),
    queryFn: () => getImportJobProgress(jobId!),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      if (!jobId || !visible) return false
      const currentStatus = query.state.data?.job.status ?? status
      return isActive(currentStatus) ? 5_000 : false
    },
    retry: false,
  })

  useEffect(() => {
    const progress = query.data
    if (!progress) return
    const active = isActive(progress.job.status)
    const failed = progress.job.status === 'FAILED'
    const processed =
      progress.job.importedCount + progress.job.skippedCount + progress.job.failedCount
    syncPollingActivity({
      id: `order-import-job-${progress.job.id}`,
      kind: 'import',
      title: i18n.t('activity.importExternalOrders'),
      status: active ? 'running' : failed ? 'error' : 'done',
      percent: Number.isFinite(progress.percentage) ? Math.round(progress.percentage) : null,
      detail: failed
        ? progress.job.errorMessage || i18n.t('activity.failed')
        : progress.job.totalRecords > 0
          ? i18n.t('activity.progressItems', {
              done: processed,
              total: progress.job.totalRecords,
            })
          : undefined,
      routeTo: '/portal/integrations',
    })
  }, [query.data])

  return query
}
