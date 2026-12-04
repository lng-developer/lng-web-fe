import { useState } from 'react'
import { WarningOutlined } from '@ant-design/icons'
import { Segmented, Skeleton } from 'antd'
import { useTranslation } from 'react-i18next'

import { SectionCard } from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { TrafficSourcesDonut } from './OperationsDashboardCharts'
import type { CashFlowRow, ChannelSplit } from './operationsDashboardFinance'
import { formatCurrency } from './operationsDashboardFormatters'

const chartOptions = {
  revenue: { label: 'revenue', heading: 'revenueByChannel' },
  spend: { label: 'adsSpend', heading: 'adsSpendByChannel' },
  adSales: { label: 'adsSales', heading: 'adsSalesByChannel' },
} as const

type Metric = keyof typeof chartOptions

export function ChannelCharts({
  charts,
  financeLoading,
  adsLoading,
}: {
  charts: Record<Metric, ChannelSplit[]>
  financeLoading: boolean
  adsLoading: boolean
}) {
  const { t } = useTranslation()
  const [metric, setMetric] = useState<Metric>('revenue')
  const options = (Object.keys(chartOptions) as Metric[]).map((key) => ({
    value: key,
    label: t('foundation.portalDashboard.' + chartOptions[key].label),
  }))
  const groups = charts[metric]
  const loading = metric === 'revenue' ? financeLoading : adsLoading
  return (
    <section
      aria-label={t('foundation.portalDashboard.channelCharts')}
      className={styles.chartColDonut}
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
        <div className={styles.channelChartViewport}>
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
            groups.map(({ currency, total, data }) => (
              <TrafficSourcesDonut
                key={currency}
                data={data}
                currency={currency}
                totalLabel={formatCurrency(total, currency)}
                subLabel={
                  groups.length > 1
                    ? currency
                    : t('foundation.portalDashboard.' + chartOptions[metric].label)
                }
              />
            ))
          )}
        </div>
      </SectionCard>
    </section>
  )
}

export function RevenueProfitTable({
  rows,
  missingCostItemCount,
  loading,
}: {
  rows: CashFlowRow[]
  missingCostItemCount: number
  loading: boolean
}) {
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
        {missingCostItemCount > 0 ? (
          <div role="status" className={styles.missingCostAlertRow}>
            <WarningOutlined aria-hidden="true" />
            <span>
              {t('foundation.portalDashboard.missingCostItemsAlert', {
                count: missingCostItemCount,
              })}
            </span>
          </div>
        ) : null}
      </SectionCard>
    </section>
  )
}
