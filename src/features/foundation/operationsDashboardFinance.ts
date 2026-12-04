import dayjs from 'dayjs'

import type { FinanceDaily, SellerDailyProfit } from '@/features/portal/reports/api/reportApi'

import { formatSalesChannel } from './operationsDashboardFormatters'

export type CashFlowRow = {
  id: string
  date: string
  displayDate: string
  channel: string | null
  itemCount: number
  revenueAmount: number
  feeAmount: number
  costAmount: number | null
  grossProfitAmount: number | null
  partialCost: boolean
  partialProfit: boolean
  currency: string
}

export type ChannelDatum = {
  name: string
  value: number
  color: string
  percent: number
}

export type ChannelSplit = { currency: string; total: number; data: ChannelDatum[] }
export type DailyDetails = { code: string; rows: SellerDailyProfit[] }

const financeKey = (date: string, code: string | null, currency: string | null) =>
  [date, code || '', currency || 'USD'].join('|')

function sumKnown(values: Array<number | null | undefined>) {
  let total: number | null = null
  for (const value of values) {
    if (value != null) total = (total ?? 0) + value
  }
  return total
}

export function buildCashFlowRows(daily: FinanceDaily[], details: DailyDetails[]): CashFlowRow[] {
  const groups = new Map<string, FinanceDaily[]>()
  for (const row of daily) {
    if (row.itemCount === 0 && row.revenueAmount === 0) continue
    const key = financeKey(row.date, row.salesChannelCode, row.currency)
    const group = groups.get(key) ?? []
    group.push(row)
    groups.set(key, group)
  }

  const reportGroups = new Map<string, SellerDailyProfit[]>()
  for (const { code, rows } of details) {
    for (const row of rows) {
      if (!row.date || row.itemCount === 0) continue
      const key = financeKey(row.date, code, row.currency)
      const group = reportGroups.get(key) ?? []
      group.push(row)
      reportGroups.set(key, group)
    }
  }

  return Array.from(groups, ([id, rows]) => {
    const { date, currency, salesChannelCode } = rows[0]
    const itemCount = rows.reduce((total, row) => total + row.itemCount, 0)
    const reports = reportGroups.get(id) ?? []
    const reportItemCount = reports.reduce((total, row) => total + row.itemCount, 0)
    const useReports = reportItemCount === itemCount && reportItemCount > 0
    const dailyProfit = rows.map((row) => row.profitBeforeAdsAmount ?? row.grossProfitAmount)
    const reportProfit = reports.map(
      (row) =>
        row.provisionalProfitBeforeAdsAmount ?? row.profitBeforeAdsAmount ?? row.grossProfitAmount,
    )
    const partialCost = rows.some((row) => row.totalCostAmount == null)
    return {
      id,
      date,
      displayDate: dayjs(date).format('D MMM'),
      channel: salesChannelCode ? formatSalesChannel(salesChannelCode) : null,
      itemCount,
      revenueAmount: rows.reduce((total, row) => total + row.revenueAmount, 0),
      feeAmount: rows.reduce((total, row) => total + (row.marketplaceFeeAmount ?? 0), 0),
      costAmount: useReports
        ? sumKnown(
            reports.map(
              (row) =>
                row.totalCostAmount ??
                ((row.costedItemCount ?? 0) > 0 ? row.partialCostAmount : null),
            ),
          )
        : sumKnown(rows.map((row) => row.totalCostAmount)),
      grossProfitAmount: sumKnown(useReports ? reportProfit : dailyProfit),
      partialCost,
      partialProfit: partialCost || dailyProfit.some((profit) => profit == null),
      currency: currency || 'USD',
    }
  }).sort((left, right) => right.date.localeCompare(left.date) || left.id.localeCompare(right.id))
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

  const channelColors: Record<string, string> = {
    AMAZON: 'var(--ant-color-warning)',
    ETSY: 'var(--ant-color-primary)',
  }
  return Array.from(currencies, ([currency, values]) => {
    const channels = [...values].filter(([, amount]) => amount > 0)
    const total = channels.reduce((sum, [, amount]) => sum + amount, 0)
    return {
      currency,
      total: total / 100,
      data: channels.map(([channel, amount]) => ({
        name: formatSalesChannel(channel),
        value: amount / 100,
        percent: Math.round((amount / total) * 100),
        color: channelColors[channel] || 'var(--ant-color-text-tertiary)',
      })),
    }
  }).filter(({ total }) => total > 0)
}
