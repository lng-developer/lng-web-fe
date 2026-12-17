import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SyncOutlined } from '@ant-design/icons'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Collapse, Flex, Progress, Tag, Typography } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  listShipments,
  recheckSelectedShipments,
  type ShipmentParams,
} from '@/features/portal/shipments/api/shipmentApi'
import { shipmentKeys } from '@/features/portal/shipments/api/shipmentKeys'
import { syncPollingActivity } from '@/shared/activity'
import { canUseScopedPermission, canActionAccess } from '@/shared/auth/permissions'
import i18n from '@/shared/i18n/i18n'
import { PopupModal, useFeedbackToast } from '@/shared/ui'

import { fulfillmentOrdersKey } from '../api/fulfillmentApi'
import { canRecheckShipment, trackingProviders } from '../fulfillmentShipments'

type Props = { readonly account?: CurrentAccount; readonly params: ShipmentParams }

type Order = { label: string; ids: Set<string> }
type Run = {
  vendor: string
  batches: Order[][]
  completed: number
  phase: 'loading' | 'running' | 'stopped' | 'done'
  results: Map<string, string>
}

export function PendingVendorRecheck(props: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const toast = useFeedbackToast()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const [progress, setProgress] = useState<Run>()
  const busy = progress?.phase === 'loading' || progress?.phase === 'running'
  const vendor = trackingProviders.find((v) => v.value === props.params.provider)
  if (!vendor) return null

  const run = async () => {
    const activityId = `pending-vendor-recheck-${vendor.value}`
    const activityTitle = `${i18n.t('activity.batchShipmentRecheck')} · ${vendor.label}`
    const state: Run = {
      vendor: vendor.label,
      batches: [],
      completed: 0,
      phase: 'loading',
      results: new Map(),
    }
    setOpen(true)
    setProgress({ ...state })
    syncPollingActivity({
      id: activityId,
      kind: 'batch',
      title: activityTitle,
      status: 'running',
      percent: null,
      detail: i18n.t('activity.processing'),
      routeTo: '/portal/shipments',
    })
    try {
      // Collect IDs before polling changes the pending list and shifts page boundaries.
      const orders = new Map<string, Order>()
      for (let page = 1; ; page++) {
        const { items, pagination } = await listShipments({
          ...props.params,
          page,
          limit: 100,
          status: 'TRACKING_PENDING',
        })
        for (const row of items) {
          if (
            row.provider !== vendor.value ||
            row.status !== 'TRACKING_PENDING' ||
            !canRecheckShipment(row) ||
            !(
              canActionAccess(
                props.account,
                'SHIPMENTS:RECHECK',
                canUseScopedPermission(props.account, 'SHIPMENTS:WRITE', {
                  scopeType: 'shop',
                  scopeId: row.shopId,
                }),
                { scopeType: 'shop', scopeId: row.shopId },
              ) &&
              canActionAccess(props.account, 'SHIPMENTS:BULK_RECHECK', true, {
                scopeType: 'shop',
                scopeId: row.shopId,
              })
            )
          )
            continue
          const entry = orders.get(row.orderId) ?? {
            label: row.externalOrderId || row.orderId,
            ids: new Set<string>(),
          }
          entry.ids.add(row.id)
          orders.set(row.orderId, entry)
        }
        if (page * pagination.limit >= pagination.total) break
      }
      let failed = 0
      let skipped = 0
      const groups = Array.from(orders.values())
      for (let start = 0; start < groups.length; start += 10) {
        state.batches.push(groups.slice(start, start + 10))
      }
      state.phase = 'running'
      for (const batch of state.batches) {
        setProgress({ ...state })
        const ids = batch.flatMap((group) => Array.from(group.ids))
        for (let i = 0; i < ids.length; i += 100) {
          const { items } = await recheckSelectedShipments(ids.slice(i, i + 100), vendor.value)
          for (const item of items) state.results.set(item.shipmentId, item.status)
          failed += items.filter((item) => item.status === 'FAILED').length
          skipped += items.filter((item) => item.status === 'SKIPPED').length
        }
        state.completed++
        syncPollingActivity({
          id: activityId,
          kind: 'batch',
          title: activityTitle,
          status: 'running',
          percent: Math.round((state.completed / state.batches.length) * 100),
          detail: i18n.t('activity.progressItems', {
            done: state.completed,
            total: state.batches.length,
          }),
          routeTo: '/portal/shipments',
        })
      }
      state.phase = 'done'
      const summary = t('pendingSummary', { total: orders.size, failed, skipped })
      syncPollingActivity({
        id: activityId,
        kind: 'batch',
        title: activityTitle,
        status: 'done',
        percent: 100,
        detail: summary,
        routeTo: '/portal/shipments',
      })
      if (failed || skipped) toast.warning(summary)
      else toast.success(summary)
    } catch {
      state.phase = 'stopped'
      syncPollingActivity({
        id: activityId,
        kind: 'batch',
        title: activityTitle,
        status: 'error',
        percent: null,
        detail: t('pendingStopped'),
        routeTo: '/portal/shipments',
      })
      toast.error(t('pendingStopped'))
    } finally {
      setProgress({ ...state })
      void client.invalidateQueries({ queryKey: fulfillmentOrdersKey })
      void client.invalidateQueries({ queryKey: shipmentKeys.all })
    }
  }
  return (
    <>
      <Button
        icon={<SyncOutlined spin={busy} aria-hidden />}
        onClick={() => (busy ? setOpen(true) : void run())}
      >
        {busy && progress
          ? progress.vendor +
            ' · ' +
            (progress.phase === 'loading'
              ? t('polling.loading')
              : progress.completed + 1 + '/' + progress.batches.length)
          : t('pendingVendor', { vendor: vendor.label })}
      </Button>
      {progress && (
        <>
          {!busy && <Button onClick={() => setOpen(true)}>{t('polling.title')}</Button>}
          <PopupModal
            open={open}
            onCancel={() => setOpen(false)}
            footer={null}
            width={620}
            title={t('polling.title') + ' · ' + progress.vendor}
          >
            <PollingDetails run={progress} />
          </PopupModal>
        </>
      )}
    </>
  )
}

