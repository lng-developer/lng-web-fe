import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Popconfirm } from 'antd'

import { fulfillmentOrdersKey } from '@/features/portal/fulfillment/api/fulfillmentApi'
import { normalizeApiError } from '@/shared/api/apiError'
import { StatusTag, useFeedbackToast } from '@/shared/ui'

import { placeTwinklprintOrder, type VendorSubmission } from '../api/vendorSubmissionApi'
import { vendorSubmissionKeys } from '../api/vendorSubmissionKeys'

type PaymentRow = Pick<
  VendorSubmission,
  'id' | 'provider' | 'status' | 'vendorExternalOrderId' | 'awaitingPaymentAmount'
>

const paymentAmount = (amount: number) => 'USD ' + (amount / 100).toFixed(2)

export function AwaitingPaymentTag({ amount }: { amount?: number } = {}) {
  const { t } = useTranslation()
  return (
    <StatusTag status="warning">
      {t('portal.vendorSubmissions.awaitingPayment')}
      {amount ? ' · ' + paymentAmount(amount) : ''}
    </StatusTag>
  )
}

export function TwinklprintPlaceButton({ rows }: { readonly rows: PaymentRow[] }) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.vendorSubmissions' })
  const client = useQueryClient()
  const toast = useFeedbackToast()
  const payment = useMutation({
    mutationFn: placeTwinklprintOrder,
    retry: false,
    onSuccess: (result) => {
      if (result.awaitingPaymentAmount) toast.warning(t('insufficientBalance'))
      else toast.success(t('paymentConfirmed'))
    },
    onError: (error) => toast.error(t('paymentFailed'), normalizeApiError(error).message),
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: vendorSubmissionKeys.all }),
        client.invalidateQueries({ queryKey: fulfillmentOrdersKey }),
      ])
    },
  })
  const seen = new Set<string>()
  return rows.map(({ id, provider, status, vendorExternalOrderId, awaitingPaymentAmount }) => {
    if (
      provider !== 'TWINKLPRINT' ||
      status !== 'SUBMITTED' ||
      !vendorExternalOrderId ||
      !awaitingPaymentAmount ||
      seen.has(vendorExternalOrderId)
    )
      return null
    seen.add(vendorExternalOrderId)
    const amount = paymentAmount(awaitingPaymentAmount)
    return (
      <Popconfirm
        key={vendorExternalOrderId}
        title={t('paymentPrompt', { amount, orderId: vendorExternalOrderId })}
        description={t('paymentDescription')}
        okText={t('confirmPayment')}
        okButtonProps={{ loading: payment.isPending }}
        onConfirm={(event) => {
          event?.stopPropagation()
          if (!payment.isPending)
            payment.mutate({
              id,
              vendorExternalOrderId,
              expectedTotalAmount: awaitingPaymentAmount,
            })
        }}
      >
        <Button
          size="small"
          title={vendorExternalOrderId}
          loading={payment.isPending}
          onClick={(event) => event.stopPropagation()}
        >
          {t('place')}
        </Button>
      </Popconfirm>
    )
  })
}
