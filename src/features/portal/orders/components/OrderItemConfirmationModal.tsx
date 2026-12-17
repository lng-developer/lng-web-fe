import { memo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Checkbox, Descriptions, Input, InputNumber, Radio, Space, Typography } from 'antd'

import { CopyableSku, PopupModal, type PopupModalAnchor } from '@/shared/ui'

import {
  getOrderItemFinanceSnapshot,
  type FinanceSnapshot,
} from '@/features/portal/finance/api/financeApi'
import { formatMinorMoney } from '../pages/orderPresentation'
import styles from '../pages/OrderWorkbenchPage.module.scss'
import { displayValue, type OrderAction, type OrderItemConfirmation } from './orderTypes'

type OrderItemConfirmationModalProps = {
  readonly confirmation?: OrderItemConfirmation
  readonly anchor?: PopupModalAnchor
  readonly pending: boolean
  readonly onClose: () => void
  readonly onConfirm: (action: OrderAction) => void
}

export const OrderItemConfirmationModal = memo(function OrderItemConfirmationModal({
  confirmation,
  anchor,
  pending,
  onClose,
  onConfirm,
}: OrderItemConfirmationModalProps) {
  if (!confirmation) return null

  if (
    confirmation.kind === 'vendor-rematch-recovery' &&
    confirmation.item.item.status === 'SHIPPED'
  ) {
    return <ShippedRematchModal {...{ confirmation, anchor, pending, onClose, onConfirm }} />
  }

  return (
    <OrderItemConfirmationModalInner
      confirmation={confirmation}
      anchor={anchor}
      pending={pending}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  )
})

type OrderItemConfirmationModalInnerProps = {
  readonly shippedReview?: { loading: boolean; charge?: FinanceSnapshot['actualVendorCost'] }
  readonly confirmation: OrderItemConfirmation
  readonly anchor?: PopupModalAnchor
  readonly pending: boolean
  readonly onClose: () => void
  readonly onConfirm: (action: OrderAction) => void
}

function ShippedRematchModal(props: OrderItemConfirmationModalInnerProps) {
  const id = props.confirmation.item.item.id
  const snapshot = useQuery({
    queryKey: ['finance', 'order-items', id, 'snapshot'],
    queryFn: () => getOrderItemFinanceSnapshot(id),
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  })
  const charge =
    snapshot.isSuccess && !snapshot.isFetching ? snapshot.data?.actualVendorCost : undefined
  return (
    <OrderItemConfirmationModalInner
      key={id + ':' + charge?.totalAmount + ':' + charge?.currency}
      {...props}
      shippedReview={{ loading: snapshot.isFetching, charge }}
    />
  )
}

