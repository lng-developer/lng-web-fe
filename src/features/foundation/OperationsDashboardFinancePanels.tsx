import { useState } from 'react'
import { DollarOutlined, FundOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { Segmented, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'

import { SectionCard } from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import type { CashFlowRow, ChannelChartsData, ChannelMetric } from './operationsDashboardFinance'
import { formatCurrency } from './operationsDashboardFormatters'

const chartOptions = {
  revenue: { label: 'revenue', heading: 'revenueByChannel', Icon: DollarOutlined },
  spend: { label: 'adsSpend', heading: 'adsSpendByChannel', Icon: ThunderboltOutlined },
  adSales: { label: 'adsSales', heading: 'adsSalesByChannel', Icon: FundOutlined },
} as const

export function ChannelCharts({
  charts,
  previousCharts,
  comparisonRange,
  financeLoading,
  adsLoading,
}: {
  charts: ChannelChartsData
  previousCharts: ChannelChartsData
  comparisonRange?: string
  financeLoading: boolean
  adsLoading: boolean
}) {
  const { t } = useTranslation()
  const [metric, setMetric] = useState<ChannelMetric>('revenue')
  const { Icon: MetricIcon, heading } = chartOptions[metric]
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
  const loading = metric === 'revenue' ? financeLoading : adsLoading

  return (
    <section
      aria-label={t('foundation.portalDashboard.channelCharts')}
      className={styles.chartColChannels}
      data-metric={metric}
    >
      <SectionCard
        title={t('foundation.portalDashboard.' + heading)}
        className={styles.dashboardEqualHeightCard}
      >
        <Segmented
          aria-label={t('foundation.portalDashboard.channelCharts')}
          className={styles.channelChartTabs}
          options={options}
          value={metric}
          onChange={setMetric}
        />
        {loading ? (
          <Skeleton active paragraph={{ rows: 3 }} />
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
            const previousByChannel = new Map(
              previous?.data.map(({ name, value }) => [name, value]),
            )
            const channels = data
              .filter(({ value }) => value !== 0)
              .sort((a, b) => b.value - a.value)
            return (
              <div className={styles.channelComparison} key={currency}>
                <div className={styles.channelMetricTotal}>
                  <span className={styles.metricIcon}>
                    <MetricIcon aria-hidden="true" />
                  </span>
                  <div className={styles.channelMetricTotalValue}>
                    <strong>{formatCurrency(total, currency)}</strong>
                    <PeriodChangeIcon
                      current={total}
                      previous={previous?.total}
                      range={comparisonRange}
                      currency={currency}
                      neutral={metric === 'spend'}
                    />
                  </div>
                </div>
                {channels.length ? (
                  <ul className={styles.channelMetricList}>
                    {channels.map(({ name, value }) => {
                      const share =
                        total > 0 && value > 0
                          ? Math.min(100, Math.round((value / total) * 100))
                          : null
                      return (
                        <li key={name}>
                          <span className={styles.channelMetricName}>{name}</span>
                          <div className={styles.channelMetricAmount}>
                            <strong>{formatCurrency(value, currency)}</strong>
                            <PeriodChangeIcon
                              current={value}
                              previous={previousByChannel.get(name)}
                              range={comparisonRange}
                              currency={currency}
                              neutral={metric === 'spend'}
                            />
                          </div>
                          {share != null ? (
                            <>
                              <div className={styles.channelShareTrack} aria-hidden="true">
                                <span style={{ width: share + '%' }} />
                              </div>
                              <span className={styles.channelCurrentShare}>
                                {t('foundation.portalDashboard.currentShare', { percent: share })}
                              </span>
                            </>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </div>
            )
          })
        )}
      </SectionCard>
    </section>
  )
}

export function RevenueProfitTable({ rows, loading }: { rows: CashFlowRow[]; loading: boolean }) {
  const { t } = useTranslation()
  const partialLabel = t('foundation.portalDashboard.partialAmount')
  const headers = [
    t('common.date'),
    t('foundation.portalDashboard.channel'),
    t('foundation.portalDashboard.quantity'),
    t('foundation.portalDashboard.revenue'),
    t('foundation.portalDashboard.cost'),
    t('foundation.portalDashboard.marketplaceFee'),
    t('foundation.portalDashboard.grossProfit'),
  ]
  return (
    <section
      aria-label={t('foundation.portalDashboard.orderAnalytics')}
      className={styles.chartColLine}
    >
      <SectionCard
        title={t('foundation.portalDashboard.revenueAndProfit')}
        className={styles.dashboardEqualHeightCard + ' ' + styles.cashFlowCard}
      >
        <div className={styles.cashFlowTable}>
          <table>
            <thead>
              <tr>
                {headers.map((name) => (
                  <th scope="col" key={name}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className={styles.dashboardEmpty}>
                    {loading ? (
                      <Skeleton active paragraph={false} />
                    ) : (
                      t('foundation.portalDashboard.noData')
                    )}
                  </td>
                </tr>
              ) : (
                rows.slice(0, 10).map((row) => {
                  const format = (amount: number) => formatCurrency(amount / 100, row.currency)
                  const profit = row.grossProfitAmount
                  const channelStyle =
                    row.channel === 'Amazon'
                      ? styles.channelBadgeAmazon
                      : row.channel === 'Etsy'
                        ? styles.channelBadgeEtsy
                        : styles.channelBadgeNeutral
                  return (
                    <tr key={row.id}>
                      <td>{row.displayDate}</td>
                      <td>
                        {row.channel ? <span className={channelStyle}>{row.channel}</span> : '—'}
                      </td>
                      <td>{row.itemCount}</td>
                      <td>{format(row.revenueAmount)}</td>
                      <td title={row.partialCost ? partialLabel : undefined}>
                        {row.costAmount == null
                          ? '—'
                          : (row.partialCost ? '≈ ' : '') + format(row.costAmount)}
                      </td>
                      <td>{format(row.feeAmount)}</td>
                      <td
                        title={row.partialProfit ? partialLabel : undefined}
                        className={
                          profit != null && profit > 0
                            ? styles.profitCellPositive
                            : profit != null && profit < 0
                              ? styles.profitCellNegative
                              : styles.profitCellNeutral
                        }
                      >
                        {profit == null
                          ? '—'
                          : (row.partialProfit ? '≈ ' : '') +
                            (profit > 0 ? '+' : '') +
                            format(profit)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </section>
  )
}
