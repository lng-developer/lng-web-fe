import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { AimOutlined, DollarOutlined, FundOutlined, ShoppingOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Alert, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { FeedbackAlert, FormattedDateTime, MetricCard, SectionCard } from '@/shared/ui'

import type { AdsDaily, ChannelPerformance } from '../api/reportApi'
import styles from '../pages/ReportWorkspacePage.module.scss'
import { formatReportMoney } from './reportFormatters'

interface ReportAdsTabProps {
  operationalScope: boolean
  adsDailyData?: AdsDaily[]
  isAdsDailyPending: boolean
  adsDailyError?: React.ReactNode
  channelsData?: ChannelPerformance[]
  isChannelsPending: boolean
  channelsError?: React.ReactNode
  filterBar?: React.ReactNode
}

const currencies = new Set(Intl.supportedValuesOf('currency'))
const emptyTotals = { spend: 0, sales: 0, orders: 0 }

function getAdsCurrency(value: string | null): string | undefined {
  const code = value?.trim().toUpperCase()
  return code && currencies.has(code) ? code : undefined
}

function formatAdsMoney(amount: number | null, value: string | null): string {
  const currency = getAdsCurrency(value)
  return currency ? formatReportMoney(amount, currency) : '—'
}

export const ReportAdsTab: React.FC<ReportAdsTabProps> = React.memo(
  ({
    operationalScope,
    adsDailyData = [],
    isAdsDailyPending,
    adsDailyError,
    channelsData = [],
    isChannelsPending,
    channelsError,
    filterBar,
  }) => {
    const { t } = useTranslation()

    const { totalsByCurrency, hasMissingCurrency } = useMemo(() => {
      const totalsByCurrency = new Map<string, typeof emptyTotals>()
      let hasMissingCurrency = false
      for (const row of adsDailyData) {
        const currency = getAdsCurrency(row.currency)
        if (!currency) {
          hasMissingCurrency = true
          continue
        }
        const totals = totalsByCurrency.get(currency) ?? { ...emptyTotals }
        totals.spend += row.spendAmount
        totals.sales += row.attributedSalesAmount
        totals.orders += row.attributedOrdersCount
        totalsByCurrency.set(currency, totals)
      }
      if (!adsDailyData.length) totalsByCurrency.set('USD', emptyTotals)
      return { totalsByCurrency, hasMissingCurrency }
    }, [adsDailyData])

    const adsDailyColumns = useMemo<TableColumnsType<AdsDaily>>(
      () => [
        {
          title: t('reports.columns.date'),
          dataIndex: 'reportDate',
          width: '12%',
          render: (value: string | null) => <FormattedDateTime value={value?.slice(0, 10)} />,
        },
        {
          title: t('reports.columns.channel'),
          width: '20%',
          ellipsis: true,
          render: (_, row) => `${row.salesChannelCode || '—'} · ${row.marketplaceCode || '—'}`,
        },
        {
          title: t('reports.columns.spend'),
          width: '13%',
          align: 'right',
          render: (_, row) => formatAdsMoney(row.spendAmount, row.currency),
        },
        {
          title: t('reports.columns.sales'),
          width: '14%',
          align: 'right',
          render: (_, row) => formatAdsMoney(row.attributedSalesAmount, row.currency),
        },
        {
          title: t('reports.columns.impressions'),
          dataIndex: 'impressions',
          width: '13%',
          align: 'right',
        },
        { title: t('reports.columns.clicks'), dataIndex: 'clicks', width: '10%', align: 'right' },
        {
          title: t('reports.columns.orders'),
          dataIndex: 'attributedOrdersCount',
          width: '10%',
          align: 'right',
        },
        {
          title: t('reports.columns.cpa'),
          width: '10%',
          align: 'right',
          render: (_, row) => formatAdsMoney(row.cpaAmount, row.currency),
        },
      ],
      [t],
    )

    const channelColumns = useMemo<TableColumnsType<ChannelPerformance>>(
      () => [
        {
          title: t('reports.columns.channel'),
          width: '34%',
          ellipsis: true,
          render: (_, row) => `${row.salesChannelCode || '—'} · ${row.marketplaceCode || '—'}`,
        },
        {
          title: t('reports.columns.spend'),
          width: '22%',
          align: 'right',
          render: (_, row) => formatAdsMoney(row.spendAmount, row.currency),
        },
        {
          title: t('reports.columns.sales'),
          width: '25%',
          align: 'right',
          render: (_, row) => formatAdsMoney(row.attributedSalesAmount, row.currency),
        },
        {
          title: t('reports.columns.newBuyers'),
          dataIndex: 'newBuyerCount',
          width: '19%',
          align: 'right',
        },
      ],
      [t],
    )

    if (!operationalScope) {
      return (
        <div className={styles.stack}>
          <Alert type="info" showIcon title={t('reports.scopeLimited')} />
        </div>
      )
    }

    const hasUnavailableAmounts =
      (!adsDailyError && hasMissingCurrency) ||
      (!channelsError && channelsData.some((row) => !getAdsCurrency(row.currency)))

    return (
      <div className={styles.stack}>
        {!adsDailyError &&
          Array.from(totalsByCurrency, ([currency, { spend, sales, orders }]) => (
            <section key={currency} className={styles.currencySection} aria-label={currency}>
              {totalsByCurrency.size > 1 && (
                <Typography.Text strong className={styles.currencyLabel}>
                  {currency}
                </Typography.Text>
              )}
              <div className={styles.metrics}>
                <MetricCard
                  icon={<DollarOutlined />}
                  variant="warning"
                  label={t('reports.columns.spend')}
                  value={formatReportMoney(spend, currency)}
                  loading={isAdsDailyPending}
                />
                <MetricCard
                  icon={<ShoppingOutlined />}
                  variant="primary"
                  label={t('reports.columns.sales')}
                  value={formatReportMoney(sales, currency)}
                  loading={isAdsDailyPending}
                />
                <MetricCard
                  icon={<FundOutlined />}
                  variant="success"
                  label={t('reports.columns.roas')}
                  value={spend > 0 ? `${(sales / spend).toFixed(2)}x` : '—'}
                  loading={isAdsDailyPending}
                />
                <MetricCard
                  icon={<AimOutlined />}
                  variant="neutral"
                  label={t('reports.columns.cpa')}
                  value={formatReportMoney(orders > 0 ? spend / orders : null, currency)}
                  loading={isAdsDailyPending}
                />
              </div>
            </section>
          ))}
        {hasUnavailableAmounts && (
          <FeedbackAlert type="warning" title={t('reports.sales.adsCurrencyUnavailable')} />
        )}
        {filterBar}
        <SectionCard title={t('reports.sales.dailyAds')}>
          <CoreDataTable
            tableLayout="fixed"
            rowKey={(row) =>
              `${row.reportDate}-${row.salesChannelCode}-${row.marketplaceCode}-${row.currency}`
            }
            dataSource={adsDailyData}
            error={adsDailyError}
            loading={isAdsDailyPending}
            pagination={false}
            columns={adsDailyColumns}
            scroll={{}}
          />
        </SectionCard>
        <SectionCard title={t('reports.sales.acquisition')}>
          <CoreDataTable
            tableLayout="fixed"
            rowKey={(row) => `${row.salesChannelCode}-${row.marketplaceCode}-${row.currency}`}
            dataSource={channelsData}
            error={channelsError}
            loading={isChannelsPending}
            pagination={false}
            columns={channelColumns}
            scroll={{}}
          />
        </SectionCard>
      </div>
    )
  },
)

ReportAdsTab.displayName = 'ReportAdsTab'
