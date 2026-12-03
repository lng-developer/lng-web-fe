import React from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Space, Tooltip, Typography } from 'antd'

import { SectionCard } from '@/shared/ui'

import type { SellerPerformance } from '../api/reportApi'
import styles from '../pages/ReportWorkspacePage.module.scss'
import { formatReportMoney } from './reportFormatters'

type SalesComparisonValue = { amount: number | null; missing: string[] }
export type SalesComparisonRow = SellerPerformance & {
  salesValues?: Record<
    'knownBeforeAds' | 'afterAds' | 'netProfit' | 'adSpend',
    SalesComparisonValue
  >
}

interface ReportProfitComparisonChartProps {
  rows: SalesComparisonRow[]
  currency: string
  variant?: 'profitability' | 'sales'
}

type SalesMetric = 'netProfit' | 'adSpend' | 'revenue' | 'knownBeforeAds' | 'afterAds'

const rankBadges: Record<number, { text: string; bg: string; color: string }> = {
  0: { text: '#1', bg: 'rgba(212, 136, 6, 0.15)', color: '#d48806' },
  1: { text: '#2', bg: 'rgba(140, 140, 140, 0.15)', color: '#8c8c8c' },
  2: { text: '#3', bg: 'rgba(184, 115, 51, 0.15)', color: '#b87333' },
}

export const ReportProfitComparisonChart: React.FC<ReportProfitComparisonChartProps> = React.memo(
  ({ rows, currency, variant = 'profitability' }) => {
    const { t } = useTranslation()
    const [salesMetric, setSalesMetric] = React.useState<SalesMetric>(
      variant === 'sales' ? 'revenue' : 'netProfit',
    )
    const isSalesComparison = variant === 'sales'
    const selectedAmount = (row: SalesComparisonRow) =>
      isSalesComparison && salesMetric !== 'revenue' && row.salesValues
        ? row.salesValues[salesMetric].amount
        : isSalesComparison && salesMetric === 'revenue'
          ? row.revenueAmount
          : isSalesComparison && salesMetric === 'knownBeforeAds'
            ? (row.knownProfitBeforeAdsAmount ?? null)
            : isSalesComparison && salesMetric === 'afterAds'
              ? (row.profitAfterAdsAmount ?? null)
              : isSalesComparison && salesMetric === 'adSpend'
                ? row.adsCoverage === 'RECORDED'
                  ? row.adSpendAmount
                  : null
                : row.netProfitAmount
    const profitAmount = (row: SellerPerformance) => selectedAmount(row) ?? 0
    const isIncompleteRow = (row: SellerPerformance) => selectedAmount(row) == null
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
      ? salesMetric === 'revenue'
        ? t('reports.columns.revenue')
        : salesMetric === 'adSpend'
          ? t('reports.columns.spend')
          : salesMetric === 'knownBeforeAds'
            ? t('reports.profitability.knownBeforeAds')
            : t('reports.metrics.netProfit')
      : t('reports.metrics.netProfit')
    let completeRank = 0

    return (
      <SectionCard title={t('reports.profitability.comparison')}>
        <div
          className={styles.profitComparison}
          role="img"
          aria-label={t('reports.profitability.comparison')}
        >
          {isSalesComparison ? (
            <Space size={4} className={styles.profitComparisonTabs}>
              <Button
                size="small"
                type={salesMetric === 'knownBeforeAds' ? 'primary' : 'text'}
                title={t('reports.profitability.profit1Help')}
                onClick={() => setSalesMetric('knownBeforeAds')}
              >
                {t('reports.profitability.profit1')}
              </Button>
              <Button
                size="small"
                type={salesMetric === 'afterAds' ? 'primary' : 'text'}
                title={t('reports.profitability.profit2Help')}
                onClick={() => setSalesMetric('afterAds')}
              >
                {t('reports.profitability.profit2')}
              </Button>
              <Button
                size="small"
                type={salesMetric === 'netProfit' ? 'primary' : 'text'}
                title={t('reports.profitability.profit3Help')}
                onClick={() => setSalesMetric('netProfit')}
              >
                {t('reports.profitability.profit3')}
              </Button>
              <Button
                size="small"
                type={salesMetric === 'adSpend' ? 'primary' : 'text'}
                onClick={() => setSalesMetric('adSpend')}
              >
                {t('reports.columns.spend')}
              </Button>
              <Button
                size="small"
                type={salesMetric === 'revenue' ? 'primary' : 'text'}
                onClick={() => setSalesMetric('revenue')}
              >
                {t('reports.columns.revenue')}
              </Button>
            </Space>
          ) : null}
          {isSalesComparison && (salesMetric === 'knownBeforeAds' || salesMetric === 'afterAds') ? (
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
                isIncomplete ||
                missing.length > 0 ||
                salesMetric === 'knownBeforeAds' ||
                salesMetric === 'afterAds'
                  ? undefined
                  : rankBadges[completeRank++]
              const amount = profitAmount(row)
              const contributionPct =
                !isIncomplete &&
                missing.length === 0 &&
                salesMetric !== 'knownBeforeAds' &&
                salesMetric !== 'afterAds' &&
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
