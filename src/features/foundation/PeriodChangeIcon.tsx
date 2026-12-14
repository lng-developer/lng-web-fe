import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined } from '@ant-design/icons'
import { Tooltip } from 'antd'
import { useTranslation } from 'react-i18next'

import styles from './FoundationPage.module.scss'
import { dashboardNumberFormatter } from './operationsDashboardFormatters'

export function PeriodChangeIcon({
  current,
  previous,
  range,
  currency,
  neutral = false,
}: {
  current?: number | null
  previous?: number | null
  range?: string
  currency?: string
  neutral?: boolean
}) {
  const { t, i18n } = useTranslation()
  if (current == null || previous == null) return null

  const difference = current - previous
  const Direction =
    difference > 0 ? ArrowUpOutlined : difference < 0 ? ArrowDownOutlined : MinusOutlined
  const tone = difference === 0 ? 'steady' : neutral ? 'neutral' : difference > 0 ? 'up' : 'down'
  const amount = dashboardNumberFormatter(
    i18n.language,
    currency ? { style: 'currency', currency } : undefined,
  )
  const percentage = previous > 0 ? difference / previous : difference === 0 ? 0 : null
  const change =
    percentage == null
      ? (difference > 0 ? '+' : '−') + amount.format(Math.abs(difference))
      : dashboardNumberFormatter(i18n.language, {
          style: 'percent',
          signDisplay: 'exceptZero',
        }).format(percentage)
  const label = t('foundation.portalDashboard.periodChangeLabel', { change })

  return (
    <Tooltip
      trigger={['hover', 'focus', 'click']}
      title={
        <div>
          <strong>{label}</strong>
          {range ? <div>{range}</div> : null}
          <div>
            {t('foundation.portalDashboard.previousPeriodValue', {
              value: amount.format(previous),
            })}
          </div>
        </div>
      }
    >
      <button type="button" className={styles.periodChangeIcon} data-tone={tone} aria-label={label}>
        <Direction aria-hidden="true" />
        <span>{change}</span>
      </button>
    </Tooltip>
  )
}
