import type { TFunction } from 'i18next'

export function formatDuration(totalMinutes: number, t: TFunction): string {
  if (!Number.isFinite(totalMinutes) || totalMinutes < 0) return '—'

  const wholeMinutes = Math.round(totalMinutes)
  const hours = Math.floor(wholeMinutes / 60)
  const minutes = wholeMinutes % 60

  if (hours === 0) return t('common.duration.minutes', { count: minutes })

  const hourText = t('common.duration.hours', { count: hours })
  return minutes === 0
    ? hourText
    : `${hourText} ${t('common.duration.minutes', { count: minutes })}`
}
