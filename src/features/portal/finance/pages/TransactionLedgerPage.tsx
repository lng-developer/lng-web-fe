import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { Alert, Input, Select } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import {
  CopyableOrderId,
  SearchInput,
  useBatchSearch,
  DateRangePicker,
  FilterBar,
  FormattedDateTime,
  TableTextCell,
} from '@/shared/ui'

import { listImportedFinanceData, type ImportedFinanceData } from '../api/financeApi'
import { formatImportedAmount } from '../components/financeFormatters'
import styles from './TransactionLedgerPage.module.scss'

type FeeSummary = { totalAmount?: unknown }

export function TransactionLedgerPage() {
  const { t } = useTranslation()
  const can = useActionAccess()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const [transactionType, setTransactionType] = useState('')
  const [transactionStatus, setTransactionStatus] = useState('')
  const [externalOrderId, setExternalOrderId] = useState('')
  const [linkStatus, setLinkStatus] = useState<string>()
  const onSearchChange = (value: string) => {
    setExternalOrderId(value)
    setPage(1)
  }
  const batch = useBatchSearch({ search: externalOrderId, onSearchChange })
  const query = {
    page,
    limit: pageSize,
    ...batch.params,
    ...(batch.allTime ? {} : dates),
    timeZone,
    transactionType: transactionType || undefined,
    transactionStatus: transactionStatus || undefined,
    search: externalOrderId.trim() || undefined,
    linkStatus,
  }
  const data = useQuery({
    queryKey: ['finance', 'imported-data', 'transactions', query],
    enabled: can('FINANCE_IMPORTS:READ_TRANSACTIONS', true),
    queryFn: ({ signal }) => listImportedFinanceData('transactions', query, signal),
  })
  const columns = useMemo<TableColumnsType<ImportedFinanceData>>(
    () => [
      {
        title: t('finance.settlements.posted'),
        dataIndex: 'postedAt',
        width: 150,
        render: (value, row) => <FormattedDateTime value={String(row.postedDate ?? value ?? '')} />,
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
        render: (_, row) => formatImportedAmount(row.amount, String(row.currency || 'USD')),
      },
      {
        title: t('finance.ledger.fees'),
        width: 120,
        align: 'right',
        render: (_, row) =>
          formatImportedAmount(
            (row.feeSummary as FeeSummary | undefined)?.totalAmount,
            String(row.currency || 'USD'),
          ),
      },
    ],
    [t],
  )

  const resetPage = () => setPage(1)
  return (
    <section className={styles.page} aria-label={t('finance.transactions')}>
      <Alert type="info" showIcon closable title={t('finance.banners.transactionsDesc')} />
      <CoreDataTable
        feedback={{ control: batch, query: data }}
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
            setPage(nextPage)
            setPageSize(nextPageSize)
          },
        }}
        toolbar={
          <FilterBar label={t('finance.ledger.filters')} contentClassName={styles.filters}>
            <DateRangePicker
              timeZone={timeZone}
              style={{ minWidth: 0, maxWidth: 'none' }}
              aria-label={t('finance.ledger.postedDate')}
              value={batch.allTime ? {} : dates}
              onChange={(next) => {
                batch.selectDate()
                setDates(next)
                resetPage()
              }}
            />
            <Input
              allowClear
              aria-label={t('finance.settlements.type')}
              placeholder={t('finance.settlements.type')}
              value={transactionType}
              onChange={(event) => {
                setTransactionType(event.target.value)
                resetPage()
              }}
            />
            <Input
              allowClear
              aria-label={t('finance.ledger.transactionStatus')}
              placeholder={t('finance.ledger.transactionStatus')}
              value={transactionStatus}
              onChange={(event) => {
                setTransactionStatus(event.target.value)
                resetPage()
              }}
            />
            <SearchInput
              batch={batch}
              batchMatched={data.data?.batchMatched}
              aria-label={t('common.orderId')}
              placeholder={t('common.orderId')}
              value={externalOrderId}
              onSearchChange={onSearchChange}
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
    </section>
  )
}
