import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DollarOutlined,
  DownloadOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  InfoCircleOutlined,
  MinusCircleOutlined,
  RiseOutlined,
  SearchOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons'
import { Button, Input, Segmented, Space, Tooltip, Typography, type TableColumnsType } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { EmptyState, FeedbackAlert, MetricCard, SectionCard } from '@/shared/ui'

import type { SellerDailyProfit, SellerPerformance } from '../api/reportApi'
import styles from '../pages/ReportWorkspacePage.module.scss'
import { formatReportMoney } from './reportFormatters'
import { ReportProfitComparisonChart, type SalesComparisonRow } from './ReportProfitComparisonChart'
import { buildSalesReportCsv } from './salesReportCsv'

interface ReportSalesTabProps {
  data?: SellerDailyProfit[]
  isPending: boolean
  canCompareSellers: boolean
  dates?: string[]
  filterBar?: ReactNode
  isError?: boolean
  onRetry?: () => void
}

type MetricFilterKey = 'all' | 'core' | 'profit'

type DailySalesRow = {
  date: string
  currency: string | null
  itemCount: number
  orderIds?: string[]
  orderCount: number
  revenueAmount: number
  totalCostAmount: number | null
  marketplaceFeeAmount: number
  refundAmount: number
  discountAmount: number
  operatingCostAmount: number
  adSpendAmount: number
  netProfitAmount: number | null
  netMarginBps: number | null
  missingCostCount: number
}

type SalesSummary = {
  currency: string
  orderIds?: string[]
  orderCount: number
  revenueAmount: number
  totalCostAmount: number | null
  netProfitAmount: number | null
}

type SellerMatrixMetricKey =
  | 'orders'
  | 'revenue'
  | 'cancelled'
  | 'totalCost'
  | 'fee'
  | 'adSpend'
  | 'discount'
  | 'grossProfit'
  | 'profitAfterAds'
  | 'refund'
  | 'operatingCost'
  | 'netProfit'

type SellerMatrixMetric = {
  key: SellerMatrixMetricKey
  label: string
  tooltip?: string
  value: (row: SellerDailyProfit) => number | null
}

type SellerMatrixRow = {
  key: string
  sellerName: string
  sellerEmployeeCode: string | null
  metricKey: SellerMatrixMetricKey
  metricLabel: string
  metricTooltip?: string
  metricIndex: number
  totalValue: number | null
  missingDays: number
  incompleteDates: string[]
  missingInputs: Record<string, string[]>
  dateValues: Record<string, number | null>
}

type SellerMatrixGroup = {
  currency: string
  dates: string[]
  rows: SellerMatrixRow[]
}

const METRIC_STYLES: Record<
  SellerMatrixMetricKey,
  {
    isBold?: boolean
  }
> = {
  orders: {},
  revenue: { isBold: true },
  cancelled: {},
  totalCost: {},
  fee: {},
  adSpend: {},
  discount: {},
  grossProfit: { isBold: true },
  profitAfterAds: { isBold: true },
  refund: {},
  operatingCost: {},
  netProfit: { isBold: true },
}

function formatSellerMatrixValue(
  metricKey: SellerMatrixMetricKey,
  value: number | null,
  currency: string,
) {
  if (value === null) return '—'
  if (metricKey === 'orders') return value.toLocaleString()
  return formatReportMoney(value, currency)
}

function renderMatrixCellValue(
  metricKey: SellerMatrixMetricKey,
  value: number | null,
  currency: string,
) {
  if (value === null) {
    return <span style={{ color: 'var(--ant-color-text-quaternary)' }}>—</span>
  }
  const text = formatSellerMatrixValue(metricKey, value, currency)
  const isProfit =
    metricKey === 'grossProfit' || metricKey === 'profitAfterAds' || metricKey === 'netProfit'

  return (
    <span
      style={{
        color:
          isProfit && value > 0
            ? 'var(--ant-color-success)'
            : isProfit && value < 0
              ? 'var(--ant-color-error)'
              : undefined,
        fontWeight: METRIC_STYLES[metricKey].isBold ? 700 : undefined,
      }}
    >
      {text}
    </span>
  )
}

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

function formatHeaderDate(dateStr: string, locale?: string) {
  try {
    const parts = dateStr.split('-')
    if (parts.length === 3) {
      const year = Number.parseInt(parts[0], 10)
      const month = Number.parseInt(parts[1], 10) - 1
      const day = Number.parseInt(parts[2], 10)
      const d = new Date(Date.UTC(year, month, day))
      const dayOfWeek = (locale === 'vi' ? WEEKDAYS_VI : WEEKDAYS_EN)[d.getUTCDay()] || ''
      return {
        date: `${parts[2]}/${parts[1]}`,
        dayOfWeek,
      }
    }
  } catch {
    // fallback
  }
  return { date: dateStr.slice(5), dayOfWeek: '' }
}

function hasCompletePeriod(rows: SellerDailyProfit[], dates: string[]) {
  const sellerDates = new Map<string, Set<string>>()
  for (const row of rows) {
    const key = row.sellerEmployeeCode || row.sellerName || 'UNASSIGNED'
    const days = sellerDates.get(key) || new Set<string>()
    days.add(row.date)
    sellerDates.set(key, days)
  }
  return [...sellerDates.values()].every((days) => dates.every((date) => days.has(date)))
}

