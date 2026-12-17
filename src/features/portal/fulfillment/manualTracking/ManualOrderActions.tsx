import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckOutlined,
  EditOutlined,
  FileDoneOutlined,
  PlusOutlined,
  SwapOutlined,
} from '@ant-design/icons'
import { Button, Checkbox, Flex, Form, Input, Radio, Select, Tooltip, Typography } from 'antd'

import { FeedbackAlert, PopupModal, useFeedbackToast } from '@/shared/ui'

import type { FulfillmentOrder } from '../api/fulfillmentApi'
import {
  canManageManualTracking,
  currentFulfillmentShipments,
  trackingProviders,
} from '../fulfillmentShipments'
import {
  markSubmitted,
  saveTracking,
  useManualWrites,
  useShippingServices,
} from './manualTrackingApi'

type Action = 'submit' | 'add' | 'edit' | 'confirm' | 'update'
const actionIcons = {
  submit: <FileDoneOutlined aria-hidden />,
  add: <PlusOutlined aria-hidden />,
  edit: <EditOutlined aria-hidden />,
  confirm: <CheckOutlined aria-hidden />,
  update: <SwapOutlined aria-hidden />,
}
type Target = {
  id: string
  orderItemId?: string
  vendorId?: string | null
  label: string
  sku?: string | null
  trackingNumber?: string | null
  provider?: string | null
  vendorShipMethod?: string | null
  vendorShipDate?: string | null
  updatedAt?: string
}
type Draft = { action: Action; targets: Target[]; orderId: string; orderLabel: string }

