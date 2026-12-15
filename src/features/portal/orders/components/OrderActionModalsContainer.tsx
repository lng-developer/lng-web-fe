import type { CurrentAccount } from '@/features/auth/api/authApi'
import { memo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useFeedbackToast } from '@/shared/ui'

import type { OrderWorkbenchRow } from '../api/orderApi'
import { useOrderActionsMutation } from '../hooks/useOrderActionsMutation'
import { useOrderActionStore } from '../hooks/useOrderActionStore'
import { OrderDetailLoader } from './OrderDetailLoader'
import { OrderAddressModal } from './OrderAddressModal'
import { OrderCaseModal } from './OrderCaseModal'
import { OrderCustomerModal } from './OrderCustomerModal'
import { OrderReplacementModal } from './OrderReplacementModal'
import { OrderShippingModal } from './OrderShippingModal'
import { OrderTimelineModal } from './OrderTimelineModal'
import type { OrderAction } from './orderTypes'

function successMessageKey(action: OrderAction) {
  switch (action.kind) {
    case 'address':
      return 'orders.messages.addressUpdated'
    case 'customer':
      return 'orders.messages.customerUpdated'
    case 'shipping':
      return 'orders.messages.shippingUpdated'
    case 'validate-address':
      return 'orders.messages.addressValidated'
    case 'override-address':
      return 'orders.messages.addressOverridden'
    case 'replacement':
      return 'orders.messages.itemReplacementCreated'
    case 'order-replacement':
      return 'orders.messages.orderReplacementCreated'
    case 'case-save':
      return action.orderCase ? 'orders.messages.caseUpdated' : 'orders.messages.caseCreated'
    case 'case-resolve':
      return 'orders.messages.caseResolved'
    case 'case-cancel':
      return 'orders.messages.caseCancelled'
    default:
      return 'orders.messages.updated'
  }
}

type OrderActionModalsContainerProps = {
  readonly account?: CurrentAccount
  readonly orderItems: OrderWorkbenchRow[]
}

const OrderActionDialogs = memo(function OrderActionDialogs({
  account,
  orderItems,
}: OrderActionModalsContainerProps) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()

  const orderAction = useOrderActionStore((state) => state.orderAction)
  const closeOrderModal = useOrderActionStore((state) => state.closeOrderModal)

  const activeOrderId = orderAction?.orderId
  const activeModal = orderAction?.modal
  const activeAnchor = orderAction?.anchor

  const activeRow = orderItems.find(
    (row) => row.order?.id === activeOrderId || row.order?.externalOrderId === activeOrderId,
  )

  const mutation = useOrderActionsMutation({
    orderId: activeRow?.order?.id ?? activeOrderId ?? '',
    onSuccess: (_, action) => {
      if (action.kind === 'case-comment') {
        toast('success', t('orders.messages.commentAdded'))
        return
      }
      closeOrderModal()
      toast(
        'success',
        t(successMessageKey(action), {
          orderId: activeRow?.order?.externalOrderId || activeRow?.order?.id || '',
        }),
      )
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('orders.messages.actionFailed'))
    },
  })

  const handleClose = useCallback(() => {
    closeOrderModal()
  }, [closeOrderModal])

  if (!orderAction || !activeModal || !activeRow?.order) {
    return null
  }

  return (
    <>
      <OrderAddressModal
        open={activeModal === 'address'}
        anchor={activeAnchor}
        order={activeRow.order}
        pending={mutation.isPending}
        onClose={handleClose}
        onAction={mutation.mutate}
      />

      <OrderCustomerModal
        open={activeModal === 'customer'}
        anchor={activeAnchor}
        initialBuyer={activeRow.order.buyer}
        pending={mutation.isPending}
        onClose={handleClose}
        onAction={mutation.mutate}
      />

      <OrderShippingModal
        open={activeModal === 'shipping'}
        anchor={activeAnchor}
        initialShipping={activeRow.order.shippingService}
        pending={mutation.isPending}
        onClose={handleClose}
        onAction={mutation.mutate}
      />

      <OrderCaseModal
        open={activeModal === 'case'}
        anchor={activeAnchor}
        orderId={activeRow.order.id}
        account={account}
        shopId={activeRow.order.shopId ?? activeRow.order.shop?.id}
        externalId={activeRow.order.externalOrderId}
        onClose={handleClose}
      />

      <OrderTimelineModal
        open={activeModal === 'timeline'}
        anchor={activeAnchor}
        orderId={activeRow.order.id}
        onClose={handleClose}
      />

      <OrderReplacementModal
        open={activeModal === 'replacement'}
        anchor={activeAnchor}
        items={activeRow.items ?? []}
        pending={mutation.isPending}
        onClose={handleClose}
        onAction={mutation.mutate}
      />
    </>
  )
})

export const OrderActionModalsContainer = memo(function OrderActionModalsContainer({
  account,
  orderItems,
  loadDetail = false,
}: OrderActionModalsContainerProps & { readonly loadDetail?: boolean }) {
  const action = useOrderActionStore((state) => state.orderAction)
  const close = useOrderActionStore((state) => state.closeOrderModal)
  if (!action) return null
  const selected = orderItems.find(
    ({ order }) => order.id === action.orderId || order.externalOrderId === action.orderId,
  )
  if (!selected) return null
  if (!loadDetail || action.modal === 'case' || action.modal === 'timeline') {
    return <OrderActionDialogs account={account} orderItems={orderItems} />
  }
  return (
    <OrderDetailLoader orderId={selected.order.id} onClose={close}>
      {(row) => <OrderActionDialogs account={account} orderItems={[row]} />}
    </OrderDetailLoader>
  )
})
