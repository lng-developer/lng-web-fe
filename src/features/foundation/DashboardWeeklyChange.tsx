import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined } from '@ant-design/icons'
import { useTranslation } from 'react-i18next'

import styles from './FoundationPage.module.scss'
import { formatCurrency } from './operationsDashboardFormatters'

export function WeeklyChange({
  current,
  previous,
  currency,
  compact = false,
  neutral = false,
}: {
  current?: number | null
  previous?: number | null
  currency?: string
  compact?: boolean
  neutral?: boolean
}) {
  const { t, i18n } = useTranslation()
  if (current == null || previous == null) {
    return (
      <span className={styles.weeklyUnavailable}>
        {compact ? '—' : t('foundation.portalDashboard.noWeeklyComparison')}
      </span>
    )
  }

  const difference = current - previous
  const Direction =
    difference > 0 ? ArrowUpOutlined : difference < 0 ? ArrowDownOutlined : MinusOutlined
  const tone = difference === 0 ? 'steady' : neutral ? 'neutral' : difference > 0 ? 'up' : 'down'
  const percentage = previous > 0 ? difference / previous : difference === 0 ? 0 : null
  const amount = currency
    ? formatCurrency(Math.abs(difference), currency)
    : new Intl.NumberFormat(i18n.language).format(Math.abs(difference))
  const display =
    percentage == null
      ? (difference > 0 ? '+' : '−') + amount
      : new Intl.NumberFormat(i18n.language, {
          style: 'percent',
          signDisplay: 'exceptZero',
          maximumFractionDigits: 1,
        }).format(percentage)
  return (
    <span
      className={styles.weeklyChange}
      aria-label={t('foundation.portalDashboard.weeklyChangeLabel', { change: display })}
    >
      <strong data-tone={tone}>
        <Direction aria-hidden="true" />
        {display}
      </strong>
      {compact ? null : <span>{t('foundation.portalDashboard.vsPreviousWeek')}</span>}
    </span>
  )
}

export function WeeklyComparisonBars({
  current,
  previous,
  scale,
  compact = false,
}: {
  current?: number | null
  previous?: number | null
  scale?: number
  compact?: boolean
}) {
  const { t, i18n } = useTranslation()
  if (current == null && previous == null) return null

  const max = Math.max(1, scale ?? Math.max(current ?? 0, previous ?? 0))
  const format = new Intl.NumberFormat(i18n.language)
  return (
    <div
      className={styles.weeklyBars}
      data-compact={compact}
      role={compact ? undefined : 'group'}
      aria-label={compact ? undefined : t('foundation.portalDashboard.weeklyComparison')}
      aria-hidden={compact || undefined}
    >
      {[
        {
          period: 'current',
          amount: current,
          label: t('foundation.portalDashboard.currentPeriod'),
        },
        {
          period: 'previous',
          amount: previous,
          label: t('foundation.portalDashboard.previousWeek'),
        },
      ].map(({ period, amount, label }) => (
        <div className={styles.weeklyBarRow} key={period} data-period={period}>
          {compact ? null : <span>{label}</span>}
          <div className={styles.weeklyBarTrack} aria-hidden="true">
            <span style={{ width: Math.max(0, ((amount ?? 0) / max) * 100) + '%' }} />
          </div>
          {compact ? null : <strong>{amount == null ? '—' : format.format(amount)}</strong>}
        </div>
      ))}
    </div>
  )
}
