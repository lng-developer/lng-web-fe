/* eslint-disable react-refresh/only-export-components */
import { memo, useId, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Popover } from 'antd'

import styles from './FoundationPage.module.scss'
import {
  formatChartNumber,
  formatCompactNumber,
  formatCurrency,
} from './operationsDashboardFormatters'
import type { ChannelDatum, TimelinePoint } from './operationsDashboardFinance'
import type { ChartDatum } from './useOperationsDashboard'

function ChartMetricDetails({ item, total }: { item: ChartDatum; total: number }) {
  const { t, i18n } = useTranslation()
  const percent = formatChartNumber(total ? (item.value / total) * 100 : 0, i18n.language)

  return (
    <div className={styles.chartPopover}>
      <strong>{item.label}</strong>
      <div className={styles.chartPopoverRows}>
        <span>{t('foundation.portalDashboard.value')}</span>
        <b>{formatChartNumber(item.value, i18n.language)}</b>
        <span>{t('foundation.portalDashboard.share')}</span>
        <b>{t('foundation.portalDashboard.percentValue', { percent })}</b>
        <span>{t('foundation.portalDashboard.total')}</span>
        <b>{formatChartNumber(total, i18n.language)}</b>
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
  compact = false,
  showPopover = true,
}: {
  data: ChartDatum[]
  total?: number
  compact?: boolean
  showPopover?: boolean
}) {
  const { t, i18n } = useTranslation()
  const max = Math.max(...data.map((item) => item.value), 1)
  const chartTotal = total ?? data.reduce((sum, item) => sum + item.value, 0)
  const heightBase = total && total > 0 ? total : max
  const minHeight = compact ? 34 : 18
  const boost = compact && total ? 1.45 : 1

  return (
    <div className={styles.mockBars}>
      {data.map((item) => {
        const fillPercent = Math.min(100, (item.value / heightBase) * 100 * boost)
        const fillHeight = `${Math.max(minHeight, fillPercent)}%`

        const bar = (
          <button
            type="button"
            aria-label={t('foundation.portalDashboard.metricAriaLabel', {
              label: item.label,
              value: formatChartNumber(item.value, i18n.language),
            })}
            className={styles.mockBarButton}
            style={{ height: fillHeight }}
          >
            <span aria-hidden="true" className={styles.mockBarFill} />
          </button>
        )

        return showPopover ? (
          <Popover
            key={item.label}
            content={<ChartMetricDetails item={item} total={chartTotal} />}
            trigger={['hover', 'focus']}
            mouseEnterDelay={0}
            mouseLeaveDelay={0}
          >
            {bar}
          </Popover>
        ) : (
          <span key={item.label}>{bar}</span>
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
  onExpandedChange,
  expandOnHover = true,
}: {
  points: TimelinePoint[]
  summaryBars?: ChartDatum[]
  summaryTotal?: number
  currency?: string
  compact?: boolean
  onExpandedChange?: (expanded: boolean) => void
  expandOnHover?: boolean
}) {
  const { t, i18n } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const isCompact = compact && (!expandOnHover || !expanded)
  const chartPoints = useMemo(
    () => (isCompact ? selectCompactTimelinePoints(points) : points),
    [isCompact, points],
  )
  const hasProfitData = chartPoints.some((point) => point.incomeGrowth !== null)
  const tooltips = {
    revenue: t('foundation.portalDashboard.revenue'),
    incomeGrowth: t('foundation.portalDashboard.grossProfit'),
  }

  const setDetailExpanded = (next: boolean) => {
    if (!compact) return
    if (expandOnHover) setExpanded(next)
    onExpandedChange?.(next)
  }

  return (
    <div
      role={compact ? 'group' : undefined}
      aria-label={compact ? t('foundation.portalDashboard.summary') : undefined}
      aria-expanded={compact ? expanded : undefined}
      className={`${styles.summaryChartWrap} ${expanded ? styles.summaryChartExpanded : ''}`}
      onMouseEnter={() => setDetailExpanded(true)}
      onMouseLeave={() => setDetailExpanded(false)}
      onFocus={() => setDetailExpanded(true)}
      onBlur={() => setDetailExpanded(false)}
    >
      <div className={styles.summaryRechartsWrap}>
        <ResponsiveContainer width="100%" height={isCompact ? 72 : 350}>
          <LineChart
            data={chartPoints}
            margin={
              isCompact
                ? { top: 6, right: 4, left: 0, bottom: 2 }
                : { top: 12, right: 12, left: -20, bottom: 0 }
            }
          >
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="var(--ant-color-border-secondary, #e2e8f0)"
            />
            {isCompact ? (
              <XAxis
                dataKey="displayDate"
                tickLine={false}
                axisLine={false}
                interval={0}
                height={14}
                padding={{ left: 6, right: 18 }}
                tick={{ fill: 'var(--ant-color-text-tertiary, #94a3b8)', fontSize: 9 }}
              />
            ) : (
              <XAxis
                dataKey="displayDate"
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={14}
                padding={{ left: 6, right: 20 }}
                tick={{ fill: 'var(--ant-color-text-tertiary, #94a3b8)', fontSize: 12 }}
              />
            )}
            {isCompact ? (
              <YAxis
                tickLine={false}
                axisLine={false}
                width={42}
                tickCount={3}
                tick={{ fill: 'var(--ant-color-text-tertiary, #94a3b8)', fontSize: 9 }}
                tickFormatter={(v: number) => formatCompactNumber(v, i18n.language)}
              />
            ) : (
              <YAxis
                tickLine={false}
                axisLine={false}
                tick={{ fill: 'var(--ant-color-text-tertiary, #94a3b8)', fontSize: 11 }}
                tickFormatter={(v: number) => formatCompactNumber(v, i18n.language)}
              />
            )}
            <RechartsTooltip
              formatter={(value, name) => [
                formatCurrency(Number(value), currency, i18n.language),
                tooltips[name as keyof typeof tooltips] ?? name,
              ]}
              contentStyle={{
                background: 'var(--ant-color-bg-elevated, #fff)',
                border: '1px solid var(--ant-color-border-secondary, #e2e8f0)',
                borderRadius: 8,
                boxShadow: '0 8px 20px rgb(15 23 42 / 10%)',
                fontSize: 12,
              }}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              name="revenue"
              stroke="var(--ant-color-primary)"
              isAnimationActive={false}
              strokeWidth={2.5}
              dot={{ r: isCompact ? 2.5 : 3, fill: 'var(--ant-color-primary)' }}
              activeDot={{ r: 6 }}
            />
            {hasProfitData ? (
              <Line
                type="monotone"
                dataKey="incomeGrowth"
                name="incomeGrowth"
                stroke="var(--ant-color-warning)"
                isAnimationActive={false}
                strokeWidth={2.5}
                dot={{ r: isCompact ? 2.5 : 3, fill: 'var(--ant-color-warning)' }}
                activeDot={{ r: 6 }}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Accessible bars preserved for screen-reader/test compliance */}
      {summaryBars && summaryBars.length > 0 && (
        <div className={styles.hiddenAccessibleBars}>
          <MiniBars data={summaryBars} total={summaryTotal} />
        </div>
      )}
    </div>
  )
})

export function DonutGraphic({
  data,
  formatValue,
  innerRadius = 52,
  children,
}: {
  data: Pick<ChannelDatum, 'name' | 'value' | 'color'>[]
  formatValue?: (value: number) => string
  innerRadius?: number
  children?: ReactNode
}) {
  const isEmpty = data.length === 0 || data.every((item) => item.value === 0)
  const slices = isEmpty ? [{ name: '', value: 1, color: 'var(--ant-color-fill-tertiary)' }] : data
  const hasMultipleSlices = slices.length > 1

  return (
    <div className={styles.donutGraphicWrap}>
      <div aria-hidden="true">
        <ResponsiveContainer width={170} height={170}>
          <PieChart accessibilityLayer={false}>
            {formatValue && !isEmpty && (
              <RechartsTooltip
                formatter={(value, name) => [formatValue(Number(value)), name ?? '']}
                position={{ y: 4 }}
                allowEscapeViewBox={{ x: true, y: true }}
                isAnimationActive={false}
                contentStyle={{
                  padding: '4px 8px',
                  background: 'var(--ant-color-bg-spotlight)',
                  border: 0,
                  borderRadius: 'var(--ant-border-radius-sm)',
                  fontSize: 12,
                }}
                itemStyle={{ color: 'var(--ant-color-text-light-solid)' }}
              />
            )}
            <Pie
              data={slices}
              innerRadius={innerRadius}
              outerRadius={78}
              startAngle={90}
              endAngle={-270}
              cornerRadius={hasMultipleSlices ? 5 : 0}
              paddingAngle={hasMultipleSlices ? 4 : 0}
              dataKey="value"
              isAnimationActive={false}
              stroke="none"
            >
              {slices.map(({ name, color }) => (
                <Cell key={name} fill={color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      {children && <div className={styles.donutCenterText}>{children}</div>}
    </div>
  )
}

export const TrafficSourcesDonut = memo(function TrafficSourcesDonut({
  data,
  totalLabel,
  subLabel,
  currency = 'USD',
}: {
  data: ChannelDatum[]
  totalLabel: string
  subLabel: string
  currency?: string
}) {
  const { i18n } = useTranslation()
  return (
    <div className={styles.donutContainer}>
      <DonutGraphic data={data}>
        <strong>{totalLabel}</strong>
        <small>{subLabel}</small>
      </DonutGraphic>

      <div className={styles.donutLegendGrid}>
        {data.map((item) => (
          <div className={styles.donutLegendItem} key={item.name}>
            <span className={styles.donutLegendDot} style={{ background: item.color }} />
            <div className={styles.donutLegendMeta}>
              <span className={styles.donutLegendName}>{item.name}</span>
              <div className={styles.donutLegendStats}>
                <span className={styles.donutLegendValue}>
                  {formatCurrency(item.value, currency, i18n.language)}
                </span>
                <span className={styles.donutLegendPercent}>
                  ({formatChartNumber(item.percent, i18n.language)}%)
                </span>
              </div>
            </div>
          </div>
        ))}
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
  trendText?: React.ReactNode
  targetLabel: string
  revenueLabel: string
  todayLabel?: string
}) {
  const { i18n } = useTranslation()
  const gradientId = useId()
  const arcProgress = Math.min(100, Math.max(0, percent ?? 0))
  // Semi-circle radius = 80, circumference of half-circle = PI * 80 ~= 251.3
  const halfCircumference = Math.PI * 80
  const strokeDashoffset = halfCircumference * (1 - arcProgress / 100)

  return (
    <div className={styles.targetGaugeWrap}>
      <div className={styles.semiCircleSvgWrap}>
        <svg viewBox="0 0 200 115" className={styles.gaugeSvg} aria-hidden="true">
          {/* Background track arc */}
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke="var(--ant-color-fill-tertiary, #e2e8f0)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          {/* Active colored arc */}
          <path
            d="M 20 100 A 80 80 0 0 1 180 100"
            fill="none"
            stroke={arcProgress > 0 ? `url(#${gradientId})` : 'none'}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={halfCircumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: 'stroke-dashoffset 1s ease' }}
          />
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff7a1a" />
              <stop offset="100%" stopColor="#e83b4a" />
            </linearGradient>
          </defs>
        </svg>
        <div className={styles.gaugeCenterLabel}>
          <strong>{percent == null ? '—' : `${formatChartNumber(percent, i18n.language)}%`}</strong>
          {trendBadge ? <span className={styles.gaugeTrendBadge}>{trendBadge}</span> : null}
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

// Keep backwards-compatible DonutChart SVG export for existing unit tests
export function DonutChart({ data }: { data: ChartDatum[] }) {
  const { i18n } = useTranslation()
  const channelData: ChannelDatum[] = useMemo(() => {
    const palette = ['#ff7a1a', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6']
    return data.map((d, i) => ({
      name: d.label,
      value: d.value,
      color: palette[i % palette.length],
      percent: 0,
    }))
  }, [data])

  const total = data.reduce((sum, item) => sum + item.value, 0)

  return (
    <TrafficSourcesDonut
      data={channelData}
      totalLabel={formatChartNumber(total, i18n.language)}
      subLabel="Orders"
    />
  )
}
