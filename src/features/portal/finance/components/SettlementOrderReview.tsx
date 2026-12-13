import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Alert, Checkbox, Table, Typography } from 'antd'
import type { TableColumnsType } from 'antd'

import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { CopyableOrderId } from '@/shared/ui'

import {
  getSettlementOrderReconciliation,
  type SettlementOrderReconciliation,
} from '../api/financeApi'
import { formatFinanceMoney } from './financeFormatters'
import styles from './SettlementActivityModal.module.scss'

export function SettlementOrderReview({ recordId }: { readonly recordId: string }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [reviewOnly, setReviewOnly] = useState(false)
  const status = reviewOnly ? 'NEEDS_REVIEW' : undefined
  const result = useQuery({
    queryKey: ['finance', 'settlements', recordId, 'order-reconciliation', page, status],
    queryFn: ({ signal }) =>
      getSettlementOrderReconciliation(
        recordId,
        { page, limit: DEFAULT_PAGE_SIZE, status },
        signal,
      ),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const label = (value: string) => t(`finance.settlements.orderReview.${value}`)
  const compare = (
    transaction: number | null,
    settlement: number,
    delta: number | null,
    currency: string,
  ) => (
    <div>
      <span>
        {transaction === null ? '—' : formatFinanceMoney(transaction, currency)}
        {' / '}
        {formatFinanceMoney(settlement, currency)}
      </span>
      {delta ? (
        <div>
          <Typography.Text type="danger">Δ {formatFinanceMoney(delta, currency)}</Typography.Text>
        </div>
      ) : null}
    </div>
  )
  const columns: TableColumnsType<SettlementOrderReconciliation> = [
    {
      title: t('finance.settlements.order'),
      dataIndex: 'externalOrderId',
      width: 180,
      render: (orderId: string) => <CopyableOrderId value={orderId} />,
    },
    {
      title: t('finance.settlements.reconciliationStatus'),
      width: 225,
      render: (_, row) =>
        row.status === 'NEEDS_REVIEW' ? t('finance.settlements.needsReview') : label(row.status),
    },
    {
      title: label('fee'),
      render: (_, row) =>
        compare(row.transactionFee, row.settlementFee, row.feeDelta, row.currency),
    },
    {
      title: label('refund'),
      render: (_, row) =>
        compare(row.transactionRefund, row.settlementRefund, row.refundDelta, row.currency),
    },
  ]
  const counts = result.data?.counts

  return (
    <section className={styles.ledgerSection}>
      <Typography.Title level={5} className={styles.ledgerTitle}>
        {label('title')}
      </Typography.Title>
      {result.isError ? (
        <Alert type="error" title={t('finance.settlements.detailLoadFailed')} />
      ) : (
        <>
          <Checkbox
            checked={reviewOnly}
            onChange={(event) => {
              setReviewOnly(event.target.checked)
              setPage(1)
            }}
          >
            {t('finance.settlements.needsReview')} ({counts?.NEEDS_REVIEW ?? 0})
          </Checkbox>
          <Typography.Text type="secondary">{label('sources')}</Typography.Text>
          <Table
            size="small"
            rowKey={(row) => `${row.externalOrderId}:${row.currency}`}
            columns={columns}
            dataSource={result.data?.items}
            loading={result.isFetching}
            pagination={{
              current: page,
              pageSize: DEFAULT_PAGE_SIZE,
              total: result.data?.pagination.total,
              showSizeChanger: false,
              hideOnSinglePage: true,
              onChange: setPage,
            }}
            scroll={{ x: 720 }}
          />
        </>
      )}
    </section>
  )
}
