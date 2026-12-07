import { useTranslation } from 'react-i18next'
import { RedoOutlined, SendOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Popconfirm } from 'antd'

import { useVendorSubmissionActionMutation } from '@/features/portal/vendor-submissions/hooks/useVendorSubmissionQueries'
import { normalizeApiError } from '@/shared/api/apiError'
import { useFeedbackToast } from '@/shared/ui'

import { fulfillmentOrdersKey, type FulfillmentOrder } from '../api/fulfillmentApi'

type HandoffSubmission = FulfillmentOrder['submissions'][number]

export function FulfillmentHandoffButton({
  submission,
  onReturnedReady,
}: {
  readonly submission: HandoffSubmission
  readonly onReturnedReady: () => void
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.handoffActions' })
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const action = useVendorSubmissionActionMutation()
  const retry = submission.status === 'FAILED'
  const stockIssue =
    submission.failureDetails?.some(({ message }) => /\bout of stock\b/i.test(message)) ||
    /\bout of stock\b/i.test(submission.failureReason ?? '')

  async function confirm() {
    try {
      const result = await action.mutateAsync(
        retry
          ? { kind: 'retry', row: submission, retryReason: t('retryReason') }
          : { kind: 'submit', row: submission },
      )
      if (retry && result.status === 'READY') {
        onReturnedReady()
        toast.success(t('ready'))
      } else if (!retry && result.status === 'SUBMITTED') {
        toast.success(t('submitted'))
      }
    } catch (error) {
      toast.error(t('failed'), normalizeApiError(error).message)
    } finally {
      await queryClient.invalidateQueries({ queryKey: fulfillmentOrdersKey })
    }
  }

  return (
    <Popconfirm
      title={t(retry ? 'confirmRetryTitle' : 'confirmSendTitle')}
      description={retry ? t(stockIssue ? 'outOfStock' : 'confirmRetryDescription') : undefined}
      okText={t(retry ? 'returnReady' : 'confirmSend')}
      onConfirm={confirm}
    >
      <Button
        size="small"
        icon={retry ? <RedoOutlined aria-hidden /> : <SendOutlined aria-hidden />}
        loading={action.isPending}
      >
        {t(retry ? 'retry' : 'send')}
      </Button>
    </Popconfirm>
  )
}
