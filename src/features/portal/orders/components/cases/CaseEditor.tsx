import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Input, Select, Space, Typography, Checkbox } from 'antd'
import type { OrderCase, OrderCaseInput } from '../../api/orderApi'
import { formatCaseSeverityLabel, formatCaseTypeLabel } from '../../pages/orderPresentation'
import styles from '../../pages/OrderWorkbenchPage.module.scss'
const CASE_TYPES: OrderCaseInput['caseType'][] = [
  'REFUND',
  'RETURN',
  'REPLACEMENT',
  'ADDRESS',
  'CUSTOMIZATION',
  'SHIPMENT',
  'OTHER',
]
const CASE_SEVERITIES: OrderCase['severity'][] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

const emptyCase = (orderId: string): OrderCaseInput => ({
  orderId,
  caseType: 'OTHER',
  severity: 'MEDIUM',
  title: '',
  description: '',
})

export function CaseEditor({
  orderId,
  row,
  pending,
  onCancel,
  onSave,
  onChange,
}: {
  readonly orderId: string
  readonly row?: OrderCase
  readonly pending: boolean
  readonly onCancel: () => void
  readonly onSave: (input: OrderCaseInput) => void
  readonly onChange: () => void
}) {
  const { t } = useTranslation()
  const [form, update] = useState<OrderCaseInput>(() =>
    row && row.caseType !== 'VENDOR_SUBMISSION'
      ? {
          orderId,
          caseType: row.caseType,
          severity: row.severity,
          title: row.title,
          description: row.description ?? '',
          blocking: row.source === 'MANUAL' ? row.blocking : undefined,
        }
      : emptyCase(orderId),
  )
  function setForm(next: (prev: OrderCaseInput) => OrderCaseInput) {
    onChange()
    update(next)
  }
  return (
    <div className={styles.modalForm}>
      <div className={styles.caseGrid}>
        <label>
          <Typography.Text>{t('orders.case.type')}</Typography.Text>
          <Select
            value={form.caseType}
            options={CASE_TYPES.map((caseType) => ({
              value: caseType,
              label: formatCaseTypeLabel(caseType, t),
            }))}
            onChange={(caseType) => setForm((current) => ({ ...current, caseType }))}
          />
        </label>
        <label>
          <Typography.Text>{t('orders.case.severity')}</Typography.Text>
          <Select
            value={form.severity}
            options={CASE_SEVERITIES.map((severity) => ({
              value: severity,
              label: formatCaseSeverityLabel(severity, t),
            }))}
            onChange={(severity) => setForm((current) => ({ ...current, severity }))}
          />
        </label>
      </div>
      <label>
        <Typography.Text>{t('orders.case.title')}</Typography.Text>
        <Input
          value={form.title}
          onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
        />
      </label>
      <label>
        <Typography.Text>{t('orders.case.description')}</Typography.Text>
        <Input.TextArea
          value={form.description}
          onChange={(event) =>
            setForm((current) => ({ ...current, description: event.target.value }))
          }
        />
      </label>

      {(!row || row.source === 'MANUAL') && (
        <Checkbox
          checked={form.blocking ?? true}
          onChange={(e) => setForm((prev) => ({ ...prev, blocking: e.target.checked }))}
        >
          {t('orders.case.blocking')}
        </Checkbox>
      )}
      <Space>
        <Button disabled={pending} onClick={onCancel}>
          {t('orders.actions.cancelEdit')}
        </Button>
        <Button
          type="primary"
          loading={pending}
          disabled={!form.title.trim()}
          onClick={() => onSave(row ? form : { ...form, blocking: form.blocking ?? true })}
        >
          {t(row ? 'orders.actions.updateCase' : 'orders.actions.createCase')}
        </Button>
      </Space>
    </div>
  )
}
