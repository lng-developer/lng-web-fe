import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Space, Spin } from 'antd'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { workspaceRouteLinks } from '@/app/router/workspaceRoutes'
import { normalizeApiError } from '@/shared/api'
import { canUseScopedPermission } from '@/shared/auth/permissions'
import { PopupModal, ReasonModal, useFeedbackToast } from '@/shared/ui'
import { retryVendorSubmission } from '@/features/portal/vendor-submissions/api/vendorSubmissionApi'
import { vendorSubmissionKeys } from '@/features/portal/vendor-submissions/api/vendorSubmissionKeys'
import { recheckShipment, recheckVendorTracking } from '@/features/portal/shipments/api/shipmentApi'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import { invalidateOrderCases } from '../../hooks/invalidateOrderCases'
import type { OrderCase, CaseAction } from '../../api/orderApi'
import { OrderAddressModal } from '../OrderAddressModal'
import { OrderDetailLoader } from '../OrderDetailLoader'
import type { OrderAction } from '../orderTypes'

const TrackingBatchHistory = lazy(async () => ({
  default: (await import('@/features/portal/integrations/components/TrackingBatchHistory'))
    .TrackingBatchHistory,
}))
type Props = {
  readonly row: OrderCase
  readonly account?: Parameters<typeof canUseScopedPermission>[0]
  readonly pending: boolean
  readonly onAction: (action: OrderAction) => void
  readonly onError?: (status: number) => void
}
export function CaseActions({ row, account, pending, onAction, onError }: Props) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const toast = useFeedbackToast()
  const [dialog, setDialog] = useState<'retry' | 'address' | 'amazon'>()
  const { shopId, vendorSubmissionId, shipmentId, orderItemId, orderId, reasonCode } = row
  const can = (permission: string) =>
    canUseScopedPermission(account, permission, { scopeType: 'shop', scopeId: shopId })
  const allowed = (action: CaseAction) => row.allowedActions?.includes(action)
  const refresh = () => invalidateOrderCases(client, { orderId, caseId: row.id })
  const operation = useMutation({
    retry: false,
    mutationFn: async (
      action:
        | { kind: 'retry'; id: string; reason: string }
        | { kind: 'shipment' | 'tracking'; id: string },
    ) => {
      if (action.kind === 'retry') return retryVendorSubmission(action.id, action.reason)
      return action.kind === 'shipment'
        ? recheckShipment(action.id)
        : recheckVendorTracking({ vendorSubmissionId: action.id })
    },
    onSuccess: async (_, action) => {
      await Promise.all([
        refresh(),
        client.invalidateQueries({
          queryKey: action.kind === 'retry' ? vendorSubmissionKeys.all : shipmentKeys.all,
        }),
      ])
      setDialog(undefined)
      toast('success', t('orders.case.requested'))
    },
    onError: async (error) => {
      const code = normalizeApiError(error).status
      setDialog(undefined)
      onError?.(code ?? 500)
      if (code === 409) await refresh()
    },
  })
  if (!shopId || row.status !== 'OPEN' || !reasonCode || row.source !== 'SYSTEM') return null
  const busy = pending || operation.isPending
  const vendorFailure = [
    'VENDOR_SUBMIT_FAILED',
    'VENDOR_OUT_OF_STOCK',
    'VENDOR_SELECTION_CHANGED',
  ].includes(reasonCode)
  const tracking = [
    'VENDOR_ON_HOLD',
    'VENDOR_PRODUCTION_FAILED',
    'TRACKING_DELAYED',
    'SHIP_BY_OVERDUE',
    'TRACKING_INCOMPLETE',
    'SHIPMENT_EXCEPTION',
  ].includes(reasonCode)
  const close = () => setDialog(undefined)
  return (
    <Space wrap>
      {allowed('VALIDATE_ADDRESS') &&
        ['ADDRESS_INVALID', 'ADDRESS_WARNING', 'ADDRESS_API_FAILED'].includes(reasonCode) &&
        can('ORDERS:WRITE') && (
          <>
            <Button disabled={busy} onClick={() => setDialog('address')}>
              {t('orders.actions.validateAddress')}
            </Button>
            {dialog === 'address' && (
              <OrderDetailLoader orderId={orderId} onClose={close}>
                {({ order }) =>
                  (order.shopId ?? order.shop?.id) === shopId ? (
                    <OrderAddressModal
                      open
                      order={order}
                      pending={pending}
                      onClose={close}
                      onAction={(action) => {
                        close()
                        onAction(action)
                      }}
                    />
                  ) : null
                }
              </OrderDetailLoader>
            )}
          </>
        )}
      {vendorFailure &&
        vendorSubmissionId &&
        orderItemId &&
        allowed('REMAP') &&
        can('MAPPING:WRITE') && (
          <Button
            disabled={busy}
            onClick={() => onAction({ kind: 'recheck-mapping', itemId: orderItemId })}
          >
            {t('orders.case.remap')}
          </Button>
        )}
      {vendorFailure &&
        vendorSubmissionId &&
        allowed('RETRY_VENDOR') &&
        can('VENDOR_SUBMISSIONS:WRITE') && (
          <>
            <Button disabled={busy} onClick={() => setDialog('retry')}>
              {t('orders.case.retryVendor')}
            </Button>
            {dialog === 'retry' && (
              <ReasonModal
                open
                title={t('orders.case.retryVendor')}
                placeholder={t('orders.case.retryReason')}
                confirmText={t('orders.case.confirmRetry')}
                loading={busy}
                onCancel={close}
                onConfirm={(reason) =>
                  operation.mutate({ kind: 'retry', id: vendorSubmissionId, reason })
                }
              />
            )}
          </>
        )}
      {reasonCode === 'VENDOR_NEEDS_REVIEW' &&
        vendorSubmissionId &&
        allowed('REVIEW_VENDOR') &&
        can('VENDOR_SUBMISSIONS:READ') && (
          <Button
            target="_blank"
            rel="noopener noreferrer"
            href={
              workspaceRouteLinks.vendorSubmissions +
              '?resourceId=' +
              encodeURIComponent(vendorSubmissionId)
            }
          >
            {t('orders.case.reviewVendor')}
          </Button>
        )}
      {tracking &&
        allowed('RECHECK_TRACKING') &&
        can('SHIPMENTS:WRITE') &&
        (shipmentId || vendorSubmissionId) && (
          <Button
            disabled={busy}
            onClick={() =>
              operation.mutate(
                shipmentId
                  ? { kind: 'shipment', id: shipmentId }
                  : { kind: 'tracking', id: vendorSubmissionId! },
              )
            }
          >
            {t('orders.case.recheck')}
          </Button>
        )}
      {reasonCode === 'AMAZON_UPLOAD_FAILED' &&
        shipmentId &&
        allowed('REVIEW_AMAZON') &&
        ['ORDERS:READ', 'ORDERS:WRITE', 'SHIPMENTS:READ', 'SHIPMENTS:WRITE'].some(can) && (
          <>
            <Button onClick={() => setDialog('amazon')}>{t('orders.case.reviewAmazon')}</Button>
            {dialog === 'amazon' && (
              <PopupModal
                open
                width={1050}
                title={[t('orders.case.reviewAmazon'), row.orderExternalId]
                  .filter(Boolean)
                  .join(' · ')}
                footer={null}
                onCancel={close}
              >
                <Suspense fallback={<Spin />}>
                  <TrackingBatchHistory shopId={shopId} />
                </Suspense>
              </PopupModal>
            )}
          </>
        )}
    </Space>
  )
}
