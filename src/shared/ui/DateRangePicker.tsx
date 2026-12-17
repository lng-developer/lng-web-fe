import { memo, useMemo, useState, useSyncExternalStore, useRef, type ComponentRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowRightOutlined, CalendarOutlined } from '@ant-design/icons'
import { DatePicker } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'
import utc from 'dayjs/plugin/utc'
import timezone from 'dayjs/plugin/timezone'
import { resolveCalendarDateRange } from '@/shared/theme/useReportTimeZone'
import { DateRangePanel } from './DateRangePanel'
import styles from './DateRangePicker.module.scss'

dayjs.extend(utc)
dayjs.extend(timezone)

export type DateRangeValue = {
  dateFrom?: string
  dateTo?: string
}

export interface DateRangePickerProps {
  readonly timeZone?: string
  readonly value?: DateRangeValue
  readonly onChange?: (value: DateRangeValue) => void
  readonly allowClear?: boolean
  readonly selectOnChange?: boolean
  readonly disabled?: boolean
  readonly disabledDate?: (date: Dayjs) => boolean
  readonly placeholder?: [string, string]
  readonly style?: React.CSSProperties
  readonly className?: string
  readonly 'aria-label'?: string
}

export type DayjsRange = [Dayjs | null, Dayjs | null] | null

// eslint-disable-next-line react-refresh/only-export-components -- exported for deterministic date-boundary tests
export function getDateRangePreset(days: 1 | 7 | 30, today = dayjs()): [Dayjs, Dayjs] {
  return [today.subtract(days - 1, 'day').startOf('day'), today.endOf('day')]
}

// eslint-disable-next-line react-refresh/only-export-components -- exported for deterministic date-boundary tests
export function serializeDateRange(value: DayjsRange, timeZone?: string): DateRangeValue {
  if (!value?.[0] || !value[1]) return {}
  if (timeZone) {
    return resolveCalendarDateRange(
      {
        dateFrom: value[0].format('YYYY-MM-DD'),
        dateTo: value[1].format('YYYY-MM-DD'),
      },
      timeZone,
    )
  }
  return {
    dateFrom: value[0].startOf('day').toISOString(),
    dateTo: value[1].endOf('day').toISOString(),
  }
}

// eslint-disable-next-line react-refresh/only-export-components -- exported for default date filtering across modules
export function getDefaultDateRange(
  days: 1 | 7 | 30 = 7,
  today = dayjs(),
  timeZone?: string,
): DateRangeValue {
  const calendarDay = timeZone ? dayjs.utc(today.tz(timeZone).format('YYYY-MM-DD')) : today
  return serializeDateRange(getDateRangePreset(days, calendarDay), timeZone)
}

const compactQuery = '(max-width: 679px)'

function subscribeToViewport(notify: () => void) {
  const media = window.matchMedia(compactQuery)
  media.addEventListener('change', notify)
  return () => media.removeEventListener('change', notify)
}

function calendarDay(value: string | undefined, timeZone?: string) {
  if (!value) return null
  // Keep wall dates in the picker's local calendar until the range is committed.
  return timeZone && value.length > 10
    ? dayjs(dayjs(value).tz(timeZone).format('YYYY-MM-DD'))
    : dayjs(value)
}

export const DateRangePicker = memo(function DateRangePicker({
  value,
  timeZone,
  onChange,
  style,
  allowClear = true,
  selectOnChange = false,
  disabledDate,
  ...props
}: DateRangePickerProps) {
  const { t } = useTranslation()
  const compact = useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(compactQuery).matches,
  )
  const pickerValue: DayjsRange = useMemo(
    () =>
      value?.dateFrom || value?.dateTo
        ? [calendarDay(value.dateFrom, timeZone), calendarDay(value.dateTo, timeZone)]
        : null,
    [value?.dateFrom, value?.dateTo, timeZone],
  )
  // undefined closes the panel, null is an explicit draft clear.
  const [draft, setDraft] = useState<DayjsRange>()
  const open = draft !== undefined
  const range = open ? draft : pickerValue
  const [month, setMonth] = useState(() => dayjs().startOf('month'))
  const today = timeZone ? dayjs(dayjs().tz(timeZone).format('YYYY-MM-DD')) : dayjs().startOf('day')

  const panel = useRef<HTMLDivElement>(null)
  const picker = useRef<ComponentRef<typeof DatePicker.RangePicker>>(null)

  function close() {
    picker.current?.blur()
    setDraft(undefined)
  }

  function publish(next: DayjsRange) {
    const [start, end] = next ?? []
    const ordered: DayjsRange = start && end && start.isAfter(end, 'day') ? [end, start] : next
    onChange?.(serializeDateRange(ordered, timeZone))
  }

  function commit(next: DayjsRange) {
    if (next && (!next[0] || !next[1] || disabledDate?.(next[0]) || disabledDate?.(next[1]))) return
    close()
    publish(next)
  }

  function publishSelection(next: DayjsRange) {
    const [start, end] = next ?? []
    const from = start ?? end
    const to = end ?? start
    if (from && to && !disabledDate?.(from) && !disabledDate?.(to)) publish([from, to])
  }

  function select(next: DayjsRange) {
    if ((selectOnChange && !next) || ((selectOnChange || compact) && next?.[0] && next[1])) {
      commit(next)
      return
    }
    setDraft(next)
    if (selectOnChange) publishSelection(next)
  }

  return (
    <DatePicker.RangePicker
      {...props}
      ref={picker}
      classNames={{ root: styles.trigger, popup: { root: styles.popup } }}
      prefix={<CalendarOutlined />}
      separator={<ArrowRightOutlined />}
      suffixIcon={null}
      allowClear={allowClear}
      disabledDate={disabledDate}
      format="DD/MM/YYYY"
      inputReadOnly={compact}
      placeholder={
        props.placeholder ?? [t('foundation.controls.startDate'), t('foundation.controls.endDate')]
      }
      style={{ width: '100%', maxWidth: 280, ...style }}
      value={range}
      open={open}
      onOpenChange={(visible) => {
        if (!visible) close()
        else if (!open) {
          setMonth((pickerValue?.[0] ?? pickerValue?.[1] ?? today).startOf('month'))
          setDraft(pickerValue)
        }
      }}
      onClear={() => commit(null)}
      onCalendarChange={(next, _, info) => {
        if (!open) return
        setDraft(next)
        if (selectOnChange) publishSelection(next)
        const date = next[info.range === 'start' ? 0 : 1]
        if (date) setMonth(date.startOf('month'))
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' && open) {
          event.preventDefault()
          const target =
            panel.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]:enabled') ??
            panel.current?.querySelector<HTMLButtonElement>('button[data-adjacent="false"]:enabled')
          target?.focus()
        }
        if (event.key === 'Escape') close()
        if (event.key === 'Enter' && open && range?.[0] && range[1]) commit(range)
      }}
      panelRender={() =>
        open && (
          <DateRangePanel
            ref={panel}
            compact={compact}
            dragSelect={selectOnChange}
            month={month}
            today={today}
            range={range}
            onMonthChange={setMonth}
            onSelect={select}
            onCancel={close}
            onApply={selectOnChange ? undefined : () => commit(range)}
            allowClear={allowClear}
            disabledDate={disabledDate}
            presets={[
              getDateRangePreset(1, today),
              getDateRangePreset(1, today.subtract(1, 'day')),
              getDateRangePreset(7, today),
              getDateRangePreset(30, today),
            ]}
          />
        )
      }
    />
  )
})
