import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SyncOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  listShipments,
  recheckSelectedShipments,
  type ShipmentParams,
} from '@/features/portal/shipments/api/shipmentApi'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import { canUseScopedPermission } from '@/shared/auth/permissions'
import { useFeedbackToast } from '@/shared/ui'

import {
  fulfillmentOrdersKey,
  listFulfillmentOrders,
  type FulfillmentOrdersParams,
} from '../api/fulfillmentApi'
import {
  canRecheckShipment,
  currentFulfillmentShipments,
  trackingProviders,
} from '../fulfillmentShipments'

type Props = { readonly account?: CurrentAccount } & (
  | { readonly source: 'fulfillment'; readonly params: FulfillmentOrdersParams }
  | { readonly source: 'shipments'; readonly params: ShipmentParams }
)

async function loadPage(props: Props, page: number) {
  if (props.source === 'shipments') {
    return listShipments({ ...props.params, page, limit: 100, status: 'TRACKING_PENDING' })
  }
  const { items, pagination } = await listFulfillmentOrders({
    ...props.params,
    page,
    limit: 100,
    progress: 'TRACKING_PENDING',
  })
  return {
    pagination,
    items: items.flatMap((order) =>
      currentFulfillmentShipments(order).map((row) => ({
        ...row,
        orderId: order.orderId,
        shopId: row.shopId || order.shopId,
      })),
    ),
  }
}

export function PendingVendorRecheck(props: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const toast = useFeedbackToast()
  const client = useQueryClient()
  const [progress, setProgress] = useState<string | null>(null)
  const vendor = trackingProviders.find((v) => v.value === props.params.provider)
  if (!vendor) return null

  const run = async () => {
    setProgress('')
    try {
      // Collect IDs before polling changes the pending list and shifts page boundaries.
      const orders = new Map<string, Set<string>>()
      for (let page = 1; ; page++) {
        const { items, pagination } = await loadPage(props, page)
        for (const row of items) {
          if (
            row.provider !== vendor.value ||
            row.status !== 'TRACKING_PENDING' ||
            !canRecheckShipment(row) ||
            !canUseScopedPermission(props.account, 'SHIPMENTS:WRITE', {
              scopeType: 'shop',
              scopeId: row.shopId,
            })
          )
            continue
          const ids = orders.get(row.orderId) ?? new Set<string>()
          ids.add(row.id)
          orders.set(row.orderId, ids)
        }
        if (page * pagination.limit >= pagination.total) break
      }
      let failed = 0
      let skipped = 0
      const groups = Array.from(orders.values())
      for (let start = 0; start < groups.length; start += 10) {
        setProgress(Math.floor(start / 10) + 1 + '/' + Math.ceil(groups.length / 10))
        const ids = groups.slice(start, start + 10).flatMap((group) => Array.from(group))
        for (let i = 0; i < ids.length; i += 100) {
          const { items } = await recheckSelectedShipments(ids.slice(i, i + 100), vendor.value)
          failed += items.filter((item) => item.status === 'FAILED').length
          skipped += items.filter((item) => item.status === 'SKIPPED').length
        }
      }
      const summary = t('pendingSummary', { total: orders.size, failed, skipped })
      if (failed || skipped) toast.warning(summary)
      else toast.success(summary)
    } catch {
      toast.error(t('pendingStopped'))
    } finally {
      setProgress(null)
      void client.invalidateQueries({ queryKey: fulfillmentOrdersKey })
      void client.invalidateQueries({ queryKey: shipmentKeys.all })
    }
  }
  return (
    <Button
      icon={<SyncOutlined aria-hidden />}
      loading={progress !== null}
      onClick={() => void run()}
    >
      {t('pendingVendor', { vendor: vendor.label })} {progress}
    </Button>
  )
}
