import { useTranslation } from 'react-i18next'

import styles from './FoundationPage.module.scss'
import { formatCurrency } from './operationsDashboardFormatters'

export function WeeklyChange({
  current,
  previous,
  currency,
  compact = false,
}: {
  current?: number | null
  previous?: number | null
  currency?: string
  compact?: boolean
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
      <strong>{display}</strong>
      {compact ? null : <span>{t('foundation.portalDashboard.vsPreviousWeek')}</span>}
    </span>
  )
}
