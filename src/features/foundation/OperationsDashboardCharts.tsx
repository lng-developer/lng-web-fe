/* eslint-disable react-refresh/only-export-components */
import { type CSSProperties, memo, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Popover } from 'antd'

import styles from './FoundationPage.module.scss'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import {
  formatChartNumber,
  formatCompactNumber,
  formatCurrency,
} from './operationsDashboardFormatters'
import type { ChannelDatum, TimelinePoint } from './operationsDashboardFinance'
import type { ChartDatum } from './useOperationsDashboard'

function ChartMetricDetails({
  item,
  total,
  currency,
}: {
  item: ChartDatum
  total: number
  currency?: string
}) {
  const { t } = useTranslation()
  const percent = total ? Math.round((item.value / total) * 100) : 0
  const formatVal = (val: number) =>
    currency ? formatCurrency(val, currency) : formatChartNumber(val)

  return (
    <div className={styles.chartPopover}>
      <strong>{item.label}</strong>
      <div className={styles.chartPopoverRows}>
        <span>{t('foundation.portalDashboard.value')}</span>
        <b>{formatVal(item.value)}</b>
        <span>{t('foundation.portalDashboard.share')}</span>
        <b>{t('foundation.portalDashboard.percentValue', { percent })}</b>
        <span>{t('foundation.portalDashboard.total')}</span>
        <b>{formatVal(total)}</b>
      </div>
    </div>
  )
}

export function selectCompactTimelinePoints<T>(points: T[], maxPoints = 5): T[] {
  if (points.length <= maxPoints) return points

  const interval = (points.length - 1) / (maxPoints - 1)
  return Array.from({ length: maxPoints }, (_, index) => points[Math.round(index * interval)])
}

export function MiniBars({
  data,
  total,
  currency,
  compact = false,
  showPopover = true,
}: {
  data: ChartDatum[]
  total?: number
  currency?: string
  compact?: boolean
  showPopover?: boolean
}) {
  const { t } = useTranslation()
  const max = Math.max(...data.map((item) => item.value), 1)
  const chartTotal = total ?? data.reduce((sum, item) => sum + item.value, 0)
  const heightBase = max
  const minHeight = compact ? 22 : 18

  return (
    <div className={styles.mockBars}>
      {data.map((item, idx) => {
        const fillPercent = Math.min(100, (item.value / heightBase) * 100)
        const fillHeight = `${Math.max(minHeight, fillPercent)}%`
        const formatted = currency
          ? formatCurrency(item.value, currency)
          : formatChartNumber(item.value)
        const isLatest = idx === data.length - 1

        const bar = (
          <button
            type="button"
            aria-label={t('foundation.portalDashboard.metricAriaLabel', {
              label: item.label,
              value: formatted,
            })}
            className={`${styles.mockBarButton} ${isLatest ? styles.mockBarButtonActive : ''}`}
            style={{ height: fillHeight }}
          >
            <span aria-hidden="true" className={styles.mockBarFill} />
          </button>
        )

        return showPopover ? (
          <Popover
            key={`${item.label}-${idx}`}
            content={<ChartMetricDetails item={item} total={chartTotal} currency={currency} />}
            trigger={['hover', 'focus']}
            mouseEnterDelay={0}
            mouseLeaveDelay={0}
          >
            {bar}
          </Popover>
        ) : (
          <span key={`${item.label}-${idx}`}>{bar}</span>
        )
      })}
    </div>
  )
}

