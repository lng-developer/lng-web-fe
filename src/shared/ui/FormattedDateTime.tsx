import { type FC, type ReactNode, memo } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip } from 'antd'
import 'dayjs/locale/vi'
import dayjs, { type Dayjs } from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'

import { useReportTimeZone } from '@/shared/theme/useReportTimeZone'

import styles from './sharedUi.module.scss'

dayjs.extend(relativeTime)

export interface FormattedDateTimeProps {
  readonly value?: string | number | Date | Dayjs | null
  readonly fallback?: ReactNode
  readonly format?: string
  readonly showRelative?: boolean
  readonly showTooltip?: boolean
  readonly className?: string
}

export const FormattedDateTime: FC<FormattedDateTimeProps> = memo(function FormattedDateTime({
  value,
  fallback = '—',
  format,
  showRelative = true,
  showTooltip = true,
  className,
}) {
  const { i18n } = useTranslation()
  const activeTimeZone = useReportTimeZone((s) => s.timeZone)

  if (!value) return <>{fallback}</>

  const parsed = dayjs(value)
  if (!parsed.isValid()) return <>{fallback}</>
  const isCalendarDate = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = isCalendarDate ? parsed : parsed.tz(activeTimeZone)

  const lang = i18n.language === 'vi' ? 'vi' : 'en'
  const localizedDate = date.locale(lang)

  const dateFormatted = format
    ? localizedDate.format(format)
    : localizedDate.format(lang === 'vi' ? 'DD/MM/YYYY' : 'MMM D, YYYY')

  const relativeFormatted = showRelative && !isCalendarDate ? `(${localizedDate.fromNow()})` : null
  const tooltipTitle = showTooltip && !isCalendarDate ? date.format('DD/MM/YYYY HH:mm') : undefined

  const content = (
    <div className={[styles.dateTime, className].filter(Boolean).join(' ')}>
      <span className={styles.dateTimePrimary}>{dateFormatted}</span>
      {relativeFormatted ? (
        <span className={styles.dateTimeRelative}>{relativeFormatted}</span>
      ) : null}
    </div>
  )

  if (tooltipTitle) {
    return <Tooltip title={tooltipTitle}>{content}</Tooltip>
  }

  return content
})

export default FormattedDateTime
