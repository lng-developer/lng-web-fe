import { useTranslation } from 'react-i18next'
import { Descriptions, Space, Tag, Typography } from 'antd'
import { FormattedDateTime } from '@/shared/ui'
import { readCaseSource, type OrderCase } from '../../api/orderApi'
import { formatCaseTypeLabel, formatCaseSeverityLabel } from '../../pages/orderPresentation'
import { CaseImpact } from './CaseSelector'

export function CaseDetails({ row }: { readonly row: OrderCase }) {
  const { t } = useTranslation()
  const reason = row.reasonCode
  const closeRule =
    reason && row.source === 'SYSTEM'
      ? t('orders.case.rules.' + reason, { defaultValue: '' })
      : null
  return (
    <>
      <Space wrap>
        <CaseImpact row={row} />
        <Tag>{t('orders.case.sources.' + readCaseSource(row))}</Tag>
        {formatCaseTypeLabel(row.caseType, t)} · {formatCaseSeverityLabel(row.severity, t)}
      </Space>
      <Typography.Text strong>
        {reason ? t('orders.case.reasons.' + reason, { defaultValue: reason }) : row.title}
      </Typography.Text>
      {reason && row.title !== reason && <div>{row.title}</div>}
      {row.description && <div>{row.description}</div>}
      {row.errorCode && <code>{row.errorCode}</code>}
      <Descriptions size="small" column={2}>
        {[
          ['sku', row.sku],
          ['item', row.orderItemId],
          ['vendor', row.vendorName ?? row.vendorId],
          ['product', row.productCode],
          ['submission', row.vendorSubmissionId],
          ['shipment', row.shipmentId],
        ].map(
          ([key, value]) =>
            value && (
              <Descriptions.Item key={key} label={t('orders.case.' + key)}>
                {value}
              </Descriptions.Item>
            ),
        )}
        {[
          ['first', row.firstDetectedAt ?? row.createdAt],
          ['last', row.lastDetectedAt],
          ['evidence', row.evidenceAt],
          ['closed', row.resolvedAt ?? row.cancelledAt],
        ].map(
          ([key, value]) =>
            value && (
              <Descriptions.Item key={key} label={t('orders.case.' + key)}>
                <FormattedDateTime value={value} format="DD/MM/YYYY HH:mm" />
              </Descriptions.Item>
            ),
        )}
      </Descriptions>
      {row.status === 'OPEN' && closeRule && (
        <Typography.Text type="secondary">{closeRule}</Typography.Text>
      )}
      {row.resolvedSource && <Tag>{t('orders.case.sources.' + row.resolvedSource)}</Tag>}
      {(row.resolutionNote || row.cancelReason) && (
        <div>{row.resolutionNote || row.cancelReason}</div>
      )}
      <Typography.Text strong>{t('orders.case.comments')}</Typography.Text>
      {row.comments?.length ? (
        row.comments.map((item, index) => (
          <div key={index}>
            {item.body}
            <FormattedDateTime value={item.createdAt} format="DD/MM/YYYY HH:mm" />
          </div>
        ))
      ) : (
        <Typography.Text type="secondary">{t('orders.case.noComments')}</Typography.Text>
      )}
    </>
  )
}
