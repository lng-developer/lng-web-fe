import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { getFinanceImportBatch, type ImportBatch } from '@/features/portal/finance/api/financeApi'
import { keepPollingActivity, syncPollingActivity } from '@/shared/activity'
import { extractApiErrorMessage } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'

import { integrationKeys } from '../api/integrationKeys'

const ACTIVE_IMPORT_STATUSES = new Set(['QUEUED', 'PROCESSING'])
const ACTIVE_RECALCULATION_STATUSES = new Set(['PROCESSING'])

export function isFinanceImportBatchActive(batch: ImportBatch | undefined) {
  return Boolean(
    batch &&
    (ACTIVE_IMPORT_STATUSES.has(batch.status) ||
      ACTIVE_RECALCULATION_STATUSES.has(batch.recalculationStatus)),
  )
}

function syncFinanceBatchProgress(batch: ImportBatch, fromBackgroundPoller = false) {
  const active = isFinanceImportBatchActive(batch)
  const failed = batch.status === 'FAILED' || batch.recalculationStatus === 'PARTIAL_FAILED'
  const done = batch.recalculationCompleted + batch.recalculationFailed
  const total = batch.recalculationTotal
  syncPollingActivity({
    id: `finance-import-batch-${batch.id}`,
    kind: 'batch',
    title: batch.originalFilename || i18n.t('activity.reprocessFinanceBatch'),
    status: active ? 'running' : failed ? 'error' : 'done',
    percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : null,
    detail: total > 0 ? i18n.t('activity.progressItems', { done, total }) : undefined,
    routeTo: '/portal/integrations',
    fromBackgroundPoller,
  })
}

export function useFinanceImportPolling(batchId?: string, initialBatch?: ImportBatch) {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')

  useEffect(() => {
    if (!batchId) return
    const handleVisibility = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [batchId])

  const query = useQuery({
    queryKey: [...integrationKeys.all, 'finance-import-batch', batchId],
    queryFn: () => getFinanceImportBatch(batchId!),
    initialData: initialBatch,
    enabled: Boolean(batchId),
    retry: false,
    refetchInterval: (query) => {
      if (!visible || !isFinanceImportBatchActive(query.state.data)) return false
      return 5_000
    },
  })

  useEffect(() => {
    if (query.data) syncFinanceBatchProgress(query.data)
  }, [query.data])

  useEffect(() => {
    if (!batchId || !query.isError) return
    const { title, description } = extractApiErrorMessage(query.error, i18n.t('activity.failed'))
    syncPollingActivity({
      id: `finance-import-batch-${batchId}`,
      kind: 'batch',
      title: i18n.t('activity.reprocessFinanceBatch'),
      status: 'error',
      percent: null,
      detail: description || title,
      routeTo: '/portal/integrations',
    })
  }, [batchId, query.error, query.isError])

  useEffect(() => {
    if (!batchId) return
    return () => {
      keepPollingActivity(
        `finance-import-batch-${batchId}`,
        async () => syncFinanceBatchProgress(await getFinanceImportBatch(batchId), true),
        5_000,
      )
    }
  }, [batchId])

  return query
}
