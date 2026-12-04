import { useTranslation } from 'react-i18next'
import { Alert, Button, Space, Typography } from 'antd'

import { MetricCard } from '@/shared/ui'

import type { CashFlowStatus, CashFlowSummary as CashFlowSummaryType } from '../api/financeApi'
import { formatFinanceMoney } from './financeFormatters'

export function CashFlowSummary({
  summaries,
  importErrorCount,
  onStatusSelect,
}: {
  summaries: CashFlowSummaryType[]
  importErrorCount: number
  onStatusSelect: (status: CashFlowStatus) => void
}) {
  const { t } = useTranslation()
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      {summaries.map((summary) => (
        <section key={summary.currency}>
          <Typography.Text strong>{summary.currency}</Typography.Text>
          <Space wrap size={12} style={{ display: 'flex', marginTop: 8 }}>
            <MetricCard
              label={t('finance.cashFlowLabels.transactionNet')}
              value={formatFinanceMoney(summary.transactionNetAmount, summary.currency)}
              variant="primary"
            />
            <MetricCard
              label={t('finance.ledger.fees')}
              value={formatFinanceMoney(summary.feeAmount, summary.currency)}
              variant="warning"
            />
            <MetricCard
              label={t('finance.cashFlowLabels.settlementPayout')}
              value={formatFinanceMoney(summary.settlementPayoutAmount, summary.currency)}
              variant="success"
            />
            <MetricCard
              label={t('finance.cashFlowLabels.NEEDS_REVIEW')}
              value={summary.unlinkedCount + summary.payoutVarianceCount}
              variant="neutral"
            />
            <Button onClick={() => onStatusSelect('UNLINKED')}>
              {t('finance.cashFlowLabels.viewUnlinked')}
            </Button>
            <Button onClick={() => onStatusSelect('NEEDS_REVIEW')}>
              {t('finance.cashFlowLabels.viewNeedsReview')}
            </Button>
          </Space>
        </section>
      ))}
      {importErrorCount ? (
        <Alert
          type="warning"
          showIcon
          title={t('finance.cashFlowLabels.importErrors', { count: importErrorCount })}
        />
      ) : null}
    </Space>
  )
}
