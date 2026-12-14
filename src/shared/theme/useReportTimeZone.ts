import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'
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
    value ? dayjs(value).tz(timeZone).format('YYYY-MM-DD') : undefined
  return { dateFrom: dayKey(value.dateFrom), dateTo: dayKey(value.dateTo) }
}

export function resolveCalendarDateRange(value: DateRangeValue, timeZone: string): DateRangeValue {
  const resolveDay = (value: string | undefined, edge: 'start' | 'end') => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
    const day = dayjs.tz(value, timeZone)
    if (!day.isValid() || day.format('YYYY-MM-DD') !== value) return undefined
    return (edge === 'start' ? day.startOf('day') : day.endOf('day')).toISOString()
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
