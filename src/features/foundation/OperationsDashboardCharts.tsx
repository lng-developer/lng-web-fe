import { type CSSProperties, memo, useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Popover, Tooltip } from 'antd'

import styles from './FoundationPage.module.scss'
import { DashboardCount } from './DashboardMotion'
import { useDashboardMotion, useDashboardNumber } from './useDashboardMotion'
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

export function SummaryLegend({ compact, profit }: { compact?: boolean; profit: boolean }) {
  const { t } = useTranslation()
  return (
    <div className={compact ? styles.summaryCompactMeta : styles.summaryChartLegend}>
      <span className={styles.summaryLegendItem}>
        <i className={styles.summaryLegendLineRevenue} aria-hidden="true" />
        {t('foundation.portalDashboard.revenue')}
      </span>
      {profit && (
        <span className={styles.summaryLegendItem}>
          <i className={styles.summaryLegendLineProfit} aria-hidden="true" />
          {t('foundation.portalDashboard.grossProfit')}
        </span>
      )}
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
  const hasProfitData = points.some((point) => point.incomeGrowth !== null)
  const animate = useDashboardMotion()
  const dayOnly = points[0]?.date.slice(0, 7) === points.at(-1)?.date.slice(0, 7)
  const dotRadius = compact && points.length > 7 ? 2 : 3
  const tooltips = {
    revenue: t('foundation.portalDashboard.revenue'),
    incomeGrowth: t('foundation.portalDashboard.grossProfit'),
  }

  return (
    <div className={styles.summaryChartWrap}>
      <div
        className={styles.summaryRechartsWrap}
        style={{ height: compact ? 84 : 'clamp(220px, 44vh, 410px)' }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={points}
            margin={
              compact
                ? { top: 6, right: 4, left: 0, bottom: 2 }
                : { top: 14, right: 12, left: 0, bottom: 4 }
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
              tickFormatter={dayOnly ? (label: string) => label.split(' ')[0] : undefined}
              interval="preserveStartEnd"
              minTickGap={compact ? 3 : dayOnly ? 8 : 18}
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
              itemSorter={(item) => (item.dataKey === 'revenue' ? 0 : 1)}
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
              stroke="var(--ant-color-primary)"
              isAnimationActive={animate}
              animationBegin={0}
              animationDuration={compact ? 700 : 380}
              strokeWidth={2.5}
              dot={{ r: dotRadius, fill: 'var(--ant-color-primary)' }}
              activeDot={{ r: 5 }}
            />
            {hasProfitData ? (
              <Line
                type="monotone"
                dataKey="incomeGrowth"
                name="incomeGrowth"
                stroke="var(--ant-color-warning)"
                strokeDasharray="5 4"
                isAnimationActive={animate}
                animationBegin={0}
                animationDuration={compact ? 700 : 380}
                strokeWidth={2.2}
                dot={{ r: dotRadius, fill: 'var(--ant-color-warning)' }}
                activeDot={{ r: 5 }}
              />
            ) : null}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {!compact && <SummaryLegend profit={hasProfitData} />}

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
  total,
  subLabel,
  currency = 'USD',
  previousByCode,
  comparisonRange,
  neutralDelta = false,
}: {
  data: ChannelDatum[]
  totalLabel: string
  total?: number
  subLabel: string
  currency?: string
  previousByCode?: Map<string, number>
  comparisonRange?: string
  neutralDelta?: boolean
}) {
  const arcs = useMemo(() => {
    // Only positive amounts form arcs. Keep signed amounts in the total and legend.
    const positive = data.filter((item) => item.value > 0)
    const sum = positive.reduce((acc, item) => acc + item.value, 0)
    const gap = positive.length > 1 ? Math.min(4, 180 / positive.length) : 0
    const available = 360 - positive.length * gap
    let offset = 0
    const segments = []
    for (const item of positive) {
      const angle = (available * item.value) / sum
      segments.push({ item, angle, offset })
      offset += angle + gap
    }
    return segments
  }, [data])

  const centerStyle = {
    '--donut-total-len': Math.max(5, totalLabel.length),
  } as CSSProperties

  return (
    <div className={styles.donutContainer}>
      <div className={styles.donutGraphicWrap}>
        <svg
          width="176"
          height="176"
          viewBox="0 0 176 176"
          fill="none"
          strokeWidth={26}
          aria-hidden="true"
        >
          {arcs.length === 0 && (
            <circle cx="88" cy="88" r="67" stroke="var(--ant-color-fill-tertiary)" />
          )}
          {arcs.map(({ item, angle, offset }) => (
            <Tooltip
              key={item.code ?? item.name}
              title={`${item.name} · ${formatCurrency(item.value, currency)}`}
            >
              <circle
                className={styles.donutArc}
                cx="88"
                cy="88"
                r="67"
                transform="rotate(-90 88 88)"
                pathLength={360}
                stroke={item.color}
                strokeDasharray={`${angle} 360`}
                strokeDashoffset={-offset}
              />
            </Tooltip>
          ))}
        </svg>
        <div className={styles.donutCenterText} style={centerStyle}>
          <strong>
            {total == null ? (
              totalLabel
            ) : (
              <DashboardCount value={total} format={(n) => formatCurrency(n, currency)} />
            )}
          </strong>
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
  trendBadge,
  trendTone = 'up',
  trendText,
  targetLabel,
  revenueLabel,
}: {
  percent: number | null
  targetAmount: string
  revenueAmount: React.ReactNode
  trendBadge?: string
  trendTone?: 'up' | 'down' | 'neutral'
  trendText?: React.ReactNode
  targetLabel: string
  revenueLabel: string
}) {
  const gradientId = useId()
  const displayedPercent = useDashboardNumber(percent)
  const arcProgress = Math.min(100, Math.max(0, displayedPercent ?? 0))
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
          />
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--ant-color-primary-hover)" />
              <stop offset="100%" stopColor="var(--ant-color-primary)" />
            </linearGradient>
          </defs>
        </svg>
        <div className={styles.gaugeCenterLabel}>
          <strong>{displayedPercent == null ? '—' : `${Math.round(displayedPercent)}%`}</strong>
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
      </div>
    </div>
  )
})

// Backwards-compatible DonutChart export for shared DashboardVisual & tests
export function DonutChart({ data }: { data: ChartDatum[] }) {
  const { t } = useTranslation()
  const channelData: ChannelDatum[] = useMemo(() => {
    const palette = [
      'var(--ant-color-primary)',
      'var(--ant-color-primary-hover)',
      'var(--ant-color-primary-border-hover)',
      'var(--ant-color-warning)',
      'var(--ant-color-info)',
    ]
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
