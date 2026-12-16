import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { TableColumnsType } from 'antd'
import { Space } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { CopyableOrderId, FormattedDateTime, StatusTag, TableTextCell } from '@/shared/ui'

import type { CashFlowMovement, CashFlowPage } from '../api/financeApi'
import { formatFinanceMoney } from './financeFormatters'

function tone(status: CashFlowMovement['reconciliationStatus']) {
  if (status === 'LINKED') return 'operational' as const
  if (status === 'UNLINKED') return 'warning' as const
  return 'critical' as const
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
      title: t('finance.cashFlowLabels.movement'),
      dataIndex: 'sourceKind',
      width: 160,
      render: (value) => <TableTextCell value={value} maxWidth={140} />,
    },
    {
      title: t('common.orderId'),
      dataIndex: 'externalOrderId',
      width: 185,
      render: (value) => <CopyableOrderId value={value} fallback="—" />,
    },
    {
      title: t('finance.cashFlowLabels.amount'),
      width: 125,
      align: 'right',
      render: (_, row) => formatFinanceMoney(row.amount, row.currency),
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
      scroll={{ x: 900 }}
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
