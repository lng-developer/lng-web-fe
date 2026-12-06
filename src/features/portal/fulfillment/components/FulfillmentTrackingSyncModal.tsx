import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Spin } from 'antd'

import { TrackingSyncCard } from '@/features/portal/shipments/components/TrackingSyncCard'
import {
  useRunTrackingSyncNowMutation,
  useTrackingSyncConfigQuery,
  useUpdateTrackingSyncConfigMutation,
} from '@/features/portal/shipments/hooks'
import { FeedbackAlert, PopupModal, useFeedbackToast } from '@/shared/ui'

import { fulfillmentOrdersKey } from '../api/fulfillmentApi'

export function FulfillmentTrackingSyncModal({
  open,
  onClose,
}: {
  readonly open: boolean
  readonly onClose: () => void
}) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const config = useTrackingSyncConfigQuery({ enabled: open })
  const update = useUpdateTrackingSyncConfigMutation({
    onSuccess: () => toast.success(t('portal.shipments.trackingSync.saved')),
    onError: (error) => toast.apiError(error, t('portal.shipments.trackingSync.saveFailed')),
  })
  const run = useRunTrackingSyncNowMutation({
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: fulfillmentOrdersKey })
      toast.success(t('portal.shipments.trackingSync.runComplete'))
    },
    onError: (error) => toast.apiError(error, t('portal.shipments.trackingSync.runFailed')),
  })

  return (
    <PopupModal
      open={open}
      onCancel={onClose}
      title={t('portal.fulfillment.autoTracking')}
      footer={null}
      width={920}
      destroyOnHidden
    >
      {config.isError ? (
        <FeedbackAlert
          type="error"
          title={t('portal.fulfillment.trackingConfigUnavailable')}
          action={<Button onClick={() => void config.refetch()}>{t('common.retry')}</Button>}
        />
      ) : config.data ? (
        <TrackingSyncCard
          config={config.data}
          loading={config.isLoading}
          saving={update.isPending}
          running={run.isPending}
          onChange={({ enabled, intervalMinutes, batchSize }) =>
            update.mutate({ enabled, intervalMinutes, batchSize })
          }
          onRunNow={() => run.mutate()}
        />
      ) : (
        <Spin />
      )}
    </PopupModal>
  )
}