function provisionalProfit(row: SellerDailyProfit, stage: 1 | 2 | 3): number | null {
  if (row.provisionalProfitBeforeAdsAmount == null) {
    return stage === 1
      ? (row.profitBeforeAdsAmount ?? row.grossProfitAmount)
      : stage === 2
        ? (row.profitAfterAdsAmount ?? null)
        : (row.profitAfterOperatingCostsAmount ?? null)
  }
  const before = row.provisionalProfitBeforeAdsAmount
  if (before == null) return null
  if (stage === 1) return before
  const ads =
    row.adsCoverage === 'RECORDED' || row.adsCoverage === 'PARTIAL' ? (row.adSpendAmount ?? 0) : 0
  const after = row.profitAfterAdsAmount ?? before - ads
  if (stage === 2) return after
  return (
    row.profitAfterOperatingCostsAmount ??
    after - (row.operatingCostCoverage === 'RECORDED' ? row.operatingCostAmount : 0)
  )
}

function missingProfitInputs(row: SellerDailyProfit, stage: 1 | 2 | 3): string[] {
  const missing: string[] = []
  if ((row.missingSnapshotCount ?? 0) > 0) missing.push('snapshot')
  if (row.totalCostAmount == null || row.missingCostCount > 0) missing.push('cost')
  if (stage >= 2 && row.adsCoverage !== 'RECORDED') missing.push('ads')
  if (stage >= 3 && row.operatingCostCoverage !== 'RECORDED') missing.push('opcost')
  return missing
}

