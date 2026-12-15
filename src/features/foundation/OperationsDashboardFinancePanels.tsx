import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DollarOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { Segmented } from 'antd'
import { useTranslation } from 'react-i18next'

import { SectionCard } from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { DashboardRetry, Placeholder } from './DashboardMotion'
import { TrafficSourcesDonut } from './OperationsDashboardCharts'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import type { ChannelChartsData, ChannelDatum, ChannelMetric } from './operationsDashboardFinance'
import { formatCurrency } from './operationsDashboardFormatters'

const chartOptions = {
  revenue: { label: 'revenue', heading: 'revenueByChannel', Icon: DollarOutlined },
  spend: { label: 'adsSpend', heading: 'adsSpendByChannel', Icon: ThunderboltOutlined },
} as const

const CHANNEL_COLOR_BY_CODE: Record<string, string> = {
  AMAZON: 'var(--ant-color-primary)',
  ETSY: 'var(--ant-color-primary-hover)',
  SHOPIFY: 'var(--ant-color-primary-border-hover)',
  TIKTOK_SHOP: 'var(--ant-color-warning)',
  TIKTOK: 'var(--ant-color-warning)',
  WALMART: 'var(--ant-color-info)',
  CUSTOM: 'var(--ant-color-success)',
}

const FALLBACK_CHANNEL_PALETTE = [
  'var(--ant-color-primary)',
  'var(--ant-color-primary-hover)',
  'var(--ant-color-primary-border-hover)',
  'var(--ant-color-warning)',
  'var(--ant-color-info)',
  'var(--ant-color-success)',
]

export function ChannelCharts({
  charts,
  previousCharts,
  comparisonRange,
  financeLoading: loading,
  retry,
  canReports = false,
}: {
  charts: ChannelChartsData
  previousCharts: ChannelChartsData
  comparisonRange?: string
  financeLoading: boolean
  retry?: () => void
  canReports?: boolean
}) {
  const { t } = useTranslation()
  const [metric, setMetric] = useState<ChannelMetric>('revenue')
  const { label: metricLabelKey, heading } = chartOptions[metric]
  const options = (Object.keys(chartOptions) as ChannelMetric[]).map((key) => {
    const { Icon, label } = chartOptions[key]
    return {
      value: key,
      label: (
        <span className={styles.metricTab}>
          <Icon aria-hidden="true" />
          {t('foundation.portalDashboard.' + label)}
        </span>
      ),
    }
  })
  const groups = charts[metric]

  return (
    <section
      aria-label={t('foundation.portalDashboard.channelCharts')}
      className={styles.chartColChannels}
      data-metric={metric}
    >
      <SectionCard
        title={t('foundation.portalDashboard.' + heading)}
        className={styles.dashboardEqualHeightCard}
        extra={
          canReports ? (
            <Link to="/portal/reports/finance" className={styles.cardActionLink}>
              {t('foundation.portalDashboard.viewAll')}
            </Link>
          ) : null
        }
      >
        <Segmented
          aria-label={t('foundation.portalDashboard.channelCharts')}
          className={styles.channelChartTabs}
          size="small"
          options={options}
          value={metric}
          onChange={setMetric}
        />
        {loading ? (
          <div className={styles.donutContainer} aria-busy="true">
            <div className={styles.donutSkeleton}>
              <Placeholder width={160} height={160} round />
            </div>
            <Placeholder width="70%" />
            <Placeholder width="55%" />
          </div>
        ) : retry ? (
          <DashboardRetry retry={retry} />
        ) : groups.length === 0 ? (
          <p className={styles.dashboardEmpty}>
            {t(
              metric === 'revenue'
                ? 'foundation.portalDashboard.noData'
                : 'foundation.portalDashboard.noAdsForPeriod',
            )}
          </p>
        ) : (
          groups.map(({ currency, total, data }) => {
            const previous = previousCharts[metric].find((group) => group.currency === currency)
            const previousByCode = new Map(previous?.data.map(({ code, value }) => [code, value]))
            const channels = data
              .filter(({ value }) => value !== 0)
              .sort((a, b) => b.value - a.value)
            const donutData: ChannelDatum[] = channels.map((item, idx) => ({
              code: item.code,
              name: item.name,
              value: item.value,
              color:
                CHANNEL_COLOR_BY_CODE[item.code] ??
                FALLBACK_CHANNEL_PALETTE[idx % FALLBACK_CHANNEL_PALETTE.length],
              percent:
                total > 0 && item.value > 0
                  ? Math.min(100, Math.round((item.value / total) * 100))
                  : 0,
            }))

            return (
              <div className={styles.channelComparison} key={currency}>
                {previous?.total != null && donutData.length > 1 ? (
                  <div className={styles.channelDonutDeltaRow}>
                    <PeriodChangeIcon
                      current={total}
                      previous={previous.total}
                      range={comparisonRange}
                      currency={currency}
                      neutral={metric === 'spend'}
                    />
                  </div>
                ) : null}
                <TrafficSourcesDonut
                  data={donutData}
                  totalLabel={formatCurrency(total, currency)}
                  total={total}
                  subLabel={t('foundation.portalDashboard.' + metricLabelKey)}
                  currency={currency}
                  previousByCode={previousByCode}
                  comparisonRange={comparisonRange}
                  neutralDelta={metric === 'spend'}
                />
              </div>
            )
          })
        )}
      </SectionCard>
    </section>
  )
}
