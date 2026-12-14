import dayjs from 'dayjs'

export const numberOf = (value: number | undefined | null) => Number(value ?? 0)

export function dashboardNumberFormatter(language: string, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(language, {
    ...options,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

export function dashboardCurrencyFormatter(currency: string, language: string) {
  return dashboardNumberFormatter(language, { style: 'currency', currency })
}

export const money = (amount: number | undefined | null, currency: string, language: string) =>
  amount == null ? '-' : formatCurrency(amount / 100, currency, language)

export function formatChartNumber(value: number, language: string) {
  return dashboardNumberFormatter(language).format(value)
}

export function formatCompactNumber(value: number, language: string): string {
  const absolute = Math.abs(value)
  if (absolute >= 1_000_000) {
    return `${formatChartNumber(value / 1_000_000, language)}M`
  }
  if (absolute >= 1_000) {
    return `${formatChartNumber(value / 1_000, language)}k`
  }
  return formatChartNumber(value, language)
}

export function formatCurrency(amount: number, currency: string, language: string): string {
  return dashboardCurrencyFormatter(currency, language).format(amount)
}

export function formatDashboardDate(value: Date, language: string) {
  if (language === 'vi') {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(value)
  }

  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(value)
}

export function formatSalesChannel(code?: string | null): string {
  if (!code) return '—'
  const upper = code.toUpperCase()
  if (upper === 'AMAZON') return 'Amazon'
  if (upper === 'ETSY') return 'Etsy'
  if (upper === 'TIKTOK') return 'TikTok'
  if (upper === 'SHOPIFY') return 'Shopify'
  return code.charAt(0).toUpperCase() + code.slice(1).toLowerCase()
}

export function getDashboardComparisonRange(dateFrom?: string, dateTo?: string, today = dayjs()) {
  if (!dateFrom || !dateTo) return null
  const start = dayjs(dateFrom).startOf('day')
  const end = dayjs(dateTo).startOf('day')
  if (!start.isValid() || !end.isValid() || end.isBefore(start)) return null

  const days = end.diff(start, 'day') + 1
  const completeMonths =
    start.date() === 1 && end.date() === end.daysInMonth() && end.isBefore(today, 'day')
  const previousStart = completeMonths
    ? start.subtract(end.startOf('month').diff(start, 'month') + 1, 'month')
    : start.subtract(days, 'day')

  return {
    dateFrom: previousStart.startOf('day').toISOString(),
    dateTo: start.subtract(1, 'day').endOf('day').toISOString(),
  }
}
