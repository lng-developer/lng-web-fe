import { type CSSProperties, useState } from 'react'
import { DollarOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { Segmented, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'

import { SectionCard } from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { DonutGraphic } from './OperationsDashboardCharts'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import type { CashFlowRow, ChannelChartsData, ChannelMetric } from './operationsDashboardFinance'
import {
  dashboardCurrencyFormatter,
  formatChartNumber,
  formatCurrency,
} from './operationsDashboardFormatters'

const chartOptions = {
  revenue: { label: 'afterMarketplaceFees', heading: 'revenueByChannel', Icon: DollarOutlined },
  spend: { label: 'adsSpend', heading: 'adsSpendByChannel', Icon: ThunderboltOutlined },
} as const

const channelChartInnerRadius = 58

const channelColors = new Map([
  ['Amazon', 'var(--ant-color-primary)'],
  ['Etsy', 'var(--ant-color-warning)'],
  ['TikTok', 'var(--ant-color-purple)'],
  ['Shopify', 'var(--ant-color-success)'],
])
const otherChannelColors = [
  'var(--ant-color-info)',
  'var(--ant-color-cyan)',
  'var(--ant-color-magenta)',
]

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
  const { t, i18n } = useTranslation()
  const [metric, setMetric] = useState<ChannelMetric>('revenue')
  const { heading } = chartOptions[metric]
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
          <div className={styles.channelChartEmpty}>
            <DonutGraphic data={[]} innerRadius={channelChartInnerRadius} />
            <p className={styles.channelChartNote}>
              {t(
                metric === 'revenue'
                  ? 'foundation.portalDashboard.noData'
                  : 'foundation.portalDashboard.noAdsForPeriod',
              )}
            </p>
          </div>
        ) : (
          groups.map(({ currency, total, data }) => {
            const previous = previousCharts[metric].find((group) => group.currency === currency)
            const previousByChannel = new Map(
              previous?.data.map(({ name, value }) => [name, value]),
            )
            const currentByChannel = new Map(data.map(({ name, value }) => [name, value]))
            const channelNames = new Set([...currentByChannel.keys(), ...previousByChannel.keys()])
            const channels = [...channelNames]
              .map((name) => ({ name, value: currentByChannel.get(name) ?? 0 }))
              .filter(({ name, value }) => value !== 0 || (previousByChannel.get(name) ?? 0) !== 0)
              .sort((a, b) => b.value - a.value)
              .map((channel, index) => ({
                ...channel,
                color:
                  channelColors.get(channel.name) ??
                  otherChannelColors[index % otherChannelColors.length],
              }))
            const positiveChannels = channels.filter(({ value }) => value > 0)
            const hasNegativeChannel = channels.some(({ value }) => value < 0)
            const hasChannelShares = !hasNegativeChannel && positiveChannels.length > 0
            const showChannelComparisons = channels.length > 1
            const formatAmount = dashboardCurrencyFormatter(currency, i18n.language).format
            const totalLabel = formatAmount(total)

            return (
              <div className={styles.channelComparison} key={currency}>
                <DonutGraphic
                  data={hasChannelShares ? positiveChannels : []}
                  formatValue={formatAmount}
                  innerRadius={channelChartInnerRadius}
                >
                  <strong style={{ '--channel-total-length': totalLabel.length } as CSSProperties}>
                    {totalLabel}
                  </strong>
                  <small>
                    {showChannelComparisons
                      ? `${t('foundation.portalDashboard.total')} · ${currency}`
                      : currency}
                  </small>
                  <PeriodChangeIcon
                    current={total}
                    previous={previous?.total}
                    range={comparisonRange}
                    currency={currency}
                    neutral={metric === 'spend'}
                  />
                </DonutGraphic>
                {channels.length > 0 && (
                  <ul className={styles.channelMetricList}>
                    {channels.map(({ name, value, color }) => (
                      <li key={name}>
                        <span className={styles.channelMetricName}>
                          {hasChannelShares && (
                            <span
                              aria-hidden="true"
                              className={styles.channelLegendDot}
                              style={{ background: value > 0 ? color : 'transparent' }}
                            />
                          )}
                          {name}
                        </span>
                        {showChannelComparisons && (
                          <div className={styles.channelMetricAmount}>
                            <strong>{formatAmount(value)}</strong>
                            <PeriodChangeIcon
                              current={value}
                              previous={previous ? (previousByChannel.get(name) ?? 0) : undefined}
                              range={comparisonRange}
                              currency={currency}
                              neutral={metric === 'spend'}
                            />
                          </div>
                        )}
                        {hasChannelShares && (
                          <span className={styles.channelCurrentShare}>
                            {t('foundation.portalDashboard.currentShare', {
                              percent: formatChartNumber((value / total) * 100, i18n.language),
                            })}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {hasNegativeChannel && (
                  <p className={styles.channelChartNote}>
                    {t('foundation.portalDashboard.channelSharesNegative')}
                  </p>
                )}
              </div>
            )
          })
        )}
      </SectionCard>
    </section>
  )
}

export function RevenueProfitTable({ rows, loading }: { rows: CashFlowRow[]; loading: boolean }) {
  const { t, i18n } = useTranslation()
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
                  const format = (amount: number) =>
                    formatCurrency(amount / 100, row.currency, i18n.language)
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
                      <td>{formatChartNumber(row.itemCount, i18n.language)}</td>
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
