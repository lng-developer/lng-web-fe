import dayjs from 'dayjs'

import type { FinanceDaily } from '@/features/portal/reports/api/reportApi'
import type { DateRangeValue } from '@/shared/ui'

import { formatSalesChannel } from './operationsDashboardFormatters'

export type ChannelDatum = {
  code?: string
  name: string
  value: number
  color: string
  percent: number
}

export type ChannelSplit = {
  currency: string
  total: number
  data: Array<{ code: string; name: string; value: number }>
}

type ChannelAmount = { salesChannelCode: string | null; currency: string | null; amount: number }

export function buildChannelSplits(rows: ChannelAmount[]): ChannelSplit[] {
  const currencies = new Map<string, Map<string, number>>()
  for (const row of rows) {
    const currency = row.currency || 'USD'
    const channel = row.salesChannelCode?.toUpperCase() || ''
    const channels = currencies.get(currency) ?? new Map<string, number>()
    channels.set(channel, (channels.get(channel) ?? 0) + row.amount)
    currencies.set(currency, channels)
  }

  return Array.from(currencies, ([currency, values]) => {
    const channels = [...values]
    const total = channels.reduce((sum, [, amount]) => sum + amount, 0)
    return {
      currency,
      total: total / 100,
      data: channels.map(([channel, amount]) => ({
        code: channel,
        name: formatSalesChannel(channel),
        value: amount / 100,
      })),
    }
  })
}

export type ChannelMetric = 'revenue' | 'spend'
export type ChannelChartsData = Record<ChannelMetric, ChannelSplit[]>

export function revenueAfterMarketplaceFees(row: FinanceDaily): number {
  return row.revenueAmount - (row.marketplaceFeeAmount ?? 0)
}

export function buildDashboardChannels(finance: FinanceDaily[]): ChannelChartsData {
  return {
    revenue: buildChannelSplits(
      finance.map((row) => ({ ...row, amount: revenueAfterMarketplaceFees(row) })),
    ),
    spend: buildChannelSplits(
      finance
        .filter((row) => row.adSpendAmount || row.adsCoverage === 'RECORDED')
        .map((row) => ({ ...row, amount: row.adSpendAmount ?? 0 })),
    ),
  }
}

export type TimelinePoint = {
  date: string
  displayDate: string
  revenue: number | null
  incomeGrowth: number | null
}

function groupTrendDays(rows: FinanceDaily[], currency: string) {
  const days = new Map<string, { revenue: number; grossProfit: number | null }>()
  for (const row of rows) {
    if ((row.currency || 'USD') !== currency) continue
    const day = days.get(row.date) ?? { revenue: 0, grossProfit: 0 }
    day.revenue += revenueAfterMarketplaceFees(row)
    day.grossProfit =
      day.grossProfit == null || row.grossProfitAmount == null
        ? null
        : day.grossProfit + row.grossProfitAmount
    days.set(row.date, day)
  }
  return days
}

export function buildDashboardTimeline(
  current: FinanceDaily[],
  currency: string,
  { dateFrom, dateTo }: DateRangeValue = {},
): TimelinePoint[] {
  const days = groupTrendDays(current, currency)
  if (!days.size) return []

  const dates = [...days.keys()].sort()
  const start = dayjs(dateFrom ?? dates[0])
  const end = dayjs(dateTo ?? dates.at(-1))
  return Array.from({ length: end.diff(start, 'day') + 1 }, (_, index) => {
    const calendarDay = start.add(index, 'day')
    const date = calendarDay.format('YYYY-MM-DD')
    const day = days.get(date)
    return {
      date,
      displayDate: calendarDay.format('D MMM'),
      revenue: day ? day.revenue / 100 : null,
      incomeGrowth: day?.grossProfit == null ? null : day.grossProfit / 100,
    }
  })
}

export type DailySummaryRow = {
  key: string
  date: string
  currency: string
  orderCount: number
  revenueAmount: number
  profitAfterAdsAmount: number | null
  marketplaceFeeAmount: number
  baseCostAmount: number
  shippingCostAmount: number | null
  totalCostAmount: number | null
  adSpendAmount: number | null
  adsIncomplete: boolean
  missingCostCount: number
  missingSnapshotCount: number
  knownCostAmount: number | null
  estimatedProfitAmount: number | null
}

