import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { Alert, Input, Select, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  DateRangePicker,
  type DateRangeValue,
  FilterBar,
  FormattedDateTime,
  getDefaultDateRange,
  SectionCard,
  TableTextCell,
} from '@/shared/ui'

import { listImportedFinanceData, type ImportedFinanceData } from '../api/financeApi'
import styles from './FinanceWorkspacePage.module.scss'

type FeeSummary = { totalAmount?: unknown }

function money(value: unknown, currency = 'USD') {
  const amount = Number(value)
  return Number.isFinite(amount) ? `${(amount / 100).toFixed(2)} ${currency}` : '—'
}

export function TransactionLedgerPage() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [dates, setDates] = useState<DateRangeValue>(getDefaultDateRange)
  const [transactionType, setTransactionType] = useState('')
  const [transactionStatus, setTransactionStatus] = useState('')
  const [externalOrderId, setExternalOrderId] = useState('')
  const [linkStatus, setLinkStatus] = useState<string>()
  const query = {
    page,
    limit: pageSize,
    dateFrom: dates.dateFrom,
    dateTo: dates.dateTo,
    transactionType: transactionType || undefined,
    transactionStatus: transactionStatus || undefined,
    externalOrderId: externalOrderId || undefined,
    linkStatus,
  }
  const data = useQuery({
    queryKey: ['finance', 'imported-data', 'transactions', query],
    queryFn: ({ signal }) => listImportedFinanceData('transactions', query, signal),
  })
  const columns = useMemo<TableColumnsType<ImportedFinanceData>>(
    () => [
      {
        title: t('finance.settlements.posted'),
        dataIndex: 'postedAt',
        width: 150,
        render: (value) => <FormattedDateTime value={String(value || '')} />,
      },
      {
        title: t('finance.ledger.type'),
        dataIndex: 'transactionType',
        width: 150,
        render: (value) => <TableTextCell value={value} maxWidth={140} />,
      },
      {
        title: t('common.status'),
        dataIndex: 'transactionStatus',
        width: 130,
        render: (value) => <TableTextCell value={value} maxWidth={120} />,
      },
      {
        title: t('common.orderId'),
        dataIndex: 'externalOrderId',
        width: 190,
        render: (value) => (
          <CopyableOrderId value={typeof value === 'string' ? value : null} fallback="—" />
        ),
      },
      {
        title: t('finance.ledger.netAmount'),
        width: 130,
        align: 'right',
        render: (_, row) => money(row.amount, String(row.currency || 'USD')),
      },
      {
        title: t('finance.ledger.fees'),
        width: 120,
        align: 'right',
        render: (_, row) =>
          money(
            (row.feeSummary as FeeSummary | undefined)?.totalAmount,
            String(row.currency || 'USD'),
          ),
      },
    ],
    [t],
  )

  const resetPage = () => setPage(1)
  return (
    <section className={styles.page}>
      <Alert
        type="info"
        showIcon
        closable
        title={<Typography.Text strong>{t('finance.banners.transactionsTitle')}</Typography.Text>}
        description={t('finance.banners.transactionsDesc')}
      />
      <SectionCard title={t('finance.transactions')}>
        <CoreDataTable
          tableLayout="fixed"
          scroll={{ x: 870 }}
          rowKey="id"
          columns={columns}
          dataSource={data.data?.items ?? []}
          loading={data.isLoading}
          pagination={{
            current: page,
            pageSize,
            total: data.data?.pagination.total,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPageSize === pageSize ? nextPage : 1)
              setPageSize(nextPageSize)
            },
          }}
          toolbar={
            <FilterBar label={t('finance.ledger.filters')} contentClassName={styles.filters}>
              <DateRangePicker
                aria-label={t('finance.ledger.postedDate')}
                value={dates}
                onChange={(next) => {
                  setDates(next)
                  resetPage()
                }}
              />
              <Input
                aria-label={t('finance.settlements.type')}
                placeholder={t('finance.settlements.type')}
                value={transactionType}
                onChange={(event) => {
                  setTransactionType(event.target.value)
                  resetPage()
                }}
              />
              <Input
                aria-label={t('finance.ledger.transactionStatus')}
                placeholder={t('finance.ledger.transactionStatus')}
                value={transactionStatus}
                onChange={(event) => {
                  setTransactionStatus(event.target.value)
                  resetPage()
                }}
              />
              <Input
                aria-label={t('common.orderId')}
                placeholder={t('common.orderId')}
                value={externalOrderId}
                onChange={(event) => {
                  setExternalOrderId(event.target.value)
                  resetPage()
                }}
              />
              <Select
                allowClear
                aria-label={t('finance.ledger.linkStatus')}
                placeholder={t('finance.ledger.linkStatus')}
                value={linkStatus}
                options={[
                  { value: 'LINKED', label: t('finance.cashFlowLabels.LINKED') },
                  { value: 'UNLINKED', label: t('finance.cashFlowLabels.UNLINKED') },
                ]}
                onChange={(value) => {
                  setLinkStatus(value)
                  resetPage()
                }}
              />
            </FilterBar>
          }
        />
      </SectionCard>
    </section>
  )
}