export function ManualOrderActions({
  order,
  handoff,
  tracking,
}: {
  order: FulfillmentOrder
  handoff: boolean
  tracking: boolean
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.manual' })
  const [draft, setDraft] = useState<Draft>()
  const options: Record<Action, Target[]> = {
    submit: [],
    add: [],
    edit: [],
    confirm: [],
    update: [],
  }
  if (handoff) {
    for (const sub of order.submissions) {
      if (!sub.manual || sub.status !== 'READY') continue
      options.submit.push({
        id: sub.id,
        vendorId: sub.vendorId,
        label: [sub.vendorName || t('provider'), order.externalOrderId].filter(Boolean).join(' · '),
        sku: sub.sku,
        orderItemId: sub.orderItemId ?? undefined,
      })
    }
  }
  if (tracking) {
    for (const ship of currentFulfillmentShipments(order)) {
      if (!canManageManualTracking(ship)) continue
      const sub = order.submissions.find((item) => item.id === ship.vendorSubmissionId)
      if (ship.provider !== 'MANUAL' && sub && sub.status !== 'SUBMITTED') continue
      const confirmed = ship.marketplaceConfirmationStatus === 'CONFIRMED'
      const target = {
        ...ship,
        vendorId: sub?.vendorId,
        sku: sub?.sku,
        label: [
          sub?.vendorName ||
            trackingProviders.find(({ value }) => value === ship.provider)?.label ||
            t('provider'),
          order.externalOrderId || ship.vendorExternalOrderId,
        ]
          .filter(Boolean)
          .join(' · '),
      }
      if (confirmed) {
        if (ship.status === 'SHIPPED' && ship.trackingNumber?.trim()) options.update.push(target)
      } else if (ship.trackingNumber?.trim()) {
        options.edit.push(target)
        if (ship.status === 'TRACKING_PENDING') options.confirm.push(target)
      } else if (ship.status === 'TRACKING_PENDING') options.add.push(target)
    }
  }
  return (
    <Flex gap={6} wrap justify="center">
      {(Object.keys(options) as Action[]).map((action) =>
        options[action].length ? (
          <Tooltip key={action} title={t(action)}>
            <Button
              aria-label={t(action)}
              icon={actionIcons[action]}
              color={action === 'confirm' ? 'primary' : 'default'}
              variant="outlined"
              aria-haspopup="dialog"
              size="small"
              onClick={() =>
                setDraft({
                  action,
                  targets: options[action],
                  orderId: order.orderId,
                  orderLabel: order.externalOrderId || order.orderId,
                })
              }
            />
          </Tooltip>
        ) : null,
      )}
      {draft && <ManualOrderDialog {...draft} close={() => setDraft(undefined)} />}
    </Flex>
  )
}

function ManualOrderDialog({
  action,
  targets,
  orderId,
  orderLabel,
  close,
}: Draft & { close: () => void }) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.manual' })
  const toast = useFeedbackToast()
  const [selected, setSelected] = useState<Target[]>(targets.length === 1 ? targets : [])
  const first = selected[0]
  const updating = action === 'update'
  const Choice = updating ? Radio : Checkbox
  const [vendorOrder, setVendorOrder] = useState('')
  const [tracking, setTracking] = useState(updating ? '' : (first?.trackingNumber ?? ''))
  const [method, setMethod] = useState(first?.vendorShipMethod ?? '')
  const [date, setDate] = useState(first?.vendorShipDate ?? '')
  const [note, setNote] = useState('')
  const [replace, setReplace] = useState(false)
  const handoff = action === 'submit'
  const confirming = action === 'confirm'
  const services = useShippingServices(!handoff)
  const writes = useManualWrites(
    updating && first?.orderItemId ? { orderId, orderItemId: first.orderItemId } : undefined,
  )
  const carrier = services.data?.[method]
  const locked = writes.isPending || !!writes.data
  const needsConsent = action === 'edit' || updating
  const needsDate = confirming || updating || Boolean(first?.vendorShipDate)
  const unchanged =
    updating &&
    first &&
    tracking.trim().toUpperCase() === first.trackingNumber?.trim().toUpperCase()
  const valid =
    first &&
    (handoff ||
      (tracking.trim() &&
        carrier &&
        (!needsDate || date) &&
        (!updating || (!unchanged && note.trim())) &&
        (!needsConsent || replace)))
  const startDraft = (target: Target) => {
    setTracking(updating ? '' : (target.trackingNumber ?? ''))
    setMethod(target.vendorShipMethod ?? '')
    setDate(target.vendorShipDate ?? '')
    setReplace(false)
    if (updating) setNote('')
  }
  const save = async () => {
    if (!valid) return
    const failures = await writes.mutateAsync(
      selected.map((target) => ({
        id: target.id,
        save: () =>
          handoff
            ? markSubmitted(target.id, vendorOrder.trim(), note.trim())
            : saveTracking(
                { id: target.id, updatedAt: target.updatedAt! },
                {
                  carrier: carrier!,
                  trackingNumber: tracking.trim(),
                  vendorShipMethod: method,
                  shipDate: date,
                  note: note.trim(),
                },
                { replace: Boolean(target.trackingNumber?.trim()), reopenConfirmed: updating },
              ),
      })),
    )
    if (!failures.size) {
      toast.success(updating ? t('updateSaved') : t('saved', { count: selected.length }))
      close()
    }
  }
  const submitText = handoff ? 'record' : date || confirming ? 'confirm' : 'saveLabel'
  return (
    <PopupModal
      open
      title={t(action) + ' · ' + orderLabel}
      onCancel={() => {
        if (!writes.isPending) close()
      }}
      okText={t(updating ? 'update' : submitText)}
      confirmLoading={writes.isPending}
      okButtonProps={{ disabled: !valid || !!writes.data }}
      onOk={() => void save()}
      cancelButtonProps={{ disabled: writes.isPending }}
    >
      <Form layout="vertical" disabled={locked}>
        {!handoff && selected.some((target) => target.provider !== 'MANUAL') && (
          <FeedbackAlert type="info" title={t('vendorTrackingHint')} />
        )}
        <Form.Item label={t(updating && targets.length > 1 ? 'selectItem' : 'items')}>
          <Flex vertical gap={4}>
            {targets.map((target) => {
              const checked = selected.includes(target)
              if (targets.length === 1)
                return <Typography.Text key={target.id}>{target.label}</Typography.Text>
              const duplicate = targets.some(
                (item) => item !== target && item.label === target.label && item.sku === target.sku,
              )
              const hint = [
                target.sku,
                (!target.sku || duplicate) && '#' + (target.orderItemId || target.id).slice(-6),
              ]
                .filter(Boolean)
                .join(' · ')
              const incompatible =
                first &&
                (!first.vendorId ||
                  first.vendorId !== target.vendorId ||
                  first.trackingNumber !== target.trackingNumber ||
                  first.vendorShipMethod !== target.vendorShipMethod ||
                  first.vendorShipDate !== target.vendorShipDate)
              return (
                <Tooltip
                  key={target.id}
                  title={hint}
                  trigger={['hover', 'focus']}
                  placement="right"
                >
                  <span>
                    <Choice
                      name={updating ? 'manual-shipment' : undefined}
                      aria-label={target.label + ' · ' + hint}
                      checked={checked}
                      disabled={(!updating && !checked && incompatible) || locked}
                      onChange={() => {
                        if (updating || !first) startDraft(target)
                        setSelected(
                          updating
                            ? [target]
                            : checked
                              ? selected.filter((item) => item !== target)
                              : [...selected, target],
                        )
                      }}
                    >
                      {target.label}
                    </Choice>
                  </span>
                </Tooltip>
              )
            })}
          </Flex>
        </Form.Item>
        {handoff ? (
          <Form.Item label={t('vendorOrder')} htmlFor="manual-vendor-order" extra={t('external')}>
            <Input
              id="manual-vendor-order"
              maxLength={160}
              value={vendorOrder}
              onChange={(event) => setVendorOrder(event.target.value)}
            />
          </Form.Item>
        ) : (
          <>
            <Form.Item
              label={t(updating ? 'newTracking' : 'tracking')}
              htmlFor="manual-tracking"
              required
              extra={updating && first && t('currentTracking', { tracking: first.trackingNumber })}
              validateStatus={unchanged ? 'error' : undefined}
              help={unchanged && t('differentTracking')}
            >
              <Input
                id="manual-tracking"
                maxLength={160}
                value={tracking}
                disabled={!first || confirming || locked}
                onChange={(event) => setTracking(event.target.value)}
              />
            </Form.Item>
            <Form.Item label={t('method')} htmlFor="manual-method" required>
              <Select
                id="manual-method"
                showSearch={{ optionFilterProp: 'label' }}
                loading={services.isLoading}
                disabled={!first || confirming || locked}
                value={method || undefined}
                options={Object.keys(services.data ?? {}).map((value) => ({ value, label: value }))}
                onChange={setMethod}
              />
              {carrier && (
                <Typography.Text type="secondary">
                  {t('carrier')} · {carrier}
                </Typography.Text>
              )}
              {services.isError && <FeedbackAlert type="error" title={t('serviceError')} />}
            </Form.Item>
            <Form.Item
              label={t('date')}
              htmlFor="manual-date"
              required={needsDate}
              extra={!updating && t('dateHint')}
            >
              <Input
                id="manual-date"
                type="date"
                disabled={!first || locked}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </Form.Item>
          </>
        )}
        <Form.Item
          label={t(updating ? 'reason' : 'note')}
          htmlFor="manual-note"
          required={updating}
        >
          <Input
            id="manual-note"
            disabled={locked || (updating && !first)}
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Form.Item>
        {needsConsent && (
          <Checkbox
            checked={replace}
            disabled={locked || (updating && !first)}
            onChange={(event) => setReplace(event.target.checked)}
          >
            {t(updating ? 'reopen' : 'replace')}
          </Checkbox>
        )}
      </Form>
      {writes.data?.size ? (
        <FeedbackAlert
          type="error"
          title={t('outcome', {
            saved: selected.length - writes.data.size,
            failed: writes.data.size,
          })}
          description={selected
            .filter((item) => writes.data?.has(item.id))
            .map((item) => item.label + ' · ' + (writes.data?.get(item.id) || t('failed')))
            .join('; ')}
        />
      ) : null}
    </PopupModal>
  )
}