export function ReportSalesTab({
  data = [],
  isPending,
  canCompareSellers,
  dates: selectedDates = [],
  filterBar,
  isError = false,
  onRetry,
}: ReportSalesTabProps) {
  const { t, i18n } = useTranslation()
  const [metricFilter, setMetricFilter] = useState<MetricFilterKey>('all')
  const [sellerSearch, setSellerSearch] = useState('')
  const [showChart, setShowChart] = useState(true)

  const dailyRows = useMemo<DailySalesRow[]>(() => {
    const rows = new Map<string, DailySalesRow>()
    data.forEach((row) => {
      const key = `${row.date}-${row.currency}`
      const current = rows.get(key)
      const totalCostAmount =
        current?.totalCostAmount === null || row.totalCostAmount === null
          ? null
          : (current?.totalCostAmount || 0) + row.totalCostAmount
      const netProfitAmount =
        current?.netProfitAmount === null || row.netProfitAmount === null
          ? null
          : (current?.netProfitAmount || 0) + row.netProfitAmount
      const revenueAmount = (current?.revenueAmount || 0) + row.revenueAmount
      rows.set(key, {
        date: row.date,
        currency: row.currency,
        itemCount: (current?.itemCount || 0) + row.itemCount,
        orderIds: [...new Set([...(current?.orderIds || []), ...(row.orderIds || [])])],
        orderCount: row.orderIds
          ? new Set([...(current?.orderIds || []), ...row.orderIds]).size
          : (current?.orderCount || 0) + row.orderCount,
        revenueAmount,
        totalCostAmount,
        marketplaceFeeAmount: (current?.marketplaceFeeAmount || 0) + row.marketplaceFeeAmount,
        refundAmount: (current?.refundAmount || 0) + row.refundAmount,
        discountAmount: (current?.discountAmount || 0) + row.discountAmount,
        operatingCostAmount: (current?.operatingCostAmount || 0) + row.operatingCostAmount,
        adSpendAmount: (current?.adSpendAmount || 0) + (row.adSpendAmount || 0),
        netProfitAmount,
        netMarginBps:
          netProfitAmount !== null && revenueAmount > 0
            ? Math.round((netProfitAmount / revenueAmount) * 10000)
            : null,
        missingCostCount: (current?.missingCostCount || 0) + row.missingCostCount,
      })
    })
    return [...rows.values()].sort((left, right) => left.date.localeCompare(right.date))
  }, [data])

  const summaries = useMemo<SalesSummary[]>(() => {
    const rows = new Map<string, SalesSummary>()
    dailyRows.forEach((row) => {
      const currency = row.currency || 'USD'
      const current = rows.get(currency)
      rows.set(currency, {
        currency,
        orderIds: [...new Set([...(current?.orderIds || []), ...(row.orderIds || [])])],
        orderCount: row.orderIds
          ? new Set([...(current?.orderIds || []), ...row.orderIds]).size
          : (current?.orderCount || 0) + row.orderCount,
        revenueAmount: (current?.revenueAmount || 0) + row.revenueAmount,
        totalCostAmount:
          current?.totalCostAmount === null || row.totalCostAmount === null
            ? null
            : (current?.totalCostAmount || 0) + row.totalCostAmount,
        netProfitAmount:
          current?.netProfitAmount === null || row.netProfitAmount === null
            ? null
            : (current?.netProfitAmount || 0) + row.netProfitAmount,
      })
    })
    return [...rows.values()]
      .map((row) =>
        hasCompletePeriod(
          data.filter((item) => (item.currency || 'USD') === row.currency),
          selectedDates,
        )
          ? row
          : { ...row, netProfitAmount: null },
      )
      .sort((left, right) => left.currency.localeCompare(right.currency))
  }, [dailyRows, data, selectedDates])

  const displaySummaries = useMemo<SalesSummary[]>(() => {
    if (summaries.length) return summaries
    return [
      {
        currency: 'USD',
        orderCount: 0,
        revenueAmount: 0,
        totalCostAmount: null,
        netProfitAmount: null,
      },
    ]
  }, [summaries])

  const knownCosts = useMemo(() => {
    const totals = new Map<string, number>()
    for (const row of data) {
      const amount =
        row.totalCostAmount ?? ((row.costedItemCount ?? 0) > 0 ? row.partialCostAmount : null)
      if (amount != null) {
        const currency = row.currency || 'USD'
        totals.set(currency, (totals.get(currency) ?? 0) + amount)
      }
    }
    return totals
  }, [data])

  const deductionMetrics = useMemo(() => {
    const totals = new Map<
      string,
      {
        fee: number
        refund: number
        ads: number | null
        adsCount: number
        rows: number
        missingSnapshots: number
        hasKnownFinance: boolean
      }
    >()
    for (const row of data) {
      const currency = row.currency || 'USD'
      const value = totals.get(currency) || {
        fee: 0,
        refund: 0,
        ads: null,
        adsCount: 0,
        rows: 0,
        missingSnapshots: 0,
        hasKnownFinance: false,
      }
      value.rows++
      value.fee += row.marketplaceFeeAmount
      value.refund += row.refundAmount
      value.missingSnapshots += row.missingSnapshotCount || 0
      value.hasKnownFinance ||=
        row.itemCount === 0 || row.itemCount > (row.missingSnapshotCount || 0)
      if (
        (row.adsCoverage === 'RECORDED' || row.adsCoverage === 'PARTIAL') &&
        row.adSpendAmount != null
      ) {
        value.ads = (value.ads ?? 0) + row.adSpendAmount
        if (row.adsCoverage === 'RECORDED') value.adsCount++
      }
      totals.set(currency, value)
    }
    return totals
  }, [data])

  const knownProfits = useMemo(() => {
    const totals = new Map<string, number>()
    for (const row of data) {
      const amount =
        row.provisionalProfitBeforeAdsAmount ??
        ((row.knownProfitItemCount ?? 0) > 0 ? row.knownProfitBeforeAdsAmount : null)
      if (amount != null) {
        const currency = row.currency || 'USD'
        totals.set(currency, (totals.get(currency) ?? 0) + amount)
      }
    }
    return totals
  }, [data])

  const profitStages = useMemo(() => {
    const totals = new Map<
      string,
      {
        afterAds: number | null
        afterOp: number | null
        afterAdsCount: number
        afterOpCount: number
        rows: number
      }
    >()
    for (const row of data) {
      const currency = row.currency || 'USD'
      const current = totals.get(currency) || {
        afterAds: null,
        afterOp: null,
        afterAdsCount: 0,
        afterOpCount: 0,
        rows: 0,
      }
      current.rows++
      const afterAds = provisionalProfit(row, 2)
      const afterOp = provisionalProfit(row, 3)
      if (afterAds != null) {
        current.afterAds = (current.afterAds ?? 0) + afterAds
        if (row.provisionalProfitBeforeAdsAmount == null || !missingProfitInputs(row, 2).length)
          current.afterAdsCount++
      }
      if (afterOp != null) {
        current.afterOp = (current.afterOp ?? 0) + afterOp
        if (row.provisionalProfitBeforeAdsAmount == null || !missingProfitInputs(row, 3).length)
          current.afterOpCount++
      }
      totals.set(currency, current)
    }
    return totals
  }, [data])

  const sellerRowsByCurrency = useMemo(() => {
    const currencyRows = new Map<string, Map<string, SellerPerformance>>()
    data.forEach((row) => {
      const currency = row.currency || 'USD'
      const sellerKey = row.sellerEmployeeCode || row.sellerName || 'UNASSIGNED'
      const rows = currencyRows.get(currency) || new Map<string, SellerPerformance>()
      const current = rows.get(sellerKey)
      const revenueAmount = (current?.revenueAmount || 0) + row.revenueAmount
      const netProfitAmount =
        current?.netProfitAmount === null || row.netProfitAmount === null
          ? null
          : (current?.netProfitAmount || 0) + row.netProfitAmount
      const partialNetProfitAmount = current
        ? current.partialNetProfitAmount === undefined || row.partialNetProfitAmount === undefined
          ? undefined
          : current.partialNetProfitAmount === null || row.partialNetProfitAmount === null
            ? null
            : current.partialNetProfitAmount + row.partialNetProfitAmount
        : row.partialNetProfitAmount
      rows.set(sellerKey, {
        profitAfterAdsAmount:
          row.profitAfterAdsAmount != null
            ? (current?.profitAfterAdsAmount ?? 0) + row.profitAfterAdsAmount
            : (current?.profitAfterAdsAmount ?? null),
        knownProfitBeforeAdsAmount:
          (row.knownProfitItemCount ?? 0) > 0 && row.knownProfitBeforeAdsAmount != null
            ? (current?.knownProfitBeforeAdsAmount ?? 0) + row.knownProfitBeforeAdsAmount
            : (current?.knownProfitBeforeAdsAmount ?? null),
        adsCoverage:
          row.adsCoverage === 'RECORDED' && (!current || current.adsCoverage === 'RECORDED')
            ? 'RECORDED'
            : 'MISSING',
        operatingCostCoverage:
          row.operatingCostCoverage === 'RECORDED' &&
          (!current || current.operatingCostCoverage === 'RECORDED')
            ? 'RECORDED'
            : 'MISSING',
        sellerEmployeeCode: row.sellerEmployeeCode,
        sellerName: row.sellerName,
        currency,
        itemCount: (current?.itemCount || 0) + row.itemCount,
        revenueAmount,
        baseCostAmount: (current?.baseCostAmount || 0) + row.baseCostAmount,
        grossProfitAmount:
          current?.grossProfitAmount === null || row.grossProfitAmount === null
            ? null
            : (current?.grossProfitAmount || 0) + row.grossProfitAmount,
        operatingCostAmount: (current?.operatingCostAmount || 0) + row.operatingCostAmount,
        adSpendAmount: (current?.adSpendAmount || 0) + (row.adSpendAmount || 0),
        netProfitAmount,
        partialNetProfitAmount,
        netMarginBps:
          netProfitAmount !== null && revenueAmount > 0
            ? Math.round((netProfitAmount / revenueAmount) * 10000)
            : null,
        missingCostCount: (current?.missingCostCount || 0) + row.missingCostCount,
        costedItemCount:
          (current?.costedItemCount || 0) +
          (row.costedItemCount ?? Math.max(row.itemCount - row.missingCostCount, 0)),
      })
      currencyRows.set(currency, rows)
    })
    return [...currencyRows.entries()].map(([currency, rows]) => ({
      currency,
      rows: [...rows.values()].map((row): SalesComparisonRow => {
        const sellerData = data.filter(
          (item) =>
            (item.currency || 'USD') === currency &&
            (item.sellerEmployeeCode || item.sellerName || 'UNASSIGNED') ===
              (row.sellerEmployeeCode || row.sellerName || 'UNASSIGNED'),
        )
        const daySet = new Set(sellerData.map((item) => item.date))
        const absentDays = selectedDates.filter((date) => !daySet.has(date))
        const value = (stage: 1 | 2 | 3 | 'ads') => {
          let amount: number | null = null
          const missing = absentDays.map(
            (date) => `${date}: ${t('reports.profitability.input.data')}`,
          )
          for (const item of sellerData) {
            const part =
              stage === 'ads'
                ? item.adsCoverage === 'RECORDED' || item.adsCoverage === 'PARTIAL'
                  ? (item.adSpendAmount ?? null)
                  : null
                : provisionalProfit(item, stage)
            if (part != null) amount = (amount ?? 0) + part
            const inputs =
              stage === 'ads'
                ? item.adsCoverage === 'RECORDED'
                  ? []
                  : ['ads']
                : missingProfitInputs(item, stage)
            if (part == null && !inputs.length) inputs.push('data')
            if (inputs.length)
              missing.push(
                `${item.date}: ${inputs.map((input) => t(`reports.profitability.input.${input}`)).join(', ')}`,
              )
          }
          return { amount, missing }
        }
        return {
          ...row,
          salesValues: {
            knownBeforeAds: value(1),
            afterAds: value(2),
            netProfit: value(3),
            adSpend: value('ads'),
          },
        }
      }),
    }))
  }, [data, selectedDates, t])

  const hasMultipleSellers = useMemo(
    () => sellerRowsByCurrency.some(({ rows }) => rows.length > 1),
    [sellerRowsByCurrency],
  )

  const sellerMatrixMetrics = useMemo<SellerMatrixMetric[]>(
    () => [
      {
        key: 'orders',
        label: t('reports.columns.orders'),
        tooltip: t('reports.tooltips.orders', { defaultValue: 'Tổng số đơn hàng' }),
        value: (row) => row.orderCount,
      },
      {
        key: 'revenue',
        label: t('reports.columns.revenue'),
        tooltip: t('reports.tooltips.revenue', {
          defaultValue: 'Doanh thu = Tiền hàng + Phí ship khách trả',
        }),
        value: (row) => row.revenueAmount,
      },
      {
        key: 'cancelled',
        label: t('reports.columns.cancelledAdjustment'),
        tooltip: t('reports.tooltips.cancelledAdjustment'),
        value: (row) =>
          row.itemCount > 0 && (row.missingSnapshotCount ?? 0) >= row.itemCount
            ? null
            : (row.cancelledRevenueAdjustmentAmount ?? null),
      },
      {
        key: 'totalCost',
        label: t('reports.columns.totalCost'),
        tooltip: t('reports.tooltips.totalCost', {
          defaultValue: 'Giá vốn = Giá phôi + Phí in ấn & Ship vendor',
        }),
        value: (row) =>
          row.totalCostAmount ??
          ((row.costedItemCount ?? 0) > 0 ? (row.partialCostAmount ?? null) : null),
      },
      {
        key: 'fee',
        label: t('reports.columns.fee', { defaultValue: 'Fee' }),
        tooltip: t('reports.tooltips.fee', {
          defaultValue: 'Phí sàn = Phí hoa hồng Amazon + Phí đóng/thanh toán',
        }),
        value: (row) => row.marketplaceFeeAmount || 0,
      },
      {
        key: 'adSpend',
        label: t('reports.columns.spend'),
        tooltip: t('reports.tooltips.adSpend', {
          defaultValue: 'Chi phí quảng cáo (Amazon Ads / PPC)',
        }),
        value: (row) =>
          row.adsCoverage === 'RECORDED' || row.adsCoverage === 'PARTIAL'
            ? (row.adSpendAmount ?? null)
            : null,
      },
      {
        key: 'discount',
        label: t('reports.columns.discount'),
        tooltip: t('reports.tooltips.discount', { defaultValue: 'Chiết khấu / Giảm giá' }),
        value: (row) => row.discountAmount,
      },
      {
        key: 'grossProfit',
        label: t('reports.profitability.profit1'),
        tooltip: t('reports.profitability.profit1Help'),
        value: (row) => provisionalProfit(row, 1),
      },
      {
        key: 'refund',
        label: t('reports.columns.refund'),
        tooltip: t('reports.tooltips.refund', {
          defaultValue: 'Hoàn tiền cho khách hàng (đơn cũ)',
        }),
        value: (row) => row.refundAmount,
      },
      {
        key: 'profitAfterAds',
        label: t('reports.profitability.profit2'),
        tooltip: t('reports.profitability.profit2Help'),
        value: (row) => provisionalProfit(row, 2),
      },
      {
        key: 'operatingCost',
        label: t('reports.columns.operatingCost'),
        tooltip: t('reports.tooltips.operatingCost', {
          defaultValue: 'Chi phí vận hành / nhân sự phân bổ',
        }),
        value: (row) => (row.operatingCostCoverage === 'RECORDED' ? row.operatingCostAmount : null),
      },
      {
        key: 'netProfit',
        label: t('reports.profitability.profit3'),
        tooltip: t('reports.profitability.profit3Help'),
        value: (row) => provisionalProfit(row, 3),
      },
    ],
    [t],
  )

  const activeMetrics = useMemo(() => {
    const order: SellerMatrixMetricKey[] = [
      'orders',
      'revenue',
      'cancelled',
      'refund',
      'discount',
      'fee',
      'totalCost',
      'grossProfit',
      'adSpend',
      'profitAfterAds',
      'operatingCost',
      'netProfit',
    ]
    const orderedMetrics = [...sellerMatrixMetrics].sort(
      (left, right) => order.indexOf(left.key) - order.indexOf(right.key),
    )
    if (metricFilter === 'core') {
      return orderedMetrics.filter((m) =>
        ['orders', 'revenue', 'grossProfit', 'profitAfterAds', 'netProfit'].includes(m.key),
      )
    }
    if (metricFilter === 'profit') {
      return orderedMetrics.filter((m) =>
        ['revenue', 'grossProfit', 'profitAfterAds', 'netProfit'].includes(m.key),
      )
    }
    return orderedMetrics
  }, [sellerMatrixMetrics, metricFilter])

  const sellerMatrixByCurrency = useMemo<SellerMatrixGroup[]>(() => {
    const grouped = new Map<
      string,
      { dates: Set<string>; sellers: Map<string, Map<string, SellerDailyProfit>> }
    >()
    data.forEach((row) => {
      const currency = row.currency || 'USD'
      const group = grouped.get(currency) || { dates: new Set<string>(), sellers: new Map() }
      const sellerKey = row.sellerEmployeeCode || row.sellerName || 'UNASSIGNED'
      const sellerRows = group.sellers.get(sellerKey) || new Map<string, SellerDailyProfit>()
      group.dates.add(row.date)
      sellerRows.set(row.date, row)
      group.sellers.set(sellerKey, sellerRows)
      grouped.set(currency, group)
    })

    const normalizedSearch = sellerSearch.trim().toLowerCase()

    return [...grouped.entries()].map(([currency, group]) => {
      const dates = selectedDates.length ? selectedDates : [...group.dates].sort()
      const rows = [...group.sellers.entries()]
        .filter(([, sellerRows]) => {
          if (!normalizedSearch) return true
          const firstRow = [...sellerRows.values()][0]
          const name = firstRow?.sellerName?.toLowerCase() || ''
          const code = firstRow?.sellerEmployeeCode?.toLowerCase() || ''
          return name.includes(normalizedSearch) || code.includes(normalizedSearch)
        })
        .sort(([, left], [, right]) => {
          const leftName = [...left.values()][0]?.sellerName || ''
          const rightName = [...right.values()][0]?.sellerName || ''
          return leftName.localeCompare(rightName)
        })
        .flatMap(([sellerKey, sellerRows]) => {
          const sellerName =
            [...sellerRows.values()][0]?.sellerName ||
            [...sellerRows.values()][0]?.sellerEmployeeCode ||
            '—'
          return activeMetrics.map((metric, metricIndex) => {
            const dateValues = Object.fromEntries(
              dates.map((date) => {
                const row = sellerRows.get(date)
                const confirmedZeroAds = [...sellerRows.values()].some((item) =>
                  item.confirmedZeroAdsDates?.includes(date),
                )
                const operatingCost =
                  [...sellerRows.values()].find((item) => item.operatingCostByDate?.[date] != null)
                    ?.operatingCostByDate?.[date] ?? null
                const orderMetrics = [
                  'orders',
                  'revenue',
                  'cancelled',
                  'refund',
                  'discount',
                  'fee',
                  'totalCost',
                  'grossProfit',
                ]
                const emptyDayValue = orderMetrics.includes(metric.key)
                  ? 0
                  : metric.key === 'operatingCost'
                    ? operatingCost
                    : metric.key === 'adSpend' || metric.key === 'profitAfterAds'
                      ? confirmedZeroAds
                        ? 0
                        : null
                      : metric.key === 'netProfit' && confirmedZeroAds && operatingCost != null
                        ? -operatingCost
                        : null
                return [date, row ? (metric.value(row) ?? null) : emptyDayValue]
              }),
            )
            const knownValues = Object.values(dateValues).filter(
              (value): value is number => value !== null,
            )
            const stage =
              metric.key === 'grossProfit'
                ? 1
                : metric.key === 'profitAfterAds'
                  ? 2
                  : metric.key === 'netProfit'
                    ? 3
                    : null
            const missingInputs = Object.fromEntries(
              dates.map((date) => {
                const row = sellerRows.get(date)
                return [
                  date,
                  row && metric.key === 'cancelled' && (row.missingSnapshotCount ?? 0) > 0
                    ? ['snapshot']
                    : row && (stage || metric.key === 'totalCost')
                      ? missingProfitInputs(row, stage || 1)
                      : [],
                ]
              }),
            )
            const incompleteDates = dates.filter(
              (date) =>
                dateValues[date] === null ||
                (metric.key === 'adSpend' && sellerRows.get(date)?.adsCoverage === 'PARTIAL') ||
                missingInputs[date].length > 0,
            )
            const missingDays = incompleteDates.length
            const totalValue = knownValues.length
              ? knownValues.reduce((sum, value) => sum + value, 0)
              : null
            return {
              key: `${currency}-${sellerKey}-${metric.key}`,
              sellerName,
              sellerEmployeeCode: sellerKey === 'UNASSIGNED' ? null : sellerKey,
              metricKey: metric.key,
              metricLabel: metric.label,
              metricTooltip: metric.tooltip,
              metricIndex,
              totalValue,
              missingDays,
              incompleteDates,
              missingInputs,
              dateValues,
            }
          })
        })
      return { currency, dates, rows }
    })
  }, [data, selectedDates, activeMetrics, sellerSearch])

  const columnsByCurrency = useMemo(() => {
    const map = new Map<string, TableColumnsType<SellerMatrixRow>>()
    sellerMatrixByCurrency.forEach((group) => {
      const cols: TableColumnsType<SellerMatrixRow> = [
        {
          title: t('reports.columns.seller'),
          width: 150,
          fixed: 'left',
          align: 'center',
          onCell: (row) => ({
            rowSpan: row.metricIndex === 0 ? activeMetrics.length : 0,
            className: styles.dailySellerCell,
          }),
          render: (_, row) =>
            row.metricIndex === 0 ? (
              <div className={styles.sellerNameWrapper}>
                <Typography.Text strong ellipsis title={row.sellerName}>
                  {row.sellerName}
                </Typography.Text>
                {row.sellerEmployeeCode ? (
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {row.sellerEmployeeCode}
                  </Typography.Text>
                ) : null}
              </div>
            ) : null,
        },
        {
          title: t('reports.columns.type'),
          dataIndex: 'metricLabel',
          width: 140,
          fixed: 'left',
          className: styles.dailyTypeCell,
          render: (label: string, row: SellerMatrixRow) => {
            const config = METRIC_STYLES[row.metricKey]
            return (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Typography.Text strong={config?.isBold}>{label}</Typography.Text>
                {row.metricTooltip ? (
                  <Tooltip title={row.metricTooltip} placement="right">
                    <InfoCircleOutlined
                      style={{
                        fontSize: 12,
                        color: 'var(--ant-color-text-tertiary)',
                        cursor: 'help',
                      }}
                    />
                  </Tooltip>
                ) : null}
              </span>
            )
          },
        },
        {
          title: t('reports.columns.total'),
          width: 110,
          fixed: 'left',
          align: 'center',
          className: styles.dailyTotalCell,
          render: (_, row) =>
            row.missingDays > 0 && row.totalValue !== null ? (
              <Tooltip
                title={t('reports.profitability.partialDates', {
                  dates: row.incompleteDates.join(', '),
                })}
              >
                <span>
                  {renderMatrixCellValue(row.metricKey, row.totalValue, group.currency)}{' '}
                  <Typography.Text type="warning">*</Typography.Text>
                </span>
              </Tooltip>
            ) : (
              renderMatrixCellValue(row.metricKey, row.totalValue, group.currency)
            ),
        },
        ...(group.dates.map((date) => {
          const { date: displayDate, dayOfWeek } = formatHeaderDate(date, i18n.language)
          return {
            title: (
              <div className={styles.matrixDateHeader}>
                <span>{displayDate}</span>
                {dayOfWeek ? <span className={styles.matrixWeekday}>{dayOfWeek}</span> : null}
              </div>
            ),
            dataIndex: ['dateValues', date],
            width: 95,
            align: 'center' as const,
            render: (_: unknown, row: SellerMatrixRow) =>
              row.dateValues[date] != null &&
              row.incompleteDates.includes(date) &&
              (row.metricKey === 'adSpend' || row.missingInputs[date].length > 0) ? (
                <Tooltip
                  title={
                    row.missingInputs[date].length
                      ? t(
                          row.metricKey === 'cancelled'
                            ? 'reports.profitability.missingAdjustmentInputs'
                            : row.metricKey === 'totalCost'
                              ? 'reports.profitability.missingCostInputs'
                              : 'reports.profitability.missingInputs',
                          {
                            inputs: row.missingInputs[date]
                              .map((input) => t(`reports.profitability.input.${input}`))
                              .join(', '),
                          },
                        )
                      : t('reports.profitability.partialAdSpend')
                  }
                >
                  <span>
                    {renderMatrixCellValue(row.metricKey, row.dateValues[date], group.currency)}{' '}
                    <Typography.Text type="warning">*</Typography.Text>
                  </span>
                </Tooltip>
              ) : (
                renderMatrixCellValue(row.metricKey, row.dateValues[date], group.currency)
              ),
          }
        }) as TableColumnsType<SellerMatrixRow>),
      ]
      map.set(group.currency, cols)
    })
    return map
  }, [sellerMatrixByCurrency, activeMetrics.length, t, i18n.language])

  return (
    <div className={styles.stack}>
      {!isError &&
        (isPending || data.length > 0) &&
        displaySummaries.map((summary) => {
          const values = deductionMetrics.get(summary.currency)
          const stages = profitStages.get(summary.currency)
          const assumeZero =
            selectedDates.length > 0 && selectedDates.every((date) => date.startsWith('2026-11-'))
          const assumption = t('reports.salesCsv.assumeZero')
          const ads = values?.ads ?? null
          const profit1 = knownProfits.get(summary.currency) ?? (assumeZero ? 0 : null)
          const dailyOperatingCosts = new Map<string, number>()
          if (assumeZero) {
            const dates = new Set(selectedDates)
            for (const row of data) {
              if ((row.currency || 'USD') !== summary.currency) continue
              const seller = row.sellerEmployeeCode || row.sellerName || 'UNASSIGNED'
              for (const [date, amount] of Object.entries(row.operatingCostByDate ?? {})) {
                const key = `${seller}:${date}`
                if (dates.has(date) && !dailyOperatingCosts.has(key)) {
                  dailyOperatingCosts.set(key, amount)
                }
              }
              if (dates.has(row.date) && row.operatingCostCoverage === 'RECORDED') {
                dailyOperatingCosts.set(`${seller}:${row.date}`, row.operatingCostAmount ?? 0)
              }
            }
          }
          const operatingCost = [...dailyOperatingCosts.values()].reduce(
            (sum, cost) => sum + cost,
            0,
          )
          const profit2 = assumeZero ? (profit1 ?? 0) - (ads ?? 0) : (stages?.afterAds ?? null)
          const profit3 = assumeZero ? (profit2 ?? 0) - operatingCost : (stages?.afterOp ?? null)
          return (
            <section
              key={summary.currency}
              className={styles.currencySection}
              aria-label={summary.currency}
            >
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  disabled={isPending || !data.length}
                  onClick={() => {
                    const missingPeriod = !hasCompletePeriod(
                      data.filter((row) => (row.currency || 'USD') === summary.currency),
                      selectedDates,
                    )
                    const coverage = (amount: number | null, partial = false) =>
                      t(
                        `reports.salesCsv.${amount == null ? 'unavailable' : partial || missingPeriod ? 'partial' : 'complete'}`,
                      )
                    const cost = summary.totalCostAmount ?? knownCosts.get(summary.currency) ?? null
                    const fee = values?.hasKnownFinance ? values.fee : null
                    const refund = values?.hasKnownFinance ? values.refund : null
                    const adsPartial = (values?.adsCount ?? 0) < (values?.rows ?? 0)
                    const stageDetail = (count: number, total: number) =>
                      t('reports.profitability.stageCoverage', { count, total })
                    const metrics = [
                      {
                        label: t('reports.columns.orders'),
                        amount: summary.orderCount,
                        isCount: true,
                        coverage: coverage(summary.orderCount),
                        detail: '',
                      },
                      {
                        label: t('reports.columns.revenue'),
                        amount: summary.revenueAmount,
                        coverage: coverage(summary.revenueAmount),
                        detail: '',
                      },
                      {
                        label: t('reports.columns.totalCost'),
                        amount: cost,
                        coverage: coverage(cost, summary.totalCostAmount == null),
                        detail: t(
                          summary.totalCostAmount == null
                            ? 'reports.profitability.knownCost'
                            : 'reports.profitability.costEvidence',
                        ),
                      },
                      {
                        label: t('reports.columns.fee'),
                        amount: fee,
                        coverage: coverage(fee, Boolean(values?.missingSnapshots)),
                        detail: t('finance.orderCost.feeEvidence'),
                      },
                      {
                        label: t('reports.columns.refund'),
                        amount: refund,
                        coverage: coverage(refund, Boolean(values?.missingSnapshots)),
                        detail: '',
                      },
                      {
                        label: t('reports.columns.spend'),
                        amount: ads,
                        coverage: coverage(ads, adsPartial),
                        detail: stageDetail(values?.adsCount ?? 0, values?.rows ?? 0),
                      },
                      {
                        label: t('reports.profitability.profit1'),
                        amount: profit1,
                        coverage: coverage(profit1, true),
                        detail: t('reports.profitability.knownBeforeAdsHelp'),
                      },
                      {
                        label: t('reports.profitability.profit2'),
                        amount: profit2,
                        coverage: coverage(
                          profit2,
                          assumeZero || (stages?.afterAdsCount ?? 0) < (stages?.rows ?? 0),
                        ),
                        detail: stageDetail(stages?.afterAdsCount ?? 0, stages?.rows ?? 0),
                      },
                      {
                        label: t('reports.profitability.profit3'),
                        amount: profit3,
                        coverage: coverage(
                          profit3,
                          assumeZero || (stages?.afterOpCount ?? 0) < (stages?.rows ?? 0),
                        ),
                        detail: stageDetail(stages?.afterOpCount ?? 0, stages?.rows ?? 0),
                      },
                    ]
                    if (assumeZero) {
                      metrics.splice(-1, 0, {
                        label: t('reports.columns.operatingCost'),
                        amount: operatingCost,
                        coverage: t('reports.salesCsv.partial'),
                        detail: assumption,
                      })
                      for (const metric of metrics) {
                        if (
                          metric.amount == null ||
                          metric.coverage !== t('reports.salesCsv.complete')
                        ) {
                          metric.amount ??= 0
                          metric.coverage = t('reports.salesCsv.partial')
                          metric.detail = assumption
                        }
                      }
                    }
                    if (missingPeriod && !assumeZero) {
                      for (const metric of metrics) {
                        metric.detail = [metric.detail, t('reports.salesCsv.missingPeriod')]
                          .filter(Boolean)
                          .join(' ')
                      }
                    }
                    const csv = buildSalesReportCsv(
                      summary.currency,
                      metrics,
                      ['currency', 'metric', 'total', 'coverage', 'detail'].map((key) =>
                        t(`reports.salesCsv.${key}`),
                      ),
                    )
                    const url = URL.createObjectURL(
                      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
                    )
                    const link = document.createElement('a')
                    link.href = url
                    link.download = `sales-summary-${summary.currency}-${selectedDates[0] || 'all'}-${selectedDates.at(-1) || 'all'}.csv`
                    link.click()
                    URL.revokeObjectURL(url)
                  }}
                >
                  {t('reports.exportCsv')}
                </Button>
              </div>
              {displaySummaries.length > 1 ? (
                <Typography.Text strong className={styles.currencyLabel}>
                  {summary.currency}
                </Typography.Text>
              ) : null}
              <div className={styles.salesMetrics}>
                <MetricCard
                  icon={<ShoppingCartOutlined />}
                  variant="primary"
                  label={t('reports.columns.orders')}
                  value={summary.orderCount}
                  loading={isPending}
                />
                <MetricCard
                  icon={<DollarOutlined />}
                  variant="info"
                  label={t('reports.columns.revenue')}
                  value={formatReportMoney(summary.revenueAmount, summary.currency)}
                  loading={isPending}
                />
                <MetricCard
                  icon={<DollarOutlined />}
                  variant="warning"
                  label={t('reports.columns.totalCost')}
                  value={
                    summary.totalCostAmount == null && !knownCosts.has(summary.currency)
                      ? '—'
                      : formatReportMoney(
                          summary.totalCostAmount ?? knownCosts.get(summary.currency)!,
                          summary.currency,
                        )
                  }
                  loading={isPending}
                />
                {(['fee', 'refund', 'ads'] as const).map((key) => {
                  const values = deductionMetrics.get(summary.currency)
                  const amount =
                    key !== 'ads' && !values?.hasKnownFinance ? null : (values?.[key] ?? null)
                  const label =
                    key === 'fee'
                      ? t('reports.columns.fee')
                      : key === 'refund'
                        ? t('reports.columns.refund')
                        : t('reports.columns.spend')
                  return (
                    <MetricCard
                      key={key}
                      icon={<MinusCircleOutlined />}
                      variant="warning"
                      label={label}
                      value={amount == null ? '—' : formatReportMoney(amount, summary.currency)}
                      loading={isPending}
                    />
                  )
                })}
                <MetricCard
                  icon={<RiseOutlined />}
                  variant="info"
                  label={
                    <span>
                      {t('reports.profitability.profit1')}{' '}
                      <Tooltip
                        title={
                          assumeZero
                            ? t('reports.profitability.profit1Help') + ' ' + assumption
                            : t('reports.profitability.profit1Help')
                        }
                      >
                        <Button
                          type="text"
                          size="small"
                          aria-label={t('reports.profitability.profit1Help')}
                          icon={<InfoCircleOutlined />}
                        />
                      </Tooltip>
                    </span>
                  }
                  value={formatReportMoney(profit1, summary.currency)}
                  loading={isPending}
                />
                <MetricCard
                  icon={<RiseOutlined />}
                  variant="info"
                  label={
                    <span>
                      {t('reports.profitability.profit2')}{' '}
                      <Tooltip
                        title={
                          assumeZero
                            ? t('reports.profitability.profit2Help') + ' ' + assumption
                            : t('reports.profitability.profit2Help')
                        }
                      >
                        <Button
                          type="text"
                          size="small"
                          aria-label={t('reports.profitability.profit2Help')}
                          icon={<InfoCircleOutlined />}
                        />
                      </Tooltip>
                    </span>
                  }
                  value={formatReportMoney(profit2, summary.currency)}
                  loading={isPending}
                />
                <MetricCard
                  icon={<RiseOutlined />}
                  variant={profit3 == null ? 'neutral' : profit3 < 0 ? 'danger' : 'success'}
                  label={
                    <span>
                      {t('reports.profitability.profit3')}{' '}
                      <Tooltip
                        title={
                          assumeZero
                            ? t('reports.profitability.profit3Help') + ' ' + assumption
                            : t('reports.profitability.profit3Help')
                        }
                      >
                        <Button
                          type="text"
                          size="small"
                          aria-label={t('reports.profitability.profit3Help')}
                          icon={<InfoCircleOutlined />}
                        />
                      </Tooltip>
                    </span>
                  }
                  value={formatReportMoney(profit3, summary.currency)}
                  loading={isPending}
                />
              </div>
            </section>
          )
        })}

      {filterBar}

      {isError ? (
        <FeedbackAlert
          type="error"
          title={t('reports.loadError')}
          action={
            <Button type="link" onClick={onRetry}>
              {t('reports.retry')}
            </Button>
          }
        />
      ) : !isPending && data.length === 0 ? (
        <EmptyState title={t('reports.empty')} />
      ) : null}

      {!isError && canCompareSellers && hasMultipleSellers ? (
        <div className={styles.chartToggleRow}>
          <Button
            size="small"
            icon={showChart ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            onClick={() => setShowChart((prev) => !prev)}
          >
            {showChart
              ? t('reports.profitability.hideChart')
              : t('reports.profitability.showChart')}
          </Button>
        </div>
      ) : null}
      {!isError && canCompareSellers && showChart
        ? sellerRowsByCurrency
            .filter(({ rows }) => rows.length > 1)
            .map(({ currency, rows }) => (
              <ReportProfitComparisonChart
                key={currency}
                rows={rows}
                currency={currency}
                variant="sales"
              />
            ))
        : null}
      {!isError &&
        sellerMatrixByCurrency.map((group) => (
          <SectionCard
            key={group.currency}
            title={`${t('reports.profitability.dailyTable')} · ${group.currency}`}
            extra={
              <Space wrap size="middle">
                <Input
                  placeholder={t('reports.profitability.searchSeller')}
                  prefix={<SearchOutlined style={{ color: 'var(--ant-color-text-quaternary)' }} />}
                  allowClear
                  size="small"
                  value={sellerSearch}
                  onChange={(e) => setSellerSearch(e.target.value)}
                  style={{ width: 170 }}
                />
                <Segmented
                  size="small"
                  value={metricFilter}
                  onChange={(val) => setMetricFilter(val as MetricFilterKey)}
                  options={[
                    { label: t('reports.profitability.allMetrics'), value: 'all' },
                    { label: t('reports.profitability.coreMetrics'), value: 'core' },
                    { label: t('reports.profitability.profitOnly'), value: 'profit' },
                  ]}
                />
              </Space>
            }
          >
            <CoreDataTable
              bordered
              className={styles.dailyTable}
              tableLayout="fixed"
              rowKey="key"
              dataSource={group.rows}
              loading={isPending}
              pagination={false}
              rowClassName={(row) => {
                if (row.metricKey === 'grossProfit') return styles.dailyRowGrossProfit
                if (row.metricKey === 'netProfit') return styles.dailyRowNetProfit
                if (row.metricIndex === 0) return styles.dailySellerGroupStart
                return ''
              }}
              columns={columnsByCurrency.get(group.currency) || []}
              scroll={{ x: 400 + group.dates.length * 95, y: 600 }}
            />
          </SectionCard>
        ))}
    </div>
  )
}
