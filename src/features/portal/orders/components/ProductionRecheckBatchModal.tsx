import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Progress, Space, Table, Tag, Typography } from 'antd'

import { syncPollingActivity } from '@/shared/activity'
import { FeedbackAlert, PopupModal } from '@/shared/ui'
import { recheckProduction } from '../api/orderApi'
import { orderKeys } from '../api/orderKeys'
import type { ProductionRecheckEntry } from './productionRecheckBatch'

export function ProductionRecheckBatchModal({
  entries: initialEntries,
  onClose,
}: {
  entries: ProductionRecheckEntry[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [entries, setEntries] = useState(initialEntries)
  const [started, setStarted] = useState(false)
  const [running, setRunning] = useState(false)
  const alive = useRef(true)
  const lock = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const eligible = entries.filter((entry) => entry.state !== 'skipped').length
  const finished = entries.filter((entry) =>
    ['success', 'blocked', 'error'].includes(entry.state),
  ).length
  const update = (itemId: string, change: Partial<ProductionRecheckEntry>) => {
    if (alive.current)
      setEntries((current) =>
        current.map((entry) => (entry.itemId === itemId ? { ...entry, ...change } : entry)),
      )
  }
  const start = async () => {
    if (lock.current) return
    lock.current = true
    setStarted(true)
    setRunning(true)
    const pending = initialEntries.filter((item) => item.state === 'pending')
    const activityId = `order-production-recheck-${Date.now()}`
    const activityTitle = t('activity.batchOrderProductionRecheck')
    let done = 0
    if (pending.length > 0) {
      syncPollingActivity({
        id: activityId,
        kind: 'batch',
        title: activityTitle,
        status: 'running',
        percent: 0,
        detail: t('activity.progressItems', { done: 0, total: pending.length }),
        routeTo: '/portal/orders',
      })
    }
    try {
      // Sequential requests use the existing idempotent per-item queue and avoid a polling burst.
      for (const entry of pending) {
        if (!alive.current) break
        update(entry.itemId, { state: 'running' })
        try {
          const result = (await recheckProduction(entry.itemId)) as {
            status?: string
            blockers?: string[]
          } | null
          if (!result?.status) throw new Error(t('orders.productionBatch.unknownResult'))
          const blocked = result.status === 'BLOCKED' || Boolean(result.blockers?.length)
          update(entry.itemId, {
            state: blocked ? 'blocked' : 'success',
            detail: result.blockers?.length ? result.blockers.join(', ') : result.status,
          })
        } catch (error) {
          update(entry.itemId, {
            state: 'error',
            detail:
              error instanceof Error ? error.message : t('orders.productionBatch.unknownResult'),
          })
        }
        done += 1
        syncPollingActivity({
          id: activityId,
          kind: 'batch',
          title: activityTitle,
          status: 'running',
          percent: Math.round((done / pending.length) * 100),
          detail: t('activity.progressItems', { done, total: pending.length }),
          routeTo: '/portal/orders',
        })
      }
    } finally {
      if (pending.length > 0) {
        const completedAll = done >= pending.length
        syncPollingActivity({
          id: activityId,
          kind: 'batch',
          title: activityTitle,
          status: completedAll ? 'done' : 'error',
          percent: completedAll ? 100 : Math.round((done / pending.length) * 100),
          detail: t('activity.progressItems', { done, total: pending.length }),
          routeTo: '/portal/orders',
        })
      }
      if (alive.current) setRunning(false)
      void queryClient.invalidateQueries({ queryKey: orderKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['production'] })
    }
  }
  return (
    <PopupModal
      open
      centered
      width={900}
      title={t('orders.productionBatch.title')}
      closable={!running}
      keyboard={!running}
      maskClosable={!running}
      onCancel={() => {
        if (!running) onClose()
      }}
      footer={
        <Space>
          <Button disabled={running} onClick={onClose}>
            {t('orders.productionBatch.close')}
          </Button>
          {!started && (
            <Button type="primary" disabled={!eligible} onClick={() => void start()}>
              {t('orders.productionBatch.start', { count: eligible })}
            </Button>
          )}
        </Space>
      }
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <FeedbackAlert type="info" title={t('orders.productionBatch.hint')} />
        <Typography.Text role="status" aria-live="polite">
          {t('orders.productionBatch.summary', {
            total: entries.length,
            eligible,
            success: entries.filter((e) => e.state === 'success').length,
            blocked: entries.filter((e) => e.state === 'blocked').length,
            error: entries.filter((e) => e.state === 'error').length,
            skipped: entries.filter((e) => e.state === 'skipped').length,
          })}
        </Typography.Text>
        {started && (
          <Progress
            percent={eligible ? Math.round((finished / eligible) * 100) : 100}
            status={running ? 'active' : 'normal'}
          />
        )}
        <Table
          size="small"
          rowKey="itemId"
          dataSource={entries}
          pagination={false}
          scroll={{ y: 360, x: 700 }}
          columns={[
            { title: t('orders.productionBatch.order'), dataIndex: 'order', width: 180 },
            { title: t('orders.productionBatch.sku'), dataIndex: 'sku', width: 180 },
            {
              title: t('orders.productionBatch.status'),
              width: 130,
              render: (_, entry) => (
                <Tag
                  color={
                    entry.state === 'success'
                      ? 'success'
                      : entry.state === 'error'
                        ? 'error'
                        : entry.state === 'blocked'
                          ? 'warning'
                          : 'default'
                  }
                >
                  {t(`orders.productionBatch.states.${entry.state}`)}
                </Tag>
              ),
            },
            {
              title: t('orders.productionBatch.detail'),
              render: (_, entry) =>
                entry.reason
                  ? t(`orders.productionBatch.reasons.${entry.reason}`)
                  : entry.detail || '—',
            },
          ]}
        />
      </Space>
    </PopupModal>
  )
}