function PollingDetails({ run }: { readonly run: Run }) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.polling' })
  const { phase, batches, completed, results } = run
  const total = batches.flat().length
  const done = batches.slice(0, completed).flat().length
  const stopped = phase === 'stopped'
  if (!total)
    return (
      <div role="status">{t(stopped ? 'stopped' : phase === 'loading' ? 'loading' : 'empty')}</div>
    )
  return (
    <Flex vertical gap={12}>
      <Typography.Text strong role="status">
        {t('count', { done, total })}
      </Typography.Text>
      <Progress
        percent={Math.floor((done * 100) / total)}
        status={stopped ? 'exception' : phase === 'done' ? 'normal' : 'active'}
      />
      {phase === 'running' && <Typography.Text type="secondary">{t('hint')}</Typography.Text>}
      <Collapse
        accordion
        items={batches.map((batch, index) => {
          const status =
            index < completed
              ? 'checked'
              : index === completed
                ? stopped
                  ? 'stopped'
                  : 'running'
                : stopped
                  ? 'notRun'
                  : 'waiting'
          const rows = batch.map((order) => {
            const values = Array.from(order.ids, (id) => results.get(id))
            const outcome = values.includes('FAILED')
              ? 'failed'
              : values.includes(undefined)
                ? status
                : values.includes('SKIPPED')
                  ? 'skipped'
                  : 'checked'
            return { order, outcome }
          })
          const failed = rows.filter((row) => row.outcome === 'failed').length
          const skipped = rows.filter((row) => row.outcome === 'skipped').length
          return {
            key: index,
            label: (
              <Flex gap={8} align="center" wrap>
                <strong>{t('batch', { number: index + 1 })}</strong>
                <Tag
                  color={
                    status === 'running' ? 'processing' : status === 'stopped' ? 'error' : 'default'
                  }
                >
                  {t(status)}
                </Tag>
                {failed + skipped > 0 && (
                  <Typography.Text type="warning">
                    {t('issues', { failed, skipped })}
                  </Typography.Text>
                )}
              </Flex>
            ),
            children: (
              <Flex vertical gap={8}>
                {rows.map(({ order, outcome }) => (
                  <Flex key={Array.from(order.ids)[0]} justify="space-between">
                    <Typography.Text copyable>{order.label}</Typography.Text>
                    <Tag
                      color={
                        outcome === 'failed'
                          ? 'error'
                          : outcome === 'skipped'
                            ? 'warning'
                            : outcome === 'checked'
                              ? 'success'
                              : 'default'
                      }
                    >
                      {t(outcome)}
                    </Tag>
                  </Flex>
                ))}
              </Flex>
            ),
          }
        })}
      />
    </Flex>
  )
}
