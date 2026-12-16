import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react'
import { create } from 'zustand'
import type { DateRangeValue } from '@/shared/ui/DateRangePicker'

dayjs.extend(utc)
dayjs.extend(timezone)

export type ReportTimeZone = 'Asia/Ho_Chi_Minh' | 'America/Los_Angeles'

export const DEFAULT_REPORT_TIMEZONE: ReportTimeZone = 'Asia/Ho_Chi_Minh'
export const REPORT_TIMEZONE_STORAGE_KEY = 'lng-web-report-timezone'

function parseReportTimeZone(value: string | null): ReportTimeZone {
  return value === 'America/Los_Angeles' ? 'America/Los_Angeles' : DEFAULT_REPORT_TIMEZONE
}

function getStoredReportTimeZone(): ReportTimeZone {
  try {
    return parseReportTimeZone(window.localStorage.getItem(REPORT_TIMEZONE_STORAGE_KEY))
  } catch {
    return DEFAULT_REPORT_TIMEZONE
  }
}

export function dateRangeToCalendarDays(value: DateRangeValue, timeZone: string): DateRangeValue {
  const dayKey = (value: string | undefined) =>
    value && value.length > 10 ? dayjs(value).tz(timeZone).format('YYYY-MM-DD') : value
  return { dateFrom: dayKey(value.dateFrom), dateTo: dayKey(value.dateTo) }
}

export function getDefaultCalendarRange(days: 1 | 7 | 30, timeZone: string): DateRangeValue {
  const today = dayjs().tz(timeZone)
  return {
    dateFrom: today.subtract(days - 1, 'day').format('YYYY-MM-DD'),
    dateTo: today.format('YYYY-MM-DD'),
  }
}

// Older URLs saved the default range as UTC instants when another filter changed.
export function normalizeCalendarRange(
  { dateFrom, dateTo }: DateRangeValue,
  timeZone: string,
): DateRangeValue {
  const range = { dateFrom, dateTo }
  if (!dateFrom || !dateTo || dateFrom.length <= 10 || dateTo.length <= 10) return range
  if (!dayjs(dateFrom).isValid() || !dayjs(dateTo).isValid()) return range
  for (const zone of new Set([timeZone, DEFAULT_REPORT_TIMEZONE, 'America/Los_Angeles'])) {
    const days = dateRangeToCalendarDays(range, zone)
    const bounds = resolveCalendarDateRange(days, zone)
    if (bounds.dateFrom === dateFrom && bounds.dateTo === dateTo) return days
  }
  return range
}

const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

function localMidnight(day: string, timeZone: string) {
  let formatter = offsetFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    offsetFormatters.set(timeZone, formatter)
  }
  const midnight = `${day}T00:00:00`
  const offsetAt = (instant: Date) =>
    formatter
      .formatToParts(instant)
      .find((part) => part.type === 'timeZoneName')
      ?.value.slice(3) || 'Z'
  // Recheck at local midnight because the offset can change after UTC midnight.
  const candidate = new Date(midnight + offsetAt(new Date(midnight + 'Z')))
  return new Date(midnight + offsetAt(candidate)).getTime()
}

export function resolveCalendarDateRange(value: DateRangeValue, timeZone: string): DateRangeValue {
  const resolveDay = (value: string | undefined, edge: 'start' | 'end') => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
    const day = dayjs.utc(value)
    if (!day.isValid() || day.format('YYYY-MM-DD') !== value) return undefined
    const boundary =
      edge === 'start'
        ? localMidnight(value, timeZone)
        : localMidnight(day.add(1, 'day').format('YYYY-MM-DD'), timeZone) - 1
    return new Date(boundary).toISOString()
  }

  return {
    dateFrom: resolveDay(value.dateFrom, 'start'),
    dateTo: resolveDay(value.dateTo, 'end'),
  }
}

type ReportTimeZoneState = {
  timeZone: ReportTimeZone
  setTimeZone: (timeZone: ReportTimeZone) => void
}

export const useReportTimeZone = create<ReportTimeZoneState>((set) => ({
  timeZone: typeof window === 'undefined' ? DEFAULT_REPORT_TIMEZONE : getStoredReportTimeZone(),
  setTimeZone: (timeZone) => {
    try {
      window.localStorage.setItem(REPORT_TIMEZONE_STORAGE_KEY, timeZone)
    } catch {
      // Ignore storage failures in restricted browser environments.
    }
    set({ timeZone })
  },
}))

export function useZonedDateRange(days?: 1 | 7 | 30) {
  const timeZone = useReportTimeZone((state) => state.timeZone)
  const [selection, setSelection] = useState<DateRangeValue>()
  const { dateFrom, dateTo } = selection ?? (days ? getDefaultCalendarRange(days, timeZone) : {})
  const dates = useMemo(
    () => resolveCalendarDateRange({ dateFrom, dateTo }, timeZone),
    [dateFrom, dateTo, timeZone],
  )
  const setDates = useCallback(
    (range?: DateRangeValue) => {
      setSelection(range && dateRangeToCalendarDays(range, timeZone))
    },
    [timeZone],
  )
  return { dates, setDates, timeZone }
}

export function useOnReportTimeZoneChange(handler: () => void) {
  const onChange = useEffectEvent(handler)
  useEffect(
    () =>
      useReportTimeZone.subscribe((current, previous) => {
        if (current.timeZone !== previous.timeZone) onChange()
      }),
    [],
  )
}

export function useZonedPage() {
  const [page, setPage] = useState(1)
  useOnReportTimeZoneChange(() => setPage(1))
  return [page, setPage] as const
}
