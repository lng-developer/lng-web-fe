import dayjs, { type Dayjs } from 'dayjs'

import { workspaceRouteLinks } from '@/app/router/workspaceRoutes'
import {
  DEFAULT_REPORT_TIMEZONE,
  resolveCalendarDateRange,
  type ReportTimeZone,
} from '@/shared/theme/useReportTimeZone'

export type DashboardChannelFilter = 'ALL' | 'AMAZON' | 'ETSY'

export const numberOf = (value: number | undefined | null) => Number(value ?? 0)

export const money = (amount: number | undefined | null, currency = 'USD') =>
  amount == null
    ? '-'
    : new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount / 100)

export function formatChartNumber(value: number) {
  return new Intl.NumberFormat().format(value)
}

export function formatCompactNumber(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`
  }
  return new Intl.NumberFormat().format(value)
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function getCurrentMonthMtdRange(
  timeZone: ReportTimeZone = DEFAULT_REPORT_TIMEZONE,
  now = dayjs(),
): [Dayjs, Dayjs] {
  const today = dayjs.utc(now.tz(timeZone).format('YYYY-MM-DD'))
  return [today.startOf('month').startOf('day'), today.endOf('day')]
}

export function formatDashboardDate(value: Date, language: string, timeZone?: string) {
  if (language === 'vi') {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone,
    }).format(value)
  }

  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone,
  }).format(value)
}

export function formatDashboardDateKey(dateKey: string, language: string) {
  const parts = dateKey.split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return dateKey
  const [year, month, day] = parts
  return formatDashboardDate(new Date(Date.UTC(year, month - 1, day)), language, 'UTC')
}

export function formatSalesChannel(code?: string | null): string {
  if (!code) return '—'
  const upper = code.toUpperCase()
  if (upper === 'AMAZON') return 'Amazon'
  if (upper === 'ETSY') return 'Etsy'
  if (upper === 'TIKTOK_SHOP') return 'TikTok Shop'
  if (upper === 'TIKTOK') return 'TikTok'
  if (upper === 'SHOPIFY') return 'Shopify'
  if (upper === 'WALMART') return 'Walmart'
  return code.charAt(0).toUpperCase() + code.slice(1).toLowerCase()
}

function calendarBounds(start: Dayjs, end: Dayjs, timeZone?: string) {
  if (!timeZone)
    return {
      dateFrom: start.startOf('day').toISOString(),
      dateTo: end.endOf('day').toISOString(),
    }
  return resolveCalendarDateRange(
    {
      dateFrom: start.format('YYYY-MM-DD'),
      dateTo: end.format('YYYY-MM-DD'),
    },
    timeZone,
  )
}

export function getPreviousMonthMtdRange(today: Dayjs, timeZone?: string) {
  const calendar = timeZone ? dayjs.utc(today.tz(timeZone).format('YYYY-MM-DD')) : today
  const prevMonthStart = calendar.subtract(1, 'month').startOf('month')
  const clampedDay = Math.min(calendar.date(), prevMonthStart.daysInMonth())
  const prevMonthEnd = prevMonthStart.date(clampedDay)

  return {
    month: prevMonthStart.format('YYYY-MM'),
    endDayKey: prevMonthEnd.format('YYYY-MM-DD'),
    ...calendarBounds(prevMonthStart, prevMonthEnd, timeZone),
  }
}

export function buildDashboardOrdersLink(
  salesChannelCode: DashboardChannelFilter,
  dateFrom?: string,
  dateTo?: string,
): string {
  const params = new URLSearchParams()
  if (salesChannelCode !== 'ALL') {
    params.set('salesChannelCode', salesChannelCode.toLowerCase())
  }
  if (dateFrom) params.set('dateFrom', dateFrom)
  if (dateTo) params.set('dateTo', dateTo)
  const query = params.toString()
  return query ? `${workspaceRouteLinks.orders}?${query}` : workspaceRouteLinks.orders
}

export function buildDashboardListingsLink(salesChannelCode: DashboardChannelFilter): string {
  if (salesChannelCode === 'ALL') return '/portal/catalog'
  return `/portal/listing/${salesChannelCode.toLowerCase()}`
}

export function getDashboardComparisonRange(
  dateFrom?: string,
  dateTo?: string,
  today = dayjs(),
  timeZone?: string,
) {
  if (!dateFrom || !dateTo) return null
  const inZone = (value: string | Dayjs) =>
    timeZone ? dayjs.utc(dayjs(value).tz(timeZone).format('YYYY-MM-DD')) : dayjs(value)
  const start = inZone(dateFrom).startOf('day')
  const end = inZone(dateTo).startOf('day')
  const zonedToday = inZone(today)
  if (!start.isValid() || !end.isValid() || end.isBefore(start)) return null

  const days = end.diff(start, 'day') + 1
  const completeMonths =
    start.date() === 1 && end.date() === end.daysInMonth() && end.isBefore(zonedToday, 'day')
  const previousStart = completeMonths
    ? start.subtract(end.startOf('month').diff(start, 'month') + 1, 'month')
    : start.subtract(days, 'day')

  return calendarBounds(previousStart, start.subtract(1, 'day'), timeZone)
}
