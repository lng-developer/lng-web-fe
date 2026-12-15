import { useTranslation } from 'react-i18next'
import { Button, Tooltip } from 'antd'

import styles from '@/shared/i18n/LanguageSwitch.module.scss'

import { type ReportTimeZone, useReportTimeZone } from './useReportTimeZone'

export function TimeZoneSwitch() {
  const { t } = useTranslation()
  const { timeZone, setTimeZone } = useReportTimeZone()
  const isUsPacific = timeZone === 'America/Los_Angeles'
  const nextTimeZone: ReportTimeZone = isUsPacific ? 'Asia/Ho_Chi_Minh' : 'America/Los_Angeles'

  const currentLabel = t(
    isUsPacific
      ? 'foundation.portalDashboard.timeZoneUsPacific'
      : 'foundation.portalDashboard.timeZoneVn',
  )
  const tooltipTitle = isUsPacific
    ? t('foundation.portalDashboard.timeZoneSwitchToVn')
    : t('foundation.portalDashboard.timeZoneSwitchToUs')

  return (
    <Tooltip title={tooltipTitle}>
      <Button
        aria-label={`${currentLabel}. ${tooltipTitle}`}
        className={styles.button}
        type="text"
        onClick={() => setTimeZone(nextTimeZone)}
      >
        <span key={timeZone} className={styles.label}>
          {currentLabel}
        </span>
      </Button>
    </Tooltip>
  )
}
