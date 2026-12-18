import { useTranslation } from 'react-i18next'
import { Alert, Button, Space, Typography } from 'antd'

import { MetricCard } from '@/shared/ui'

import type {
  CashFlowStatus,
  CashFlowSummary as CashFlowSummaryType,
  CashFlowTransactionStatus,
} from '../api/financeApi'
import styles from './CashFlowDailyPanels.module.scss'
import { formatFinanceMoney } from './financeFormatters'

export function CashFlowSummary({
  summaries,
  importErrorCount,
  onStatusSelect,
  onTransactionStatusSelect,
}: {
  summaries: CashFlowSummaryType[]
  importErrorCount: number
  onStatusSelect: (status: CashFlowStatus) => void
  onTransactionStatusSelect?: (status: CashFlowTransactionStatus) => void
}) {
  const { t } = useTranslation()
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      {summaries.map((summary) => {
        const deferredNet = summary.deferredNetAmount ?? 0
        const releasedNet = summary.releasedNetAmount ?? 0
        const adsAndRefund =
          (summary.settlementAdsAmount ?? 0) +
          (summary.settlementRefundAmount ?? 0) +
          (summary.settlementChargebackAmount ?? 0)
        return (
          <section key={summary.currency}>
            <Typography.Text strong>{summary.currency}</Typography.Text>
            <div className={styles.summaryGrid}>
              <MetricCard
                label={t('finance.cashFlowLabels.deferredNet')}
                value={formatFinanceMoney(deferredNet, summary.currency)}
                subtext={
                  summary.deferredCount
                    ? t('finance.cashFlowLabels.deferredHint', {
                        count: summary.deferredCount,
                        orders: formatFinanceMoney(
                          summary.deferredOrderAmount ?? 0,
                          summary.currency,
                        ),
                        refunds: formatFinanceMoney(
                          summary.deferredRefundAmount ?? 0,
                          summary.currency,
                        ),
                      })
                    : undefined
                }
                variant="warning"
                onClick={
                  onTransactionStatusSelect
                    ? () => onTransactionStatusSelect('DEFERRED')
                    : undefined
                }
              />
              <MetricCard
                label={t('finance.cashFlowLabels.releasedNet')}
                value={formatFinanceMoney(releasedNet, summary.currency)}
                subtext={
                  summary.releasedCount
                    ? t('finance.cashFlowLabels.releasedHint', {
                        count: summary.releasedCount,
                        orders: formatFinanceMoney(
                          summary.releasedOrderAmount ?? 0,
                          summary.currency,
                        ),
                        ads: formatFinanceMoney(summary.releasedAdsAmount ?? 0, summary.currency),
                      })
                    : undefined
                }
                variant="success"
                onClick={
                  onTransactionStatusSelect
                    ? () => onTransactionStatusSelect('RELEASED')
                    : undefined
                }
              />
              <MetricCard
                label={t('finance.cashFlowLabels.settlementPayout')}
                value={formatFinanceMoney(summary.settlementPayoutAmount, summary.currency)}
                variant="success"
              />
              <MetricCard
                label={t('finance.cashFlowLabels.transactionNet')}
                value={formatFinanceMoney(summary.transactionNetAmount, summary.currency)}
                variant="primary"
              />
              <MetricCard
                label={
                  adsAndRefund !== 0
                    ? t('finance.cashFlowLabels.adsAndRefund')
                    : t('finance.ledger.fees')
                }
                value={formatFinanceMoney(
                  adsAndRefund !== 0 ? adsAndRefund : summary.feeAmount,
                  summary.currency,
                )}
                subtext={
                  adsAndRefund !== 0
                    ? t('finance.cashFlowLabels.adsHint', {
                        ads: formatFinanceMoney(summary.settlementAdsAmount ?? 0, summary.currency),
                        refunds: formatFinanceMoney(
                          (summary.settlementRefundAmount ?? 0) +
                            (summary.settlementChargebackAmount ?? 0),
                          summary.currency,
                        ),
                      })
                    : undefined
                }
                variant="danger"
              />
              <MetricCard
                label={t('finance.cashFlowLabels.NEEDS_REVIEW')}
                value={summary.unlinkedCount + summary.payoutVarianceCount}
                variant="neutral"
              />
            </div>
            <div className={styles.summaryActions}>
              {onTransactionStatusSelect ? (
                <>
                  <Button size="small" onClick={() => onTransactionStatusSelect('DEFERRED')}>
                    {t('finance.cashFlowLabels.viewDeferred')}
                  </Button>
                  <Button size="small" onClick={() => onTransactionStatusSelect('RELEASED')}>
                    {t('finance.cashFlowLabels.viewReleased')}
                  </Button>
                </>
              ) : null}
              <Button size="small" onClick={() => onStatusSelect('UNLINKED')}>
                {t('finance.cashFlowLabels.viewUnlinked')}
              </Button>
              <Button size="small" onClick={() => onStatusSelect('NEEDS_REVIEW')}>
                {t('finance.cashFlowLabels.viewNeedsReview')}
              </Button>
            </div>
          </section>
        )
      })}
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
