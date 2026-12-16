import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProfileOutlined, SyncOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Flex, Progress, Tooltip, Typography } from 'antd'

import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import { keepPollingActivity, syncPollingActivity } from '@/shared/activity'
import { extractApiErrorMessage } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'
import { PopupModal } from '@/shared/ui'

import {
  fulfillmentOrdersKey,
  getTrackingRecheckJob,
  startTrackingRecheckJob,
  trackingRecheckJobKey,
  type FulfillmentOrdersParams,
  type TrackingRecheckJob,
} from '../api/fulfillmentApi'
import { trackingProviders } from '../fulfillmentShipments'

function isActive(job?: TrackingRecheckJob) {
  return job?.status === 'QUEUED' || job?.status === 'RUNNING'
}

function syncTrackingRecheckJob(
  job: TrackingRecheckJob,
  vendorLabel: string,
  fromBackgroundPoller = false,
) {
  const active = isActive(job)
  const failed = job.status === 'FAILED' || job.status === 'MISSING'
  syncPollingActivity({
    id: `fulfillment-recheck-${job.id}`,
    kind: 'batch',
    title: `${i18n.t('activity.batchFulfillmentRecheck')} · ${vendorLabel}`,
    status: active ? 'running' : failed ? 'error' : 'done',
    percent: job.total > 0 ? Math.min(100, Math.floor((job.processed * 100) / job.total)) : null,
    detail:
      job.total > 0
        ? i18n.t('activity.progressItems', { done: job.processed, total: job.total })
        : undefined,
    routeTo: '/portal/fulfillment',
    fromBackgroundPoller,
  })
}

export function FulfillmentTrackingRecheck({
  accountId,
  params,
}: {
  readonly accountId: string
  readonly params: FulfillmentOrdersParams
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const client = useQueryClient()
  const storageKey = `fulfillment-tracking-recheck-${accountId}-${params.provider}`
  const [jobId, setJobId] = useState(() => localStorage.getItem(storageKey) ?? '')
  const [open, setOpen] = useState(false)
  const refreshedJob = useRef('')
  const jobQuery = useQuery({
    queryKey: trackingRecheckJobKey(jobId),
    queryFn: ({ signal }) => getTrackingRecheckJob(jobId, signal),
    enabled: Boolean(jobId),
    refetchInterval: (query) =>
      isActive(query.state.data) && query.state.status !== 'error' ? 2000 : false,
  })
  const start = useMutation({
    mutationFn: () => startTrackingRecheckJob(params),
    onSuccess: (job) => {
      localStorage.setItem(storageKey, job.id)
      client.setQueryData(trackingRecheckJobKey(job.id), job)
      setJobId(job.id)
    },
  })
  const job = jobQuery.data
  const vendor = trackingProviders.find(({ value }) => value === params.provider)
  const busy = start.isPending || (Boolean(jobId) && jobQuery.isPending) || isActive(job)
  const showProgress = start.isPending || start.isError || Boolean(jobId)
  const status = start.isPending || start.isError ? undefined : job?.status

  useEffect(() => {
    if (!job || !vendor) return
    syncTrackingRecheckJob(job, vendor.label)
  }, [job, vendor])

  useEffect(() => {
    if (!jobId || !vendor || !jobQuery.isError) return
    const { title, description } = extractApiErrorMessage(jobQuery.error, i18n.t('activity.failed'))
    syncPollingActivity({
      id: `fulfillment-recheck-${jobId}`,
      kind: 'batch',
      title: `${i18n.t('activity.batchFulfillmentRecheck')} · ${vendor.label}`,
      status: 'error',
      percent: null,
      detail: description || title,
      routeTo: '/portal/fulfillment',
    })
  }, [jobId, jobQuery.error, jobQuery.isError, vendor])

  useEffect(() => {
    if (!jobId || !vendor) return
    const vendorLabel = vendor.label
    return () => {
      keepPollingActivity(
        `fulfillment-recheck-${jobId}`,
        async () => syncTrackingRecheckJob(await getTrackingRecheckJob(jobId), vendorLabel, true),
        3_000,
      )
    }
  }, [jobId, vendor])

  useEffect(() => {
    if (!job || !['COMPLETED', 'FAILED'].includes(job.status) || refreshedJob.current === job.id)
      return
    refreshedJob.current = job.id
    void client.invalidateQueries({ queryKey: fulfillmentOrdersKey })
    void client.invalidateQueries({ queryKey: shipmentKeys.all })
    void client.invalidateQueries({ queryKey: ['tracking-orders'] })
  }, [client, job])

  if (!vendor) return null
  const label = busy
    ? `${vendor.label} · ${job?.processed ?? 0}/${job?.total ?? 0}`
    : t('pendingVendor', { vendor: vendor.label })
  return (
    <>
      <Tooltip title={label}>
        <Button
          aria-label={label}
          icon={<SyncOutlined spin={busy} aria-hidden />}
          onClick={() => {
            setOpen(true)
            if (jobQuery.isError && isActive(job)) void jobQuery.refetch()
            else if (!busy) start.mutate()
          }}
        />
      </Tooltip>
      {showProgress && !busy && (
        <Tooltip title={t('polling.title')}>
          <Button
            aria-label={t('polling.title')}
            icon={<ProfileOutlined aria-hidden />}
            onClick={() => setOpen(true)}
          />
        </Tooltip>
      )}
      {showProgress && (
        <PopupModal
          open={open}
          onCancel={() => setOpen(false)}
          footer={null}
          width={520}
          title={`${t('polling.title')} · ${vendor.label}`}
        >
          <Flex vertical gap={12} role="status">
            {start.isPending || (Boolean(jobId) && jobQuery.isPending) || status === 'QUEUED' ? (
              <Typography.Text>{t('polling.waiting')}</Typography.Text>
            ) : start.isError || status === 'FAILED' || status === 'MISSING' ? (
              <Typography.Text type="danger">{t('pendingStopped')}</Typography.Text>
            ) : jobQuery.isError ? (
              <Button onClick={() => void jobQuery.refetch()}>{t('polling.retryProgress')}</Button>
            ) : status === 'RUNNING' && !job?.total ? (
              <Typography.Text>{t('polling.loading')}</Typography.Text>
            ) : status === 'COMPLETED' && !job?.total ? (
              <Typography.Text>{t('polling.empty')}</Typography.Text>
            ) : null}
            {Boolean(job?.total) && !start.isPending && !start.isError && job && (
              <>
                <Typography.Text strong>
                  {t('polling.shipmentCount', { done: job.processed, total: job.total })}
                </Typography.Text>
                <Progress
                  percent={Math.floor((job.processed * 100) / job.total)}
                  status={status === 'FAILED' ? 'exception' : isActive(job) ? 'active' : 'normal'}
                />
                <Typography.Text>
                  {t('polling.shipmentResults', {
                    applied: job.applied,
                    failed: job.failed,
                    skipped: job.skipped,
                  })}
                </Typography.Text>
              </>
            )}
            {(start.isPending || isActive(job)) && (
              <Typography.Text type="secondary">{t('polling.backgroundHint')}</Typography.Text>
            )}
          </Flex>
        </PopupModal>
      )}
    </>
  )
}
