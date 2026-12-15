import React from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Space, Tooltip, Typography } from 'antd'

import { SectionCard } from '@/shared/ui'

import type { SellerPerformance } from '../api/reportApi'
import styles from '../pages/ReportWorkspacePage.module.scss'
import { formatReportMoney } from './reportFormatters'

type SalesComparisonValue = { amount: number | null; missing: string[] }
export type SalesComparisonRow = Pick<
  SellerPerformance,
  'sellerEmployeeCode' | 'sellerName' | 'revenueAmount' | 'netProfitAmount'
> & {
  salesValues?: Record<'grossProfit' | 'profitAfterExpenses', SalesComparisonValue>
}

interface ReportProfitComparisonChartProps {
  rows: SalesComparisonRow[]
  currency: string
  variant?: 'profitability' | 'sales'
}

type SalesMetric = 'revenue' | 'grossProfit' | 'profitAfterExpenses'

const salesTabs = [
  ['revenue', 'reports.columns.revenue'],
  ['grossProfit', 'reports.profitability.profit1', 'reports.profitability.profit1Help'],
  ['profitAfterExpenses', 'reports.profitability.profit2', 'reports.profitability.profit2Help'],
] as const

const rankBadges: Record<number, { text: string; bg: string; color: string }> = {
  0: { text: '#1', bg: 'rgba(212, 136, 6, 0.15)', color: '#d48806' },
  1: { text: '#2', bg: 'rgba(140, 140, 140, 0.15)', color: '#8c8c8c' },
  2: { text: '#3', bg: 'rgba(184, 115, 51, 0.15)', color: '#b87333' },
}

export const ReportProfitComparisonChart: React.FC<ReportProfitComparisonChartProps> = React.memo(
  ({ rows, currency, variant = 'profitability' }) => {
    const { t } = useTranslation()
    const [salesMetric, setSalesMetric] = React.useState<SalesMetric>('revenue')
    const isSalesComparison = variant === 'sales'
    const selectedAmount = (row: SalesComparisonRow) =>
      !isSalesComparison
        ? row.netProfitAmount
        : salesMetric === 'revenue'
          ? row.revenueAmount
          : (row.salesValues?.[salesMetric].amount ?? null)
    const profitAmount = (row: SalesComparisonRow) => selectedAmount(row) ?? 0
    const isIncompleteRow = (row: SalesComparisonRow) => selectedAmount(row) == null
    const sortedRows = [...rows].sort((left, right) => {
      if (isIncompleteRow(left) !== isIncompleteRow(right)) return isIncompleteRow(left) ? 1 : -1
      return profitAmount(right) - profitAmount(left)
    })
    const visibleRows = isSalesComparison ? sortedRows : sortedRows.slice(0, 8)
    const shouldScrollRows = isSalesComparison && visibleRows.length > 8
    const scale = Math.max(...rows.map((row) => Math.abs(profitAmount(row))), 1)
    const totalPositiveProfit = rows.reduce(
      (sum, row) =>
        sum +
        (isIncompleteRow(row) ||
        (isSalesComparison &&
          salesMetric !== 'revenue' &&
          (row.salesValues?.[salesMetric].missing.length ?? 0) > 0)
          ? 0
          : Math.max(profitAmount(row), 0)),
      0,
    )
    const metricLabel = isSalesComparison
      ? t(salesTabs.find(([key]) => key === salesMetric)![1])
      : t('reports.metrics.netProfit')
    let completeRank = 0

    return (
      <SectionCard title={t('reports.profitability.comparison')}>
        <div
          className={styles.profitComparison}
          role={isSalesComparison ? 'group' : 'img'}
          aria-label={t('reports.profitability.comparison')}
        >
          {isSalesComparison ? (
            <Space wrap size={4} className={styles.profitComparisonTabs}>
              {salesTabs.map(([key, label, help]) => (
                <Button
                  key={key}
                  size="small"
                  type={salesMetric === key ? 'primary' : 'text'}
                  aria-pressed={salesMetric === key}
                  title={help ? t(help) : undefined}
                  onClick={() => setSalesMetric(key)}
                >
                  {t(label)}
                </Button>
              ))}
            </Space>
          ) : null}
          {isSalesComparison && salesMetric !== 'revenue' ? (
            <Typography.Text type="secondary">
              {t('reports.profitability.chartPartial')}
            </Typography.Text>
          ) : null}
          <div
            className={
              shouldScrollRows ? styles.profitComparisonRowsScrollable : styles.profitComparisonRows
            }
          >
            {visibleRows.map((row) => {
              const isIncomplete = isIncompleteRow(row)
              const missing =
                isSalesComparison && salesMetric !== 'revenue'
                  ? (row.salesValues?.[salesMetric].missing ?? [])
                  : []
              const rank =
                isIncomplete || missing.length > 0 || salesMetric === 'grossProfit'
                  ? undefined
                  : rankBadges[completeRank++]
              const amount = profitAmount(row)
              const contributionPct =
                !isIncomplete &&
                missing.length === 0 &&
                salesMetric !== 'grossProfit' &&
                totalPositiveProfit > 0 &&
                amount > 0
                  ? ((amount / totalPositiveProfit) * 100).toFixed(1)
                  : null

              return (
                <div key={row.sellerEmployeeCode || row.sellerName} className={styles.profitRow}>
                  <div className={styles.profitSellerMeta}>
                    <div className={styles.profitSellerNameLine}>
                      {rank ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 5px',
                            borderRadius: 4,
                            background: rank.bg,
                            color: rank.color,
                            flexShrink: 0,
                          }}
                        >
                          {rank.text}
                        </span>
                      ) : null}
                      <Typography.Text
                        className={styles.profitSellerName}
                        title={row.sellerName || row.sellerEmployeeCode || '—'}
                      >
                        {row.sellerName || row.sellerEmployeeCode || '—'}
                      </Typography.Text>
                    </div>
                  </div>
                  <Tooltip
                    title={
                      contributionPct != null
                        ? t('reports.profitability.contribution', {
                            percent: contributionPct,
                            metric: metricLabel,
                          })
                        : undefined
                    }
                  >
                    <div className={styles.profitTrack}>
                      <span
                        className={
                          isIncomplete
                            ? styles.profitBarIncomplete
                            : amount >= 0
                              ? styles.profitBar
                              : styles.profitBarNegative
                        }
                        style={{
                          width: `${isIncomplete ? 100 : (Math.abs(amount) / scale) * 100}%`,
                        }}
                      />
                    </div>
                  </Tooltip>
                  <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <Typography.Text strong>
                      {isIncomplete
                        ? isSalesComparison
                          ? '—'
                          : t('reports.profitability.incomplete')
                        : formatReportMoney(amount, currency)}
                      {!isIncomplete && missing.length > 0 ? (
                        <Tooltip
                          title={t('reports.profitability.comparisonMissing', {
                            details: missing.join('; '),
                          })}
                        >
                          <Typography.Text type="warning"> *</Typography.Text>
                        </Tooltip>
                      ) : null}
                    </Typography.Text>
                    {contributionPct != null ? (
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--ant-color-text-secondary)',
                          lineHeight: 1,
                          marginTop: 2,
                        }}
                      >
                        {contributionPct}%
                      </div>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </SectionCard>
    )
  },
)

ReportProfitComparisonChart.displayName = 'ReportProfitComparisonChart'