export const SummaryLineChart = memo(function SummaryLineChart({
  points,
  summaryBars,
  summaryTotal,
  currency = 'USD',
  compact = false,
}: {
  points: TimelinePoint[]
  summaryBars?: ChartDatum[]
  summaryTotal?: number
  currency?: string
  compact?: boolean
}) {
  const { t } = useTranslation()
  const chartPoints = useMemo(
    () => (compact ? selectCompactTimelinePoints(points) : points),
    [compact, points],
  )
  const hasProfitData = chartPoints.some((point) => point.incomeGrowth !== null)
  const tooltips = {
    revenue: t('foundation.portalDashboard.revenue'),
    incomeGrowth: t('foundation.portalDashboard.grossProfit'),
  }

  return (
    <div className={styles.summaryChartWrap}>
      <div className={styles.summaryRechartsWrap}>
        <ResponsiveContainer width="100%" height={compact ? 84 : 256}>
          <LineChart
            data={chartPoints}
            margin={
              compact
                ? { top: 6, right: 4, left: 0, bottom: 2 }
                : { top: 10, right: 14, left: -12, bottom: 2 }
            }
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="var(--ant-color-border-secondary)"
            />
            <XAxis
              dataKey="displayDate"
              tickLine={false}
              axisLine={false}
              interval={compact ? 0 : 'preserveStartEnd'}
              minTickGap={18}
              padding={{ left: 6, right: 16 }}
              tick={{ fill: 'var(--ant-color-text-tertiary)', fontSize: compact ? 10 : 12 }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={compact ? 32 : 44}
              tickCount={compact ? 3 : 5}
              tick={{ fill: 'var(--ant-color-text-tertiary)', fontSize: compact ? 10 : 12 }}
              tickFormatter={(v: number) => formatCompactNumber(v)}
            />
            <RechartsTooltip
              formatter={(value, name) => [
                formatCurrency(Number(value), currency),
                tooltips[name as keyof typeof tooltips] ?? name,
              ]}
              contentStyle={{
                background: 'var(--ant-color-bg-elevated)',
                border: '1px solid var(--ant-color-border-secondary)',
                borderRadius: 'var(--ant-border-radius-lg)',
                color: 'var(--ant-color-text)',
                boxShadow: 'var(--ant-box-shadow-secondary)',
              }}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              name="revenue"
              stroke="#f97316"
              isAnimationActive={false}
              strokeWidth={2.5}
              dot={{ r: 3, fill: '#f97316' }}
              activeDot={{ r: 5 }}
            />
            {hasProfitData ? (
              <Line
                type="monotone"
                dataKey="incomeGrowth"
                name="incomeGrowth"
                stroke="#6366f1"
                strokeDasharray="5 4"
                isAnimationActive={false}
                strokeWidth={2.2}
                dot={{ r: 3, fill: '#6366f1' }}
                activeDot={{ r: 5 }}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {!compact ? (
        <div className={styles.summaryChartLegend}>
          <span className={styles.summaryLegendItem}>
            <i className={styles.summaryLegendLineRevenue} aria-hidden="true" />
            {t('foundation.portalDashboard.revenue')}
          </span>
          {hasProfitData ? (
            <span className={styles.summaryLegendItem}>
              <i className={styles.summaryLegendLineProfit} aria-hidden="true" />
              {t('foundation.portalDashboard.grossProfit')}
            </span>
          ) : null}
        </div>
      ) : null}

      {summaryBars && summaryBars.length > 0 && (
        <div className={styles.hiddenAccessibleBars}>
          <MiniBars data={summaryBars} total={summaryTotal} />
        </div>
      )}
    </div>
  )
})

export const TrafficSourcesDonut = memo(function TrafficSourcesDonut({
  data,
  totalLabel,
  subLabel,
  currency = 'USD',
  previousByCode,
  comparisonRange,
  neutralDelta = false,
}: {
  data: ChannelDatum[]
  totalLabel: string
  subLabel: string
  currency?: string
  previousByCode?: Map<string, number>
  comparisonRange?: string
  neutralDelta?: boolean
}) {
  const chartData = useMemo(() => {
    if (!data.length || data.every((d) => d.value === 0)) {
      return [{ name: 'Empty', value: 1, color: 'var(--ant-color-fill-tertiary)' }]
    }
    return data.map((d) => ({ name: d.name, value: d.value, color: d.color }))
  }, [data])

  const isEmpty = !data.length || data.every((d) => d.value === 0)
  const centerStyle = {
    '--donut-total-len': Math.max(5, totalLabel.length),
  } as CSSProperties

  return (
    <div className={styles.donutContainer}>
      <div className={styles.donutGraphicWrap}>
        <ResponsiveContainer width={176} height={176}>
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={54}
              outerRadius={80}
              paddingAngle={isEmpty || chartData.length <= 1 ? 0 : 4}
              dataKey="value"
              isAnimationActive={false}
              stroke="transparent"
            >
              {chartData.map((entry) => (
                <Cell key={`cell-${entry.name}`} fill={entry.color} />
              ))}
            </Pie>
            {!isEmpty ? (
              <RechartsTooltip
                formatter={(value, name) => [formatCurrency(Number(value), currency), String(name)]}
                contentStyle={{
                  background: 'var(--ant-color-bg-elevated)',
                  border: '1px solid var(--ant-color-border-secondary)',
                  borderRadius: 'var(--ant-border-radius-lg)',
                  color: 'var(--ant-color-text)',
                  boxShadow: 'var(--ant-box-shadow-secondary)',
                }}
              />
            ) : null}
          </PieChart>
        </ResponsiveContainer>
        <div className={styles.donutCenterText} style={centerStyle}>
          <strong>{totalLabel}</strong>
          <small>{subLabel}</small>
        </div>
      </div>

      <div className={styles.donutLegendGrid}>
        {data.map((item) => {
          const prevKey = item.code ?? item.name
          const previousValue = previousByCode?.get(prevKey)
          return (
            <div className={styles.donutLegendItem} key={prevKey}>
              <span className={styles.donutLegendDot} style={{ background: item.color }} />
              <div className={styles.donutLegendMeta}>
                <span className={styles.donutLegendName}>{item.name}</span>
                <div className={styles.donutLegendStats}>
                  <span className={styles.donutLegendValue}>
                    {formatCurrency(item.value, currency)}
                  </span>
                  <span className={styles.donutLegendPercent}>({item.percent}%)</span>
                  {previousValue != null ? (
                    <PeriodChangeIcon
                      current={item.value}
                      previous={previousValue}
                      range={comparisonRange}
                      currency={currency}
                      neutral={neutralDelta}
                    />
                  ) : null}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
})

// Semi-circle gauge for Monthly Target
export const MonthlyTargetGauge = memo(function MonthlyTargetGauge({
  percent,
  targetAmount,
  revenueAmount,
  todayAmount,
  trendBadge,
  trendTone = 'up',
  trendText,
  targetLabel,
  revenueLabel,
  todayLabel,
}: {
  percent: number | null
  targetAmount: string
  revenueAmount: string
  todayAmount?: string
  trendBadge?: string
  trendTone?: 'up' | 'down' | 'neutral'
  trendText?: React.ReactNode
  targetLabel: string
  revenueLabel: string
  todayLabel?: string
}) {
  const gradientId = useId()
  const arcProgress = Math.min(100, Math.max(0, percent ?? 0))
  const halfCircumference = Math.PI * 80
  const strokeDashoffset = halfCircumference * (1 - arcProgress / 100)

  return (
    <div className={styles.targetGaugeWrap}>
      <div className={styles.semiCircleSvgWrap}>
        <svg viewBox="0 0 200 115" className={styles.gaugeSvg} aria-hidden="true">
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke="var(--ant-color-fill-tertiary)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke={arcProgress > 0 ? `url(#${gradientId})` : 'none'}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={halfCircumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 0.8s ease' }}
          />
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ea580c" />
            </linearGradient>
          </defs>
        </svg>
        <div className={styles.gaugeCenterLabel}>
          <strong>{percent == null ? '—' : `${percent}%`}</strong>
          {trendBadge ? (
            <span className={styles.gaugeTrendBadge} data-tone={trendTone}>
              {trendBadge}
            </span>
          ) : null}
        </div>
      </div>

      {trendText ? <div className={styles.targetTrendText}>{trendText}</div> : null}

      <div className={styles.targetSubStatsRow}>
        <div className={styles.targetSubStatItem}>
          <strong>{targetAmount}</strong>
          <span>{targetLabel}</span>
        </div>
        <div className={`${styles.targetSubStatItem} ${styles.targetSubStatItemDivider}`}>
          <strong>{revenueAmount}</strong>
          <span>{revenueLabel}</span>
        </div>
        {todayAmount ? (
          <div className={styles.targetSubStatItem}>
            <strong>{todayAmount}</strong>
            <span>{todayLabel}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
})

// Backwards-compatible DonutChart export for shared DashboardVisual & tests
export function DonutChart({ data }: { data: ChartDatum[] }) {
  const { t } = useTranslation()
  const channelData: ChannelDatum[] = useMemo(() => {
    const palette = ['#ea580c', '#fb923c', '#fdba74', '#f59e0b', '#6366f1']
    const sum = data.reduce((acc, item) => acc + item.value, 0)
    return data.map((d, i) => ({
      name: d.label,
      value: d.value,
      color: palette[i % palette.length],
      percent: sum > 0 ? Math.round((d.value / sum) * 100) : 0,
    }))
  }, [data])

  const total = data.reduce((sum, item) => sum + item.value, 0)

  return (
    <TrafficSourcesDonut
      data={channelData}
      totalLabel={String(total)}
      subLabel={t('foundation.portalDashboard.ordersShort')}
    />
  )
}
