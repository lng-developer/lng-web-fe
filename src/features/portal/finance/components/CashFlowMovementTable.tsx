import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { TableColumnsType } from 'antd'
import { Space, Tag, Tooltip } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { CopyableOrderId, FormattedDateTime, StatusTag, TableTextCell } from '@/shared/ui'

import type { CashFlowMovement, CashFlowPage } from '../api/financeApi'
import { formatFinanceMoney } from './financeFormatters'

function tone(status: CashFlowMovement['reconciliationStatus']) {
  if (status === 'LINKED') return 'operational' as const
  if (status === 'UNLINKED') return 'warning' as const
  return 'critical' as const
}

function txStatusTone(value: string) {
  const upper = value.trim().toUpperCase()
  if (upper === 'RELEASED') return 'operational' as const
  if (upper === 'DEFERRED') return 'warning' as const
  return 'pending' as const
}

export function CashFlowMovementTable({
  data,
  onPageChange,
}: {
  data?: Pick<CashFlowPage, 'items' | 'pagination'>
  onPageChange: (page: number, pageSize: number) => void
}) {
  const { t } = useTranslation()
  const columns: TableColumnsType<CashFlowMovement> = [
    {
      title: t('finance.cashFlowLabels.occurred'),
      dataIndex: 'occurredAt',
      width: 150,
      render: (value, row) => <FormattedDateTime value={row.occurredDate ?? value} />,
    },
    {
      title: t('common.orderId'),
      dataIndex: 'externalOrderId',
      width: 215,
      render: (value, row) => (
        <Space size={6} wrap={false}>
          <CopyableOrderId value={value} fallback="—" />
          {row.lineCount && row.lineCount > 1 ? (
            <Tag style={{ marginInlineEnd: 0 }}>
              {t('finance.cashFlowLabels.linesCount', { count: row.lineCount })}
            </Tag>
          ) : null}
        </Space>
      ),
    },
    {
      title: t('finance.cashFlowLabels.movement'),
      dataIndex: 'sourceKind',
      width: 170,
      render: (value: CashFlowMovement['sourceKind']) => {
        const key = `finance.cashFlowLabels.${value}`
        const label = t(key)
        return <TableTextCell value={label === key ? value : label} maxWidth={155} />
      },
    },
    {
      title: t('finance.cashFlowLabels.transactionStatus'),
      dataIndex: 'transactionStatus',
      width: 135,
      render: (value?: string | null) =>
        value ? (
          <StatusTag status={txStatusTone(value)}>
            {t(`finance.cashFlowLabels.${value.trim().toUpperCase()}`, { defaultValue: value })}
          </StatusTag>
        ) : (
          '—'
        ),
    },
    {
      title: t('finance.cashFlowLabels.expectedReleaseDate'),
      dataIndex: 'expectedReleaseAt',
      width: 155,
      render: (value: string | null | undefined, row) => {
        if (value) {
          const content = <FormattedDateTime value={value} showRelative={false} />
          return row.deferralReason ? (
            <Tooltip title={row.deferralReason}>
              <span>{content}</span>
            </Tooltip>
          ) : (
            content
          )
        }
        if (row.transactionStatus?.trim().toUpperCase() === 'RELEASED') {
          return row.occurredDate ? (
            <span>{row.occurredDate}</span>
          ) : (
            <FormattedDateTime value={row.occurredAt} showRelative={false} />
          )
        }
        return '—'
      },
    },
    {
      title: t('finance.cashFlowLabels.transactionType'),
      dataIndex: 'transactionType',
      width: 150,
      render: (value, row) => <TableTextCell value={row.reason || value || '—'} maxWidth={135} />,
    },
    {
      title: t('finance.cashFlowLabels.amount'),
      width: 125,
      align: 'right',
      render: (_, row) => <strong>{formatFinanceMoney(row.amount, row.currency)}</strong>,
    },
    {
      title: t('common.status'),
      dataIndex: 'reconciliationStatus',
      width: 130,
      render: (value) => (
        <StatusTag status={tone(value)}>{t(`finance.cashFlowLabels.${value}`)}</StatusTag>
      ),
    },
    {
      title: t('common.view'),
      width: 160,
      render: (_, row) => (
        <Space size={4}>
          {row.settlementRecordId ? (
            <Link to={`/portal/finance/settlements?settlementId=${row.settlementRecordId}`}>
              {t('finance.cashFlowLabels.viewSettlement')}
            </Link>
          ) : null}
          {row.orderItemId ? (
            <Link to={`/portal/finance?orderItemId=${row.orderItemId}`}>
              {t('finance.cashFlowLabels.viewProfit')}
            </Link>
          ) : null}
        </Space>
      ),
    },
  ]
  return (
    <CoreDataTable
      rowKey="id"
      tableLayout="fixed"
      scroll={{ x: 1390 }}
      columns={columns}
      dataSource={data?.items ?? []}
      pagination={{
        current: data?.pagination.page,
        pageSize: data?.pagination.limit,
        total: data?.pagination.total,
        onChange: onPageChange,
      }}
    />
  )
}
