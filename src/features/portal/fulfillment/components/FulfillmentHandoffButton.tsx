import { useTranslation } from 'react-i18next'
import { RedoOutlined, SendOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Popconfirm, Tooltip } from 'antd'

import { useVendorSubmissionActionMutation } from '@/features/portal/vendor-submissions/hooks/useVendorSubmissionQueries'
import { normalizeApiError } from '@/shared/api/apiError'
import { useFeedbackToast } from '@/shared/ui'

import { fulfillmentOrdersKey, type FulfillmentOrder } from '../api/fulfillmentApi'

type HandoffSubmission = FulfillmentOrder['submissions'][number]

export function FulfillmentHandoffButton({
  submission,
  onReturnedReady,
  resend = false,
}: {
  readonly submission: HandoffSubmission
  readonly onReturnedReady: () => void
  readonly resend?: boolean
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.handoffActions' })
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const action = useVendorSubmissionActionMutation()
  const retry = submission.status === 'FAILED'
  const vendor = submission.vendorName || submission.provider || t('vendor')
  const stockIssue =
    submission.failureDetails?.some(({ message }) => /\bout of stock\b/i.test(message)) ||
    /\bout of stock\b/i.test(submission.failureReason ?? '')

  async function confirm() {
    try {
      const result = await action.mutateAsync(
        retry
          ? { kind: 'retry', row: submission, retryReason: t('retryReason'), resend }
          : { kind: 'submit', row: submission },
      )
      if (retry && !resend && result.status === 'READY') {
        onReturnedReady()
        toast.success(t('ready'))
      } else if (result.status === 'SUBMITTED') {
        toast.success(t('submitted', { vendor }))
      }
    } catch (error) {
      toast.error(t('failed'), normalizeApiError(error).message)
    } finally {
      await queryClient.invalidateQueries({ queryKey: fulfillmentOrdersKey })
    }
  }

  const label = t(resend ? 'resend' : retry ? 'retry' : 'send')
  return (
    <Popconfirm
      title={t(resend ? 'confirmResendTitle' : retry ? 'confirmRetryTitle' : 'confirmSendTitle', {
        vendor,
      })}
      description={
        submission.provider === 'BEEFUL' && (!retry || resend)
          ? t('beefulProduction')
          : retry
            ? t(stockIssue ? 'outOfStock' : 'confirmRetryDescription')
            : undefined
      }
      okText={t(resend ? 'confirmResend' : retry ? 'returnReady' : 'confirmSend')}
      onConfirm={confirm}
    >
      <Tooltip title={label}>
        <Button
          aria-label={label}
          size="small"
          icon={retry ? <RedoOutlined aria-hidden /> : <SendOutlined aria-hidden />}
          loading={action.isPending}
        />
      </Tooltip>
    </Popconfirm>
  )
}
