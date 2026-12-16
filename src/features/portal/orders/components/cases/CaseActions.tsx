import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Flex, Space, Spin } from 'antd'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { workspaceRouteLinks } from '@/app/router/workspaceRoutes'
import { normalizeApiError } from '@/shared/api'
import { canUseScopedPermission } from '@/shared/auth/permissions'
import { FeedbackAlert, PopupModal, ReasonModal, useFeedbackToast } from '@/shared/ui'
import { retryVendorSubmission } from '@/features/portal/vendor-submissions/api/vendorSubmissionApi'
import { vendorSubmissionKeys } from '@/features/portal/vendor-submissions/api/vendorSubmissionKeys'
import { recheckShipment, recheckVendorTracking } from '@/features/portal/shipments/api/shipmentApi'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import { invalidateOrderCases } from '../../hooks/invalidateOrderCases'
import type { OrderCase, CaseAction } from '../../api/orderApi'
import { OrderAddressModal } from '../OrderAddressModal'
import { OrderDetailLoader } from '../OrderDetailLoader'
import { FulfillmentInlineEditor } from '../../pages/FulfillmentInlineEditor'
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
  const [dialog, setDialog] = useState<'retry' | 'address' | 'amazon' | 'remap'>()
  const [confirmed, setConfirmed] = useState(false)
  function openVendorDialog(kind: 'retry' | 'remap') {
    setConfirmed(false)
    setDialog(kind)
  }
  const { shopId, vendorSubmissionId, shipmentId, orderItemId, orderId, reasonCode } = row
  const can = (permission: string) =>
    canUseScopedPermission(account, permission, { scopeType: 'shop', scopeId: shopId })
  const allowed = (action: CaseAction) => row.allowedActions?.includes(action)
  const refresh = () => invalidateOrderCases(client, { orderId, caseId: row.id })
  const mutationKey = ['case-action', vendorSubmissionId || shipmentId || row.id]
  const operation = useMutation({
    mutationKey,
    retry: false,
    mutationFn: async (
      action:
        | { kind: 'retry'; id: string; reason: string; resend: true }
        | { kind: 'shipment' | 'tracking'; id: string },
    ) => {
      if (action.kind === 'retry')
        return retryVendorSubmission(action.id, action.reason, action.resend)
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
  const vendorCase =
    row.caseType === 'VENDOR_SUBMISSION' &&
    orderItemId &&
    vendorSubmissionId &&
    row.scopeType === 'SUBMISSION' &&
    row.scopeId === vendorSubmissionId
  const confirmation = vendorCase && (dialog === 'retry' || dialog === 'remap') && (
    <Flex vertical gap="small">
      <div>
        {[
          row.orderExternalId || orderId,
          row.sku,
          row.vendorName,
          t('orders.case.item') + ' ' + orderItemId,
          t('orders.case.submission') + ' ' + vendorSubmissionId,
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      <Checkbox
        checked={confirmed}
        disabled={busy}
        onChange={(event) => setConfirmed(event.target.checked)}
      >
        {t(dialog === 'retry' ? 'orders.case.verifyResend' : 'orders.case.verifyRemap')}
      </Checkbox>
    </Flex>
  )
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
      {vendorCase &&
        ['VENDOR_OUT_OF_STOCK', 'VENDOR_SELECTION_CHANGED'].includes(reasonCode) &&
        allowed('REMAP') &&
        can('MAPPING:WRITE') && (
          <>
            <Button disabled={busy} onClick={() => openVendorDialog('remap')}>
              {t('orders.case.remap')}
            </Button>
            {dialog === 'remap' && (
              <PopupModal open title={t('orders.case.remap')} footer={null} onCancel={close}>
                <OrderDetailLoader orderId={orderId} onClose={close}>
                  {({ order, items }) => {
                    const item = items.find((line) => line.item.id === orderItemId)
                    if ((order.shopId ?? order.shop?.id) !== shopId || !item)
                      return <FeedbackAlert type="error" title={t('orders.case.denied')} />
                    return (
                      <Flex vertical gap="small">
                        {confirmation}
                        <FulfillmentInlineEditor
                          canWrite={!busy}
                          applyDisabled={!confirmed}
                          item={item}
                          order={order}
                          onSettled={async (error) => {
                            if (error && normalizeApiError(error).status !== 409) return
                            close()
                            if (error) onError?.(409)
                            await Promise.all([
                              invalidateOrderCases(client, {
                                orderId,
                                caseId: row.id,
                                workbench: Boolean(error),
                              }),
                              client.invalidateQueries({ queryKey: vendorSubmissionKeys.all }),
                            ])
                          }}
                        />
                      </Flex>
                    )
                  }}
                </OrderDetailLoader>
              </PopupModal>
            )}
          </>
        )}
      {vendorCase &&
        ['VENDOR_SUBMIT_FAILED', 'VENDOR_OUT_OF_STOCK'].includes(reasonCode) &&
        allowed('RETRY_VENDOR') &&
        can('VENDOR_SUBMISSIONS:WRITE') && (
          <>
            <Button disabled={busy} onClick={() => openVendorDialog('retry')}>
              {t('orders.case.retryVendor')}
            </Button>
            {dialog === 'retry' && (
              <ReasonModal
                open
                title={t('orders.case.retryVendor')}
                description={confirmation}
                confirmDisabled={!confirmed}
                placeholder={t('orders.case.retryReason')}
                confirmText={t('orders.case.confirmRetry')}
                loading={busy}
                onCancel={close}
                onConfirm={(reason) => {
                  if (!confirmed || busy || client.isMutating({ mutationKey })) return
                  operation.mutate({
                    kind: 'retry',
                    id: vendorSubmissionId,
                    reason,
                    resend: confirmed,
                  })
                }}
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
