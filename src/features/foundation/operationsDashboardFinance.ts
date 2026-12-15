import dayjs from 'dayjs'

import type { AdsDaily, FinanceDaily } from '@/features/portal/reports/api/reportApi'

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

export function buildDashboardChannels(
  finance: FinanceDaily[],
  ads: AdsDaily[],
): ChannelChartsData {
  return {
    revenue: buildChannelSplits(
      finance.map((row) => ({ ...row, amount: revenueAfterMarketplaceFees(row) })),
    ),
    spend: buildChannelSplits(ads.map((row) => ({ ...row, amount: row.spendAmount }))),
  }
}

export type TimelinePoint = {
  date: string
  displayDate: string
  revenue: number
  incomeGrowth: number | null
}

function groupTrendDays(rows: FinanceDaily[], currency: string) {
  const days = new Map<string, { revenue: number; grossProfit: number | null }>()
  for (const row of rows) {
    if ((row.currency || 'USD') !== currency || (row.itemCount === 0 && row.revenueAmount === 0))
      continue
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

export function buildDashboardTimeline(current: FinanceDaily[], currency: string): TimelinePoint[] {
  const days = groupTrendDays(current, currency)
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => ({
      date,
      displayDate: dayjs(date).format('D MMM'),
      revenue: day.revenue / 100,
      incomeGrowth: day.grossProfit == null ? null : day.grossProfit / 100,
    }))
}
