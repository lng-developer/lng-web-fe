import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Spin } from 'antd'
import { FeedbackAlert } from '@/shared/ui'
import type { OrderWorkbenchRow } from '../api/orderApi'
import { orderKeys, orderWorkbenchDetailParams } from '../api/orderKeys'
import { fetchOrderWorkbenchDetail } from '../api/orderWorkbenchDetailBatch'

export function OrderDetailLoader({
  orderId,
  children,
  onClose,
}: {
  readonly orderId: string
  readonly children: (row: OrderWorkbenchRow) => ReactNode
  readonly onClose?: () => void
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const params = orderWorkbenchDetailParams(orderId)
  const query = useQuery({
    queryKey: orderKeys.workbench(params),
    queryFn: ({ signal }) => fetchOrderWorkbenchDetail(client, orderId, signal),
    staleTime: 20_000,
    retry: false,
  })
  const row = query.data?.items.find((item) => item.order.id === orderId)
  if (row) return children(row)
  if (query.isPending) return <Spin size="small" />
  return (
    <FeedbackAlert
      type="error"
      title={t('orders.detailError')}
      action={
        <>
          <Button onClick={() => void query.refetch()}>{t('orders.actions.retry')}</Button>
          {onClose && <Button onClick={onClose}>{t('orders.actions.close')}</Button>}
        </>
      }
    />
  )
}
