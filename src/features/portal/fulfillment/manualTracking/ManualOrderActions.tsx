import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Flex, Form, Input, Select, Typography } from 'antd'

import { FeedbackAlert, PopupModal, useFeedbackToast } from '@/shared/ui'

import type { FulfillmentOrder } from '../api/fulfillmentApi'
import { currentFulfillmentShipments } from '../fulfillmentShipments'
import {
  markSubmitted,
  saveTracking,
  useManualWrites,
  useShippingServices,
} from './manualTrackingApi'

type Action = 'submit' | 'add' | 'edit' | 'confirm'
type Target = {
  id: string
  vendorId?: string | null
  label: string
  trackingNumber?: string | null
  vendorShipMethod?: string | null
  vendorShipDate?: string | null
  updatedAt?: string
}
type Draft = { action: Action; targets: Target[]; orderId: string }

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
  const options: Record<Action, Target[]> = { submit: [], add: [], edit: [], confirm: [] }
  if (handoff) {
    for (const sub of order.submissions) {
      if (!sub.manual || sub.status !== 'READY') continue
      options.submit.push({
        id: sub.id,
        vendorId: sub.vendorId,
        label: [sub.vendorName, sub.sku, sub.orderItemId || sub.id].filter(Boolean).join(' · '),
      })
    }
  }
  if (tracking) {
    for (const ship of currentFulfillmentShipments(order)) {
      if (
        ship.provider !== 'MANUAL' ||
        !ship.updatedAt ||
        !['TRACKING_PENDING', 'SHIPPED'].includes(ship.status) ||
        ['SUBMITTED', 'CONFIRMED'].includes(ship.marketplaceConfirmationStatus ?? '')
      )
        continue
      const sub = order.submissions.find((item) => item.id === ship.vendorSubmissionId)
      const target = {
        ...ship,
        vendorId: sub?.vendorId,
        label: [
          sub?.vendorName,
          sub?.sku,
          ship.orderItemId,
          ship.vendorExternalOrderId,
          ship.trackingNumber,
        ]
          .filter(Boolean)
          .join(' · '),
      }
      if (ship.trackingNumber?.trim()) {
        options.edit.push(target)
        if (ship.status === 'TRACKING_PENDING') options.confirm.push(target)
      } else if (ship.status === 'TRACKING_PENDING') options.add.push(target)
    }
  }
  return (
    <Flex vertical align="start">
      {(Object.keys(options) as Action[]).map((action) =>
        options[action].length ? (
          <Button
            key={action}
            type="link"
            size="small"
            onClick={() =>
              setDraft({
                action,
                targets: options[action],
                orderId: order.externalOrderId || order.orderId,
              })
            }
          >
            {t(action)}
          </Button>
        ) : null,
      )}
      {draft && <ManualOrderDialog {...draft} close={() => setDraft(undefined)} />}
    </Flex>
  )
}

function ManualOrderDialog({ action, targets, orderId, close }: Draft & { close: () => void }) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.manual' })
  const toast = useFeedbackToast()
  const [selected, setSelected] = useState<Target[]>(targets.length === 1 ? targets : [])
  const first = selected[0]
  const [vendorOrder, setVendorOrder] = useState('')
  const [tracking, setTracking] = useState(first?.trackingNumber ?? '')
  const [method, setMethod] = useState(first?.vendorShipMethod ?? '')
  const [date, setDate] = useState(first?.vendorShipDate ?? '')
  const [note, setNote] = useState('')
  const [replace, setReplace] = useState(false)
  const handoff = action === 'submit'
  const confirming = action === 'confirm'
  const services = useShippingServices(!handoff)
  const writes = useManualWrites()
  const carrier = services.data?.[method]
  const valid =
    first &&
    (handoff ||
      (tracking.trim() &&
        carrier &&
        (!confirming || date) &&
        (!first.vendorShipDate || date) &&
        (action !== 'edit' || replace)))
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
                Boolean(target.trackingNumber?.trim()),
              ),
      })),
    )
    if (!failures.size) {
      toast.success(t('saved', { count: selected.length }))
      close()
    }
  }
  const submitText = handoff ? 'record' : date || confirming ? 'confirm' : 'saveLabel'
  return (
    <PopupModal
      open
      title={t(action) + ' · ' + orderId}
      onCancel={() => {
        if (!writes.isPending) close()
      }}
      okText={t(submitText)}
      confirmLoading={writes.isPending}
      okButtonProps={{ disabled: !valid || !!writes.data }}
      onOk={() => void save()}
      cancelButtonProps={{ disabled: writes.isPending }}
    >
      <Form layout="vertical" disabled={writes.isPending || !!writes.data}>
        <Form.Item label={t('items')}>
          <Flex vertical gap={4}>
            {targets.map((target) => {
              const checked = selected.includes(target)
              const incompatible =
                first &&
                (!first.vendorId ||
                  first.vendorId !== target.vendorId ||
                  first.trackingNumber !== target.trackingNumber ||
                  first.vendorShipMethod !== target.vendorShipMethod ||
                  first.vendorShipDate !== target.vendorShipDate)
              return targets.length === 1 ? (
                <Typography.Text key={target.id}>{target.label}</Typography.Text>
              ) : (
                <Checkbox
                  key={target.id}
                  checked={checked}
                  disabled={(!checked && incompatible) || writes.isPending || !!writes.data}
                  onChange={() => {
                    if (!first) {
                      setTracking(target.trackingNumber ?? '')
                      setMethod(target.vendorShipMethod ?? '')
                      setDate(target.vendorShipDate ?? '')
                      setReplace(false)
                    }
                    setSelected(
                      checked ? selected.filter((item) => item !== target) : [...selected, target],
                    )
                  }}
                >
                  {target.label}
                </Checkbox>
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
            <Form.Item label={t('tracking')} htmlFor="manual-tracking" required>
              <Input
                id="manual-tracking"
                maxLength={160}
                value={tracking}
                disabled={!first || confirming || writes.isPending || !!writes.data}
                onChange={(event) => setTracking(event.target.value)}
              />
            </Form.Item>
            <Form.Item label={t('method')} htmlFor="manual-method" required>
              <Select
                id="manual-method"
                showSearch={{ optionFilterProp: 'label' }}
                loading={services.isLoading}
                disabled={!first || confirming || writes.isPending || !!writes.data}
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
              required={confirming || Boolean(first?.vendorShipDate)}
              extra={t('dateHint')}
            >
              <Input
                id="manual-date"
                type="date"
                disabled={!first || writes.isPending || !!writes.data}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </Form.Item>
          </>
        )}
        <Form.Item label={t('note')} htmlFor="manual-note">
          <Input
            id="manual-note"
            maxLength={1000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Form.Item>
        {action === 'edit' && (
          <Checkbox checked={replace} onChange={(event) => setReplace(event.target.checked)}>
            {t('replace')}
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
