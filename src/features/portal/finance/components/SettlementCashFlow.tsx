import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { Button, Space, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { FormattedDateTime, MetricCard, SectionCard, StatusTag } from '@/shared/ui'

import { listSettlements, type Settlement } from '../api/financeApi'
import styles from '../pages/FinanceWorkspacePage.module.scss'
import { formatFinanceMoney } from './financeFormatters'

const SETTLEMENT_PREVIEW_LIMIT = 50

const coverageLabel = (coverage?: number | null) =>
  coverage === null || coverage === undefined ? '—' : `${Math.round(coverage / 100)}%`

const displayDate = (value?: string | null) => <FormattedDateTime value={value} />

export function SettlementCashFlow() {
  const { t } = useTranslation()
  const can = useActionAccess()
  const settlements = useQuery({
    enabled: can('SETTLEMENTS:LIST', true),
    queryKey: ['finance', 'settlements'],
    queryFn: () => listSettlements({ page: 1, limit: SETTLEMENT_PREVIEW_LIMIT }),
    retry: false,
  })
  const columns: TableColumnsType<Settlement> = useMemo(
    () => [
      {
        title: t('finance.settlements.settlement'),
        width: 200,
        render: (_, row) => (
          <Space orientation="vertical" size={2}>
            <Typography.Text strong>{row.settlementId}</Typography.Text>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
              {displayDate(row.periodStartDate ?? row.periodStartAt)} <span>–</span>{' '}
              {displayDate(row.periodEndDate ?? row.periodEndAt)}
            </div>
          </Space>
        ),
      },
      {
        title: t('finance.settlements.deposit'),
        width: 120,
        render: (_, row) => displayDate(row.depositDate ?? row.depositAt),
      },
      {
        title: t('finance.settlements.payout'),
        width: 130,
        align: 'right',
        render: (_, row) => formatFinanceMoney(row.ledgerSummary.payoutAmount, row.currency),
      },
      {
        title: t('finance.settlements.ledgerNet'),
        width: 130,
        align: 'right',
        render: (_, row) => formatFinanceMoney(row.ledgerSummary.ledgerNetAmount, row.currency),
      },
      {
        title: t('finance.settlements.variance'),
        width: 130,
        align: 'right',
        render: (_, row) => {
          const formatted = formatFinanceMoney(row.ledgerSummary.cashVarianceAmount, row.currency)
          return row.ledgerSummary.cashVarianceAmount !== 0 ? (
            <Typography.Text type="danger">{formatted}</Typography.Text>
          ) : (
            formatted
          )
        },
      },
      {
        title: t('finance.settlements.linked'),
        width: 120,
        align: 'right',
        render: (_, row) => (
          <StatusTag
            status={row.ledgerSummary.cashVarianceAmount === 0 ? 'operational' : 'warning'}
          >
            {t('finance.settlements.linkedValue', {
              coverage: coverageLabel(row.ledgerSummary.linkCoverageBps),
              linked: row.ledgerSummary.linkedCount,
              total: row.ledgerSummary.lineCount,
            })}
          </StatusTag>
        ),
      },
    ],
    [t],
  )

  return (
    <SectionCard
      title={t('finance.settlements.title')}
      extra={
        <Space size={12}>
          <Typography.Text type="secondary">{t('finance.settlements.note')}</Typography.Text>
          <Button type="link" size="small" href="/portal/finance/settlements">
            {t('finance.actions.settlements')} →
          </Button>
        </Space>
      }
    >
      <div className={styles.metrics}>
        {(settlements.data?.summaryByCurrency || []).map((summary) => (
          <MetricCard
            key={summary.currency}
            label={t('finance.settlements.payout')}
            value={formatFinanceMoney(summary.netSettlementAmount, summary.currency)}
            status={<Typography.Text type="secondary">{summary.currency}</Typography.Text>}
            variant="info"
          />
        ))}
      </div>
      <CoreDataTable
        rowKey="id"
        columns={columns}
        dataSource={settlements.data?.items}
        loading={settlements.isLoading}
        pagination={false}
        scroll={{ x: 800 }}
      />
    </SectionCard>
  )
}