function OrderItemConfirmationModalInner({
  shippedReview,
  confirmation,
  anchor,
  pending,
  onClose,
  onConfirm,
}: OrderItemConfirmationModalInnerProps) {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  const [quantity, setQuantity] = useState(
    confirmation.quantity ?? confirmation.item.item?.quantity ?? 1,
  )
  const [requireRework, setRequireRework] = useState(false)

  const [confirmed, setConfirmed] = useState(false)
  const [refund, setRefund] = useState<'full' | 'partial' | 'none'>()
  const [partial, setPartial] = useState('')
  const charge = shippedReview?.charge
  const amount = charge?.totalAmount
  const currency = charge?.currency
  const { shipmentId, trackingNumber } = confirmation.item.tracking ?? {}
  const eligible =
    amount != null &&
    amount >= 0 &&
    currency &&
    shipmentId &&
    trackingNumber &&
    (charge?.allocation?.orderItemIds?.length ?? 1) === 1
  const cents = /^\d+([.,]\d{1,2})?$/.test(partial)
    ? Math.round(Number(partial.replace(',', '.')) * 100)
    : null
  const refundAmount =
    refund === 'full'
      ? amount
      : refund === 'none'
        ? 0
        : refund === 'partial' && cents != null && cents > 0 && amount != null && cents < amount
          ? cents
          : null
  const shipped =
    eligible && confirmed && refundAmount != null
      ? {
          shipmentId,
          trackingNumber,
          notProducedConfirmed: true as const,
          currency,
          expectedAmount: amount,
          refundAmount,
        }
      : undefined

  const isQuantity = confirmation.kind === 'quantity'
  const quantityInvalid =
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > 9999 ||
    quantity === confirmation.item.item?.quantity
  const quantitySaveDisabled =
    isQuantity && (quantityInvalid || !reason.trim() || reason.trim().length > 1000)
  const isCancel = confirmation.kind === 'cancel'
  const isVendorRematch = confirmation.kind === 'vendor-rematch-recovery'

  const handleOk = () => {
    if (quantitySaveDisabled || pending || (shippedReview && !shipped)) return
    const itemId = confirmation.item.item?.id ?? ''
    if (isQuantity) {
      onConfirm({
        kind: 'quantity',
        itemId,
        quantity,
        expectedQuantity: confirmation.item.item.quantity,
        reason: reason.trim(),
      })
    } else if (isCancel || isVendorRematch) {
      onConfirm({
        kind: isVendorRematch ? 'vendor-rematch-recovery' : 'cancel',
        itemId,
        reason: reason.trim(),
        ...(isVendorRematch ? { requireRework } : {}),
        ...(shipped && { shipped }),
      })
    } else {
      onConfirm({
        kind: 'replacement',
        itemId,
        reason: reason.trim(),
        quantity,
      })
    }
  }

  return (
    <PopupModal
      anchor={anchor}
      centered={Boolean(shippedReview)}
      className={shippedReview ? styles.rematchModal : undefined}
      width={shippedReview ? 620 : undefined}
      okText={shippedReview ? t('orders.vendorRematch.title') : undefined}
      open={Boolean(confirmation)}
      title={
        isQuantity
          ? t('orders.quantityEdit.title')
          : isVendorRematch
            ? t('orders.vendorRematch.title')
            : t(isCancel ? 'orders.actions.cancelItem' : 'orders.actions.createReplacement')
      }
      okButtonProps={{
        disabled:
          pending ||
          Boolean(shippedReview && !shipped) ||
          quantitySaveDisabled ||
          ((isCancel || isVendorRematch) && !reason.trim()),
      }}
      confirmLoading={pending}
      onCancel={onClose}
      onOk={handleOk}
    >
      <div className={shippedReview ? styles.rematchForm : styles.modalForm}>
        {isQuantity ? (
          <Typography.Paragraph>{t('orders.quantityEdit.description')}</Typography.Paragraph>
        ) : null}
        <Descriptions
          size="small"
          column={1}
          items={[
            {
              key: 'sku',
              label: 'SKU',
              children: <CopyableSku value={confirmation.item.item?.sku ?? ''} fallback="—" />,
            },
            {
              key: 'seller',
              label: t('orders.fields.seller'),
              children: displayValue(confirmation.item.seller?.employeeCode),
            },
          ]}
        />
        <label>
          <Typography.Text>{t('orders.fields.reason')}</Typography.Text>
          <Input.TextArea
            aria-label={t('orders.fields.reason')}
            maxLength={isQuantity || isVendorRematch ? 1000 : undefined}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </label>
        {shippedReview &&
          (eligible ? (
            <Space orientation="vertical" size={8}>
              <Typography.Text strong>
                {t('orders.vendorRematch.charge', { amount: formatMinorMoney(amount, currency) })} ·{' '}
                {trackingNumber}
              </Typography.Text>
              <Typography.Text>{t('orders.vendorRematch.warning')}</Typography.Text>
              <Radio.Group
                aria-label={t('orders.vendorRematch.refund')}
                value={refund}
                onChange={(e) => setRefund(e.target.value)}
              >
                <Radio value="full">{t('orders.vendorRematch.full')}</Radio>
                <Radio value="partial" disabled={amount < 2}>
                  {t('orders.vendorRematch.partial')}
                </Radio>
                <Radio value="none">{t('orders.vendorRematch.none')}</Radio>
              </Radio.Group>
              {refund === 'partial' && (
                <label>
                  {t('orders.vendorRematch.refund')} ({currency}){' '}
                  <Input
                    inputMode="decimal"
                    aria-label={t('orders.vendorRematch.refund')}
                    status={partial && refundAmount == null ? 'error' : undefined}
                    value={partial}
                    onChange={(e) => setPartial(e.target.value)}
                  />
                  {partial && refundAmount == null && (
                    <Typography.Text type="danger">
                      {t('orders.vendorRematch.invalid', {
                        amount: formatMinorMoney(amount, currency),
                      })}
                    </Typography.Text>
                  )}
                </label>
              )}
              {refundAmount != null && (
                <Typography.Text strong>
                  {t('orders.vendorRematch.retained', {
                    amount: formatMinorMoney(amount - refundAmount, currency),
                  })}
                </Typography.Text>
              )}
              <Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)}>
                {t('orders.vendorRematch.confirm')}
              </Checkbox>
            </Space>
          ) : (
            <Typography.Text type={shippedReview.loading ? 'secondary' : 'danger'}>
              {t(
                shippedReview.loading
                  ? 'orders.vendorRematch.loading'
                  : 'orders.vendorRematch.unavailable',
              )}
            </Typography.Text>
          ))}
        {isVendorRematch ? (
          <>
            <Checkbox checked={requireRework} onChange={(e) => setRequireRework(e.target.checked)}>
              {t('orders.vendorRematch.requireRework')}
            </Checkbox>
            <Typography.Text type={requireRework ? 'danger' : 'warning'}>
              {requireRework
                ? t('orders.vendorRematch.requireReworkDescription')
                : t('orders.vendorRematch.keepScaleDescription')}
            </Typography.Text>
          </>
        ) : null}
        {confirmation.kind === 'replacement' || isQuantity ? (
          <label>
            <Typography.Text>{t('orders.fields.quantity')}</Typography.Text>
            <InputNumber
              aria-label={t('orders.fields.quantity')}
              min={1}
              precision={0}
              max={isQuantity ? 9999 : confirmation.item.item?.quantity || 1}
              value={quantity}
              onChange={(next) => setQuantity(next ?? (isQuantity ? 0 : 1))}
            />
          </label>
        ) : null}
      </div>
    </PopupModal>
  )
}

export default OrderItemConfirmationModal