function addKnownAmount(total: number | null, amount: number | null | undefined) {
  return total == null || amount == null ? null : total + amount
}

export function buildDashboardDailySummary(rows: FinanceDaily[]): DailySummaryRow[] {
  const grouped = new Map<string, DailySummaryRow>()

  for (const row of rows) {
    const orderCount = row.orderCount ?? 0
    const hasSales = row.itemCount > 0 || orderCount > 0 || row.revenueAmount !== 0
    if (!hasSales && !row.adSpendAmount) continue

    const currency = row.currency || 'USD'
    const key = `${row.date}|${currency}`
    const existing: DailySummaryRow = grouped.get(key) ?? {
      key,
      date: row.date,
      currency,
      orderCount: 0,
      revenueAmount: 0,
      profitAfterAdsAmount: 0,
      marketplaceFeeAmount: 0,
      baseCostAmount: 0,
      totalCostAmount: 0,
      shippingCostAmount: 0,
      adSpendAmount: null,
      adsIncomplete: false,
      missingCostCount: 0,
      missingSnapshotCount: 0,
      knownCostAmount: null,
      estimatedProfitAmount: null,
    }

    // Ads can belong to a shop with no orders on this date.
    grouped.set(key, existing)
    if (row.adSpendAmount != null && (row.adSpendAmount !== 0 || row.adsCoverage === 'RECORDED')) {
      existing.adSpendAmount = (existing.adSpendAmount ?? 0) + row.adSpendAmount
    }
    existing.adsIncomplete ||= row.adsCoverage !== 'RECORDED' || row.adSpendAmount == null
    // The API has already deducted Ads for sales. An ad-only row contributes just the expense.
    const profit = hasSales ? row.profitAfterAdsAmount : -(row.adSpendAmount ?? 0)
    existing.profitAfterAdsAmount = existing.adsIncomplete
      ? null
      : addKnownAmount(existing.profitAfterAdsAmount, profit)
    if (!hasSales) continue

    existing.orderCount += orderCount
    existing.revenueAmount +=
      row.recognizedNetRevenueAmount ?? row.netRevenueAmount ?? row.revenueAmount
    // The subtotal already includes shipping and extras. All-missing groups also return zero.
    const cost = row.totalCostAmount ?? row.knownCostAmount
    if (
      cost != null &&
      (cost !== 0 || row.totalCostAmount != null || row.itemCount > row.missingCostCount)
    ) {
      existing.knownCostAmount = (existing.knownCostAmount ?? 0) + cost
    }
    existing.marketplaceFeeAmount += row.marketplaceFeeAmount ?? 0
    existing.baseCostAmount += row.baseCostAmount ?? 0
    existing.shippingCostAmount = addKnownAmount(
      existing.shippingCostAmount,
      row.shippingCostAmount,
    )
    existing.totalCostAmount = addKnownAmount(existing.totalCostAmount, row.totalCostAmount)
    existing.missingCostCount += row.missingCostCount ?? 0
    existing.missingSnapshotCount += row.missingSnapshotCount ?? 0
    if (
      existing.missingCostCount ||
      existing.missingSnapshotCount ||
      existing.totalCostAmount == null
    ) {
      existing.totalCostAmount = null
      existing.profitAfterAdsAmount = null
    }
  }

  for (const day of grouped.values()) {
    if (day.profitAfterAdsAmount != null) continue
    if (!day.adsIncomplete && day.totalCostAmount != null) continue
    // A missing snapshot contributes neither revenue nor cost. Avoid showing a fictitious zero.
    if (
      day.missingSnapshotCount &&
      !day.revenueAmount &&
      day.knownCostAmount == null &&
      !day.adSpendAmount
    ) {
      continue
    }
    day.estimatedProfitAmount =
      day.revenueAmount -
      day.marketplaceFeeAmount -
      (day.knownCostAmount ?? 0) -
      (day.adSpendAmount ?? 0)
  }

  return [...grouped.values()].sort(
    (left, right) =>
      right.date.localeCompare(left.date) || left.currency.localeCompare(right.currency),
  )
}
