import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UploadOutlined } from '@ant-design/icons'
import { useMutation } from '@tanstack/react-query'
import {
  Button,
  Checkbox,
  Flex,
  Input,
  Select,
  Typography,
  Upload,
  type TableColumnsType,
} from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { FeedbackAlert, PopupModal, StatusTag } from '@/shared/ui'

import {
  type Candidate,
  previewTracking,
  readTrackingFile,
  useManualWrites,
  useShippingServices,
  saveTracking,
} from './manualTrackingApi'
import { normalizeShipDate, parseTrackingText, type TrackingRow } from './spreadsheet'

function itemLabel(item: Candidate) {
  return [item.vendorName, item.sku, item.orderItemId, item.vendorExternalOrderId, item.shopId]
    .filter(Boolean)
    .join(' · ')
}

export function TrackingImportDialog({
  shopId,
  onClose,
}: {
  shopId?: string
  onClose: () => void
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.manual' })
  const [text, setText] = useState('')
  const [rows, setRows] = useState<TrackingRow[]>([])
  const [showVendorOrder, setShowVendorOrder] = useState(false)
  const services = useShippingServices()
  const writes = useManualWrites()
  const preview = useMutation({
    mutationFn: async (file?: File) => {
      const input = file
        ? await readTrackingFile(file)
        : rows.length
          ? rows.map((row) => ({ ...row, shipDate: normalizeShipDate(row.shipDate) }))
          : parseTrackingText(text)
      if (!input.length) throw new Error('INVALID_SPREADSHEET')
      if (!rows.length) setShowVendorOrder(input.some((row) => !!row.vendorExternalOrderId))
      setRows(input)
      return previewTracking(input, shopId)
    },
    meta: { skipGlobalToast: true },
  })
  const busy = preview.isPending || writes.isPending
  const disabled = busy || !!writes.data
  const records = rows.map((row, index) => {
    const match = preview.data?.[index]
    const candidate =
      match?.issue === null && match.candidates.length === 1 ? match.candidates[0] : undefined
    const valid =
      candidate?.updatedAt &&
      !candidate.trackingNumber &&
      (!row.shipmentId || candidate.id === row.shipmentId)
        ? candidate
        : undefined
    return { row, index, match, valid }
  })
  const validRows = records.flatMap(({ row, valid }) =>
    valid ? [{ id: valid.id, save: () => saveTracking(valid, row) }] : [],
  )
  function edit(index: number, change: Partial<TrackingRow>) {
    preview.reset()
    setRows(rows.map((row, i) => (i === index ? { ...row, ...change } : row)))
  }
  type RecordRow = (typeof records)[number]
  const fields = {
    externalOrderId: 'order',
    vendorExternalOrderId: 'vendorOrder',
    carrier: 'carrier',
    vendorShipMethod: 'method',
    trackingNumber: 'tracking',
    shipDate: 'date',
  } as const
  function inputColumn(
    field: keyof typeof fields,
    width: number,
    title = t(fields[field]),
  ): TableColumnsType<RecordRow>[number] {
    return {
      key: field,
      title,
      align: 'left',
      width,
      render: (_: unknown, { row, index }: RecordRow) => {
        const label = t(fields[field]) + ' ' + (index + 1)
        if (field === 'vendorShipMethod')
          return (
            <Select
              aria-label={label}
              size="small"
              style={{ width: '100%' }}
              showSearch={{ optionFilterProp: 'label' }}
              popupMatchSelectWidth={false}
              value={row[field] || undefined}
              disabled={disabled}
              loading={services.isLoading}
              options={Object.keys(services.data ?? {}).map((value) => ({ value, label: value }))}
              onChange={(value) =>
                edit(index, { vendorShipMethod: value, carrier: services.data?.[value] ?? '' })
              }
            />
          )
        return (
          <Input
            aria-label={label}
            size="small"
            value={row[field]}
            disabled={disabled}
            onChange={(event) =>
              edit(index, {
                [field]: event.target.value,
                ...((field === 'externalOrderId' || field === 'vendorExternalOrderId') && {
                  shipmentId: undefined,
                }),
              })
            }
          />
        )
      },
    }
  }
  const columns: TableColumnsType<RecordRow> = [
    { key: 'line', title: '#', width: 44, render: (_, record) => record.index + 1 },
    inputColumn('externalOrderId', 198),
    ...(showVendorOrder ? [inputColumn('vendorExternalOrderId', 150)] : []),
    {
      key: 'item',
      title: t('matchedItem'),
      width: 182,
      align: 'left',
      render: (_, { match, row, valid }) => {
        const item = match?.candidates.length === 1 ? match.candidates[0] : undefined
        if (!item) return '—'
        const apiProvider = item.provider && item.provider !== 'MANUAL' ? item.provider : null
        const details = [
          item.vendorName || apiProvider,
          !row.vendorExternalOrderId && item.vendorExternalOrderId,
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <Flex vertical gap={2} style={{ overflowWrap: 'anywhere' }}>
            {item.sku && <Typography.Text strong>{item.sku}</Typography.Text>}
            {details && <Typography.Text>{details}</Typography.Text>}
            {valid && apiProvider && (
              <StatusTag status="processing">{t('awaitingVendor')}</StatusTag>
            )}
            {!item.sku && !details && '—'}
          </Flex>
        )
      },
    },
    inputColumn('carrier', 108, t('carrierShort')),
    inputColumn('vendorShipMethod', 226),
    inputColumn('trackingNumber', 240),
    inputColumn('shipDate', 132, t('dateShort')),
    {
      key: 'result',
      width: 158,
      title: t('result'),
      align: 'left',
      render: (_, { row, index, match, valid }) => {
        if (!match) return <Typography.Text type="secondary">{t('needsPreview')}</Typography.Text>
        if (valid) {
          const failed = writes.data?.has(valid.id)
          return (
            <StatusTag status={failed ? 'critical' : writes.data ? 'operational' : 'processing'}>
              {failed
                ? writes.data?.get(valid.id) || t('failed')
                : writes.data
                  ? t('done')
                  : row.shipDate
                    ? t('dispatch')
                    : t('label')}
            </StatusTag>
          )
        }
        return (
          <Flex vertical gap={4}>
            <Typography.Text type="danger">
              {t('issues.' + (match.issue ?? 'LOCKED'), { defaultValue: t('failed') })}
            </Typography.Text>
            {match.issue === 'AMBIGUOUS' && (
              <Select
                size="small"
                aria-label={t('selectItem') + ' ' + (index + 1)}
                placeholder={t('selectItem')}
                disabled={disabled}
                popupMatchSelectWidth={false}
                options={match.candidates.map((item) => ({
                  value: item.id,
                  label: itemLabel(item),
                }))}
                onChange={(shipmentId) => edit(index, { shipmentId })}
              />
            )}
          </Flex>
        )
      },
    },
  ]
  return (
    <PopupModal
      open
      width={rows.length && showVendorOrder ? 1500 : 1350}
      title={t('import')}
      onCancel={() => {
        if (!busy) onClose()
      }}
      footer={
        <Flex justify="end" gap={8} wrap>
          <Button disabled={busy} onClick={onClose}>
            {t('close')}
          </Button>
          {rows.length > 0 && (
            <Button
              disabled={busy}
              onClick={() => {
                setText('')
                setRows([])
                preview.reset()
                writes.reset()
              }}
            >
              {t('reset')}
            </Button>
          )}
          {!writes.data &&
            (!preview.data ? (
              <Button
                type="primary"
                loading={preview.isPending}
                disabled={!rows.length && !text.trim()}
                onClick={() => preview.mutate(undefined)}
              >
                {t('preview')}
              </Button>
            ) : (
              <Button
                type="primary"
                loading={writes.isPending}
                disabled={!validRows.length}
                onClick={() => writes.mutate(validRows)}
              >
                {t('apply', { count: validRows.length })}
              </Button>
            ))}
        </Flex>
      }
    >
      <Flex vertical gap={12}>
        <Typography.Text>{t('dateHint')}</Typography.Text>
        {records.some(({ valid }) => valid?.provider && valid.provider !== 'MANUAL') && (
          <FeedbackAlert type="info" title={t('vendorTrackingHint')} />
        )}
        {!rows.length ? (
          <>
            <Typography.Text type="secondary">{t('format')}</Typography.Text>
            <Typography.Text strong>
              {Object.values(fields)
                .map((key) => t(key))
                .join(' · ')}
            </Typography.Text>
            <Input.TextArea
              rows={6}
              aria-label={t('paste')}
              placeholder={t('paste')}
              value={text}
              disabled={busy}
              onChange={(event) => setText(event.target.value)}
            />
            <Upload
              accept=".csv,.tsv,.xlsx"
              showUploadList={false}
              disabled={busy}
              beforeUpload={(file) => {
                preview.mutate(file)
                return false
              }}
            >
              <Button icon={<UploadOutlined aria-hidden />} disabled={busy}>
                {t('file')}
              </Button>
            </Upload>
          </>
        ) : (
          <>
            {writes.data ? (
              <FeedbackAlert
                type={writes.data.size ? 'warning' : 'success'}
                title={t('outcome', {
                  saved: validRows.length - writes.data.size,
                  failed: writes.data.size,
                })}
                description={t('skipped', { count: rows.length - validRows.length })}
              />
            ) : (
              <Flex align="center" justify="space-between" wrap gap={8}>
                {preview.data ? (
                  <Typography.Text strong>
                    {t('summary', {
                      valid: validRows.length,
                      total: rows.length,
                      dispatch: records.filter((item) => item.valid && item.row.shipDate).length,
                    })}
                  </Typography.Text>
                ) : (
                  <Typography.Text>{t('needsPreview')}</Typography.Text>
                )}
                <Checkbox
                  checked={showVendorOrder}
                  disabled={busy || rows.some((row) => !!row.vendorExternalOrderId)}
                  onChange={(event) => setShowVendorOrder(event.target.checked)}
                >
                  {t('vendorOrder')}
                </Checkbox>
              </Flex>
            )}
            <CoreDataTable
              size="small"
              rowKey="index"
              columns={columns}
              dataSource={records}
              scroll={{ y: 380 }}
              pagination={records.length > 10 ? { pageSize: 10 } : false}
            />
          </>
        )}
        {preview.isError && (
          <FeedbackAlert
            type="error"
            title={
              preview.error.message === 'INVALID_SPREADSHEET'
                ? t('invalidFile')
                : preview.error.message || t('failed')
            }
          />
        )}
        {services.isError && <FeedbackAlert type="error" title={t('serviceError')} />}
      </Flex>
    </PopupModal>
  )
}
