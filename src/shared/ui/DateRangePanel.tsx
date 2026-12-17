import { type PointerEvent, useRef, useState } from 'react'
import { CalendarOutlined, CheckOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'

import type { DateRangePickerProps, DayjsRange } from './DateRangePicker'
import styles from './DateRangePicker.module.scss'

const daySteps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

interface PanelProps extends Pick<DateRangePickerProps, 'disabledDate' | 'allowClear'> {
  ref: React.Ref<HTMLDivElement>
  dragSelect?: boolean
  compact: boolean
  month: Dayjs
  today: Dayjs
  range: DayjsRange
  presets: [Dayjs, Dayjs][]
  onMonthChange: (month: Dayjs) => void
  onSelect: (range: DayjsRange) => void
  onCancel: () => void
  onApply?: () => void
}

export function DateRangePanel({
  ref,
  dragSelect = false,
  compact,
  month,
  today,
  range,
  presets,
  disabledDate,
  allowClear,
  onMonthChange,
  onSelect,
  onCancel,
  onApply,
}: PanelProps) {
  const { t, i18n } = useTranslation()
  const drag = useRef<{ pointerId: number; anchor: Dayjs; end: Dayjs; moved: boolean } | null>(null)
  const suppressPointerClick = useRef(false)
  const [preview, setPreview] = useState<DayjsRange>(null)
  const [fromDate, toDate] = preview ?? range ?? []
  const [start, end] =
    fromDate && toDate && fromDate.isAfter(toDate, 'day') ? [toDate, fromDate] : [fromDate, toDate]
  const labels = [
    t('foundation.controls.today'),
    t('foundation.controls.yesterday'),
    compact ? t('foundation.controls.shortLast7Days') : t('foundation.controls.last7Days'),
    compact ? t('foundation.controls.shortLast30Days') : t('foundation.controls.last30Days'),
  ]
  const invalid = range
    ? !start || !end || disabledDate?.(start) || disabledDate?.(end)
    : !allowClear

  function selectDay(date: Dayjs) {
    if (!start || end) {
      onSelect([date, null])
      if (compact && !date.isSame(month, 'month')) onMonthChange(date.startOf('month'))
    } else {
      onSelect(date.isBefore(start, 'day') ? [date, start] : [start, date])
    }
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    const date = dayjs(event.currentTarget.dataset.calendarDay)
    suppressPointerClick.current = false
    drag.current = { pointerId: event.pointerId, anchor: date, end: date, moved: false }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointerId !== event.pointerId) return
    const hit = document.elementFromPoint
      ? document.elementFromPoint(event.clientX, event.clientY)
      : event.currentTarget
    const cell = hit?.closest<HTMLButtonElement>('button[data-calendar-day]:enabled')
    if (!cell || !event.currentTarget.closest(`.${styles.months}`)?.contains(cell)) return
    const date = dayjs(cell.dataset.calendarDay)
    if (date.isSame(active.end, 'day')) return
    active.end = date
    active.moved = true
    setPreview([active.anchor, date])
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (active?.pointerId !== event.pointerId) return
    drag.current = null
    setPreview(null)
    if (event.type !== 'pointerup' || !active.moved) return
    suppressPointerClick.current = true
    const { anchor, end } = active
    onSelect(end.isBefore(anchor, 'day') ? [end, anchor] : [anchor, end])
  }

  function renderMonth(first: Dayjs, index: number) {
    const offset = first.day()
    const title = first.locale(i18n.language).format(t('foundation.controls.monthFormat'))
    return (
      <section key={first.valueOf()} className={styles.month} aria-label={title}>
        <header>
          {!index && (
            <Button
              aria-label={t('foundation.controls.previousMonth')}
              icon={<LeftOutlined />}
              onClick={() => onMonthChange(month.subtract(1, 'month'))}
            />
          )}
          <strong aria-live="polite">{title}</strong>
          {(compact || index === 1) && (
            <Button
              aria-label={t('foundation.controls.nextMonth')}
              icon={<RightOutlined />}
              onClick={() => onMonthChange(month.add(1, 'month'))}
            />
          )}
        </header>
        <div className={styles.grid}>
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>
              {first
                .add(i - offset, 'day')
                .locale(i18n.language)
                .format('dd')}
            </span>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const date = first.add(i - offset, 'day')
            const adjacent = !date.isSame(first, 'month')
            if (adjacent && !compact) return <span key={i} />
            const from = start?.isSame(date, 'day')
            const to = end?.isSame(date, 'day')
            const inside = start && end && !date.isBefore(start, 'day') && !date.isAfter(end, 'day')
            return (
              <button
                type="button"
                key={i}
                aria-label={date.format('DD/MM/YYYY')}
                aria-current={date.isSame(today, 'day') ? 'date' : undefined}
                aria-pressed={Boolean(from || to || inside)}
                data-adjacent={adjacent}
                data-from={from}
                data-to={to}
                data-range={Boolean(inside)}
                data-calendar-day={dragSelect ? date.format('YYYY-MM-DD') : undefined}
                disabled={disabledDate?.(date)}
                tabIndex={from || (!start && date.isSame(today, 'day')) ? 0 : -1}
                onPointerDown={dragSelect ? startDrag : undefined}
                onPointerMove={dragSelect ? moveDrag : undefined}
                onPointerUp={dragSelect ? endDrag : undefined}
                onPointerCancel={dragSelect ? endDrag : undefined}
                onLostPointerCapture={dragSelect ? endDrag : undefined}
                onKeyDown={(event) => {
                  const step = daySteps[event.key]
                  if (!step) return
                  event.preventDefault()
                  const panel = event.currentTarget.closest('[role="dialog"]')
                  const next = date.add(step, 'day')
                  if (disabledDate?.(next)) return
                  const focusDate = () =>
                    panel
                      ?.querySelector<HTMLButtonElement>(
                        `button[aria-label="${next.format('DD/MM/YYYY')}"]`,
                      )
                      ?.focus()
                  if (
                    !next.isSame(month, 'month') &&
                    (compact || !next.isSame(month.add(1, 'month'), 'month'))
                  ) {
                    onMonthChange(next.startOf('month'))
                    requestAnimationFrame(focusDate)
                  } else focusDate()
                }}
                onClick={(event) => {
                  if (event.detail > 0 && suppressPointerClick.current) return
                  selectDay(date)
                }}
              >
                <span>{date.date()}</span>
              </button>
            )
          })}
        </div>
      </section>
    )
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t('foundation.controls.dateRange')}
      className={compact ? styles.compact : styles.desktop}
      onKeyDownCapture={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onCancel()
        }
      }}
    >
      <div className={styles.shortcuts}>
        {presets.map(([from, to], index) => {
          const active = start?.isSame(from, 'day') && end?.isSame(to, 'day')
          return (
            <button
              key={index}
              type="button"
              aria-pressed={Boolean(active)}
              disabled={disabledDate?.(from) || disabledDate?.(to)}
              onClick={() => {
                onMonthChange(from.startOf('month'))
                onSelect([from, to])
              }}
            >
              {!compact && active && <CheckOutlined />}
              {labels[index]}
            </button>
          )
        })}
        {!compact && allowClear && (
          <Button type="link" onClick={() => onSelect(null)}>
            {t('foundation.controls.clearDates')}
          </Button>
        )}
      </div>
      <div className={styles.months}>
        {renderMonth(month, 0)}
        {!compact && renderMonth(month.add(1, 'month'), 1)}
      </div>
      {!compact && onApply && (
        <footer className={styles.footer}>
          <CalendarOutlined />
          <span aria-live="polite">
            {start?.format('DD/MM/YYYY') ?? t('foundation.controls.startDate')} –{' '}
            {end?.format('DD/MM/YYYY') ?? t('foundation.controls.endDate')}
          </span>
          {start && end && (
            <span className={styles.count}>
              {t('foundation.controls.rangeDays', {
                count: end.startOf('day').diff(start.startOf('day'), 'day') + 1,
              })}
            </span>
          )}
          <Button onClick={onCancel}>{t('common.cancel')}</Button>
          <Button type="primary" disabled={Boolean(invalid)} onClick={onApply}>
            {t('foundation.controls.apply')}
          </Button>
        </footer>
      )}
    </div>
  )
}
