import { useTranslation } from 'react-i18next'
import { SyncOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Tooltip } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import { MANUAL_TRACKING_ALLOCATION_REQUIRED } from '@/features/portal/shipments/api/shipmentApi'
import { useRecheckSelectedShipmentsMutation } from '@/features/portal/shipments/hooks'
import { canUseScopedPermission, canActionAccess } from '@/shared/auth/permissions'
import { useFeedbackToast } from '@/shared/ui'

import { type FulfillmentOrder, fulfillmentOrdersKey } from '../api/fulfillmentApi'
import { canRecheckShipment, currentFulfillmentShipments } from '../fulfillmentShipments'

export function FulfillmentRecheckButton({
  order,
  account,
}: {
  readonly order: FulfillmentOrder
  readonly account?: CurrentAccount
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const recheck = useRecheckSelectedShipmentsMutation(() =>
    queryClient.invalidateQueries({ queryKey: fulfillmentOrdersKey }),
  )
  const shipments = currentFulfillmentShipments(order).filter(
    (shipment) =>
      canRecheckShipment(shipment) &&
      canActionAccess(
        account,
        'SHIPMENTS:RECHECK',
        canUseScopedPermission(account, 'SHIPMENTS:WRITE', {
          scopeType: 'shop',
          scopeId: shipment.shopId || order.shopId,
        }),
        { scopeType: 'shop', scopeId: shipment.shopId || order.shopId },
      ) &&
      canActionAccess(account, 'SHIPMENTS:BULK_RECHECK', true, {
        scopeType: 'shop',
        scopeId: shipment.shopId || order.shopId,
      }),
  )
  if (!shipments.length) return null

  const label = order.externalOrderId
    ? t('recheckOrder', { order: order.externalOrderId })
    : t('recheck')
  const run = async () => {
    try {
      const { items } = await recheck.mutateAsync(shipments.map(({ id }) => id))
      const failed = items.filter(({ status }) => status === 'FAILED').length
      const needsManualReview = items.some(
        ({ reason }) => reason === MANUAL_TRACKING_ALLOCATION_REQUIRED,
      )

      if (needsManualReview) {
        toast.warning(t('recheckManualTitle'), t('recheckManualDescription'))
      }
      if (failed === shipments.length) toast.error(t('recheckFailed'))
      else if (failed) toast.warning(t('recheckPartial', { failed, total: shipments.length }))
      else if (!needsManualReview) toast.success(t('recheckComplete'))
    } catch {
      toast.error(t('recheckFailed'))
    }
  }

  return (
    <Tooltip title={label}>
      <Button
        aria-label={label}
        icon={<SyncOutlined aria-hidden />}
        size="small"
        loading={recheck.isPending}
        onClick={() => void run()}
      />
    </Tooltip>
  )
}
