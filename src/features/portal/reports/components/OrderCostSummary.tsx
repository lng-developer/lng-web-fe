import { Typography } from 'antd'
import {
  DollarOutlined,
  RollbackOutlined,
  TagOutlined,
  BankOutlined,
  InboxOutlined,
  FundOutlined,
} from '@ant-design/icons'
import { useTranslation } from 'react-i18next'
import { MetricCard } from '@/shared/ui'
import { formatFinanceMoney } from '@/features/portal/finance/components/financeFormatters'
import type { OrderProfitabilitySummary } from '../api/reportApi'
import styles from '../pages/ReportOrderCostPage.module.scss'

export function OrderCostSummary({
  summaries,
  loading = false,
}: {
  summaries: OrderProfitabilitySummary[]
  loading?: boolean
}) {
  const { t } = useTranslation()
  if (loading && !summaries.length)
    return (
      <div className={styles.metrics}>
        {Array.from({ length: 6 }, (_, index) => (
          <MetricCard key={index} label="" value="" loading />
        ))}
      </div>
    )
  return summaries.map((summary) => (
    <section key={summary.currency}>
      <Typography.Text strong>
        {summary.currency} · {t('finance.orderCost.orderCount', { count: summary.orderCount ?? 0 })}
      </Typography.Text>
      <div className={styles.metrics}>
        <MetricCard
          label={t('finance.metrics.revenue')}
          value={formatFinanceMoney(summary.revenueAmount, summary.currency || 'USD')}
          icon={<DollarOutlined />}
          variant="primary"
        />
        <MetricCard
          label={t('finance.breakdown.refund')}
          icon={<RollbackOutlined />}
          variant="warning"
          value={formatFinanceMoney(summary.refundAmount, summary.currency || 'USD')}
        />
        <MetricCard
          label={t('finance.orderCost.discount')}
          icon={<TagOutlined />}
          variant="warning"
          value={formatFinanceMoney(summary.discountAmount, summary.currency || 'USD')}
        />
        <MetricCard
          label={t('finance.orderCost.netMarketplaceFee')}
          icon={<BankOutlined />}
          variant="info"
          value={formatFinanceMoney(summary.marketplaceFeeAmount, summary.currency || 'USD')}
        />
        <MetricCard
          label={t('finance.metrics.cost')}
          icon={<InboxOutlined />}
          value={formatFinanceMoney(
            summary.totalCostAmount ??
              (summary.costedOrderCount > 0 ? summary.partialCostAmount : null),
            summary.currency || 'USD',
          )}
          variant="warning"
        />
        <MetricCard
          label={t('finance.metrics.profit')}
          icon={<FundOutlined />}
          variant={
            summary.profitAmount == null
              ? 'neutral'
              : summary.profitAmount < 0
                ? 'danger'
                : 'success'
          }
          value={formatFinanceMoney(
            summary.profitAmount ??
              ((summary.profitAvailableOrderCount ?? 0) > 0 ? summary.partialProfitAmount : null),
            summary.currency || 'USD',
          )}
        />
      </div>
    </section>
  ))
}
