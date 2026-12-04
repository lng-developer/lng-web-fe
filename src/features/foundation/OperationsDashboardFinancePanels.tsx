import { useState } from 'react'
import {
  CalendarOutlined,
  DollarOutlined,
  FundOutlined,
  HistoryOutlined,
  SwapOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Segmented, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'

import { SectionCard } from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { WeeklyChange, WeeklyComparisonBars } from './DashboardWeeklyChange'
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
  financeLoading,
  adsLoading,
}: {
  charts: ChannelChartsData
  previousCharts: ChannelChartsData
  financeLoading: boolean
  adsLoading: boolean
}) {
  const { t } = useTranslation()
  const [metric, setMetric] = useState<ChannelMetric>('revenue')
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
  const priorGroups = previousCharts[metric]
  const currencies = [...new Set([...groups, ...priorGroups].map(({ currency }) => currency))]
  const loading = metric === 'revenue' ? financeLoading : adsLoading
  return (
    <section
      aria-label={t('foundation.portalDashboard.channelCharts')}
      className={styles.chartColChannels}
      data-metric={metric}
    >
      <SectionCard
        title={t('foundation.portalDashboard.' + chartOptions[metric].heading)}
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
        ) : currencies.length === 0 ? (
          <p className={styles.dashboardEmpty}>
            {t(
              metric === 'revenue'
                ? 'foundation.portalDashboard.noData'
                : 'foundation.portalDashboard.noAdsForPeriod',
            )}
          </p>
        ) : (
          currencies.map((currency) => {
            const current = groups.find((group) => group.currency === currency)
            const previous = priorGroups.find((group) => group.currency === currency)
            const currentByChannel = new Map(current?.data.map((row) => [row.name, row.value]))
            const previousByChannel = new Map(previous?.data.map((row) => [row.name, row.value]))
            const channels = [...new Set([...currentByChannel.keys(), ...previousByChannel.keys()])]
              .map((name) => ({
                name,
                current: currentByChannel.get(name),
                previous: previousByChannel.get(name),
              }))
              .filter((channel) => Boolean(channel.current || channel.previous))
              .sort(
                (left, right) =>
                  (right.current ?? 0) - (left.current ?? 0) ||
                  (right.previous ?? 0) - (left.previous ?? 0),
              )
            const scale = Math.max(
              1,
              ...channels.flatMap((channel) => [channel.current ?? 0, channel.previous ?? 0]),
            )
            const format = (amount?: number) =>
              amount == null ? '—' : formatCurrency(amount, currency)
            return (
              <div className={styles.channelComparison} key={currency}>
                <dl className={styles.channelTotals}>
                  <div>
                    <dt>
                      <CalendarOutlined aria-hidden="true" />
                      {t('foundation.portalDashboard.currentPeriod')}
                      {currencies.length > 1 ? ' · ' + currency : ''}
                    </dt>
                    <dd>{format(current?.total)}</dd>
                  </div>
                  <div>
                    <dt>
                      <HistoryOutlined aria-hidden="true" />
                      {t('foundation.portalDashboard.previousWeek')}
                    </dt>
                    <dd>{format(previous?.total)}</dd>
                  </div>
                  <div>
                    <dt>
                      <SwapOutlined aria-hidden="true" />
                      {t('foundation.portalDashboard.weeklyDifference')}
                    </dt>
                    <dd>
                      <WeeklyChange
                        current={current?.total}
                        previous={previous?.total}
                        currency={currency}
                        neutral={metric === 'spend'}
                        compact
                      />
                    </dd>
                  </div>
                </dl>
                <div className={styles.channelTotalBars}>
                  <WeeklyComparisonBars
                    current={current?.total}
                    previous={previous?.total}
                    compact
                  />
                </div>
                {channels.length > 0 ? (
                  <div className={styles.channelBreakdown}>
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">{t('foundation.portalDashboard.channel')}</th>
                          <th scope="col">{t('foundation.portalDashboard.currentPeriod')}</th>
                          <th scope="col">{t('foundation.portalDashboard.previousWeek')}</th>
                          <th scope="col">{t('foundation.portalDashboard.weeklyDifference')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {channels.map((channel) => (
                          <tr key={channel.name}>
                            <th scope="row">
                              {channel.name}
                              {channel.current != null && current && current.total > 0 ? (
                                <span className={styles.channelCurrentShare}>
                                  {t('foundation.portalDashboard.currentShare', {
                                    percent: Math.round((channel.current / current.total) * 100),
                                  })}
                                </span>
                              ) : null}
                              <div className={styles.channelComparisonBars}>
                                <WeeklyComparisonBars
                                  current={channel.current}
                                  previous={channel.previous}
                                  scale={scale}
                                  compact
                                />
                              </div>
                            </th>
                            <td>{format(channel.current)}</td>
                            <td>{format(channel.previous)}</td>
                            <td>
                              <WeeklyChange
                                current={channel.current}
                                previous={channel.previous}
                                currency={currency}
                                neutral={metric === 'spend'}
                                compact
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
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
