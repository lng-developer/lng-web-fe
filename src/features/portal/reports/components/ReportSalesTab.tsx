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
import { CommonTablePagination } from '@/app/common/TablePagination'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { EmptyState, FeedbackAlert, MetricCard, SectionCard } from '@/shared/ui'

import type { SellerDailyProfit } from '../api/reportApi'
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
const SELLERS_PER_PAGE = DEFAULT_PAGE_SIZE

function emptySalesSummary(currency: string) {
  return {
    currency,
    orderIds: new Set<string>(),
    orderCount: 0,
    revenueAmount: 0,
    totalCostAmount: 0 as number | null,
    knownCost: null as number | null,
    fee: 0,
    refundAndCancel: null as number | null,
    refundAndCancelPartial: false,
    ads: null as number | null,
    adsCount: 0,
    missingSnapshots: 0,
    hasKnownFinance: false,
    rows: 0,
  }
}

type SellerMatrixMetricKey =
  | 'orders'
  | 'revenue'
  | 'refundAndCancel'
  | 'totalCost'
  | 'fee'
  | 'adSpend'
  | 'discount'
  | 'grossProfit'
  | 'operatingCost'
  | 'profitAfterExpenses'

type SellerMatrixMetric = {
  key: SellerMatrixMetricKey
  label: string
  tooltip?: string
  value?: (row: SellerDailyProfit) => number | null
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
  allRows: SellerMatrixRow[]
  comparisonRows: SalesComparisonRow[]
  operatingCost: number
  page: number
  sellerCount: number
}

const METRIC_STYLES: Record<
  SellerMatrixMetricKey,
  {
    isBold?: boolean
  }
> = {
  orders: {},
  revenue: { isBold: true },
  refundAndCancel: {},
  totalCost: {},
  fee: {},
  adSpend: {},
  discount: {},
  grossProfit: { isBold: true },
  operatingCost: {},
  profitAfterExpenses: { isBold: true },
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
  const isProfit = metricKey === 'grossProfit' || metricKey === 'profitAfterExpenses'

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

function knownAdSpend(row: SellerDailyProfit) {
  return row.adsCoverage === 'RECORDED' || row.adsCoverage === 'PARTIAL'
    ? (row.adSpendAmount ?? null)
    : null
}

function missingCostInputs(row: SellerDailyProfit): string[] {
  const missing: string[] = []
  if ((row.missingSnapshotCount ?? 0) > 0) missing.push('snapshot')
  if (row.totalCostAmount == null || row.missingCostCount > 0) missing.push('cost')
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
  const [sellerPages, setSellerPages] = useState<Record<string, number>>({})
  const [showChart, setShowChart] = useState(true)
  const assumeZero =
    selectedDates.length > 0 && selectedDates.every((date) => date.startsWith('2026-11-'))

  const displaySummaries = useMemo(() => {
    const currencies = new Map<string, ReturnType<typeof emptySalesSummary>>()
    for (const row of data) {
      const currency = row.currency || 'USD'
      const summary = currencies.get(currency) ?? emptySalesSummary(currency)
      if (row.orderIds?.length) {
        for (const id of row.orderIds) summary.orderIds.add(id)
      } else {
        summary.orderCount += row.orderCount
      }
      summary.revenueAmount += row.revenueAmount
      summary.totalCostAmount =
        summary.totalCostAmount == null || row.totalCostAmount == null
          ? null
          : summary.totalCostAmount + row.totalCostAmount
      const knownCost = row.salesProfit?.totalCostAmount
      if (knownCost != null) summary.knownCost = (summary.knownCost ?? 0) + knownCost

      summary.rows++
      summary.fee += row.marketplaceFeeAmount
      const adjustment = row.salesProfit?.refundAndCancelAmount
      if (adjustment != null) {
        summary.refundAndCancel = (summary.refundAndCancel ?? 0) + adjustment
      }
      summary.refundAndCancelPartial ||=
        !row.salesProfit || row.salesProfit.refundAndCancelMissing != null
      summary.missingSnapshots += row.missingSnapshotCount || 0
      summary.hasKnownFinance ||=
        row.itemCount === 0 || row.itemCount > (row.missingSnapshotCount || 0)
      const adSpend = knownAdSpend(row)
      if (adSpend != null) {
        summary.ads = (summary.ads ?? 0) + adSpend
        if (row.adsCoverage === 'RECORDED') summary.adsCount++
      }
      currencies.set(currency, summary)
    }
    const summaries = [...currencies.values()]
    for (const summary of summaries) summary.orderCount += summary.orderIds.size
    return summaries.length
      ? summaries.sort((left, right) => left.currency.localeCompare(right.currency))
      : [{ ...emptySalesSummary('USD'), totalCostAmount: null }]
  }, [data])

  const sellerMatrixMetrics = useMemo<SellerMatrixMetric[]>(
    () => [
      {
        key: 'orders',
        label: t('reports.columns.orders'),
        tooltip: t('reports.tooltips.orders'),
        value: (row) => row.orderCount,
      },
      {
        key: 'revenue',
        label: t('reports.columns.revenue'),
        tooltip: t('reports.tooltips.revenue'),
        value: (row) => row.revenueAmount,
      },
      {
        key: 'refundAndCancel',
        label: t('reports.columns.refundAndCancel'),
        tooltip: t('reports.tooltips.refundAndCancel'),
      },
      {
        key: 'discount',
        label: t('reports.columns.discount'),
        tooltip: t('reports.tooltips.discount'),
        value: (row) => row.discountAmount,
      },
      {
        key: 'fee',
        label: t('reports.columns.fee'),
        tooltip: t('reports.tooltips.fee'),
        value: (row) => row.marketplaceFeeAmount || 0,
      },
      {
        key: 'totalCost',
        label: t('reports.columns.salesBaseCost'),
        tooltip: t('reports.tooltips.salesBaseCost'),
        value: (row) => row.salesProfit?.totalCostAmount ?? null,
      },
      {
        key: 'grossProfit',
        label: t('reports.profitability.profit1'),
        tooltip: t('reports.profitability.profit1Help'),
      },
      {
        key: 'adSpend',
        label: t('reports.columns.spend'),
        tooltip: t('reports.tooltips.adSpend'),
      },
      {
        key: 'operatingCost',
        label: t('reports.columns.operatingCost'),
        tooltip: t('reports.tooltips.operatingCost'),
      },
      {
        key: 'profitAfterExpenses',
        label: t('reports.profitability.profit2'),
        tooltip: t('reports.profitability.profit2Help'),
      },
    ],
    [t],
  )

  const activeMetrics = useMemo(() => {
    if (metricFilter === 'core') {
      return sellerMatrixMetrics.filter((m) =>
        ['orders', 'revenue', 'grossProfit', 'profitAfterExpenses'].includes(m.key),
      )
    }
    if (metricFilter === 'profit') {
      return sellerMatrixMetrics.filter((m) =>
        ['revenue', 'grossProfit', 'profitAfterExpenses'].includes(m.key),
      )
    }
    return sellerMatrixMetrics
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
      const sellers = [...group.sellers.entries()]
        .map(([key, rows]) => ({ key, rows, first: rows.values().next().value! }))
        .sort((left, right) =>
          (left.first.sellerName || '').localeCompare(right.first.sellerName || ''),
        )
      const visibleSellers = sellers.filter(
        ({ first }) =>
          !normalizedSearch ||
          [first.sellerName, first.sellerEmployeeCode].some((label) =>
            label?.toLowerCase().includes(normalizedSearch),
          ),
      )
      const sellerCount = visibleSellers.length
      const page = Math.min(
        sellerPages[currency] ?? 1,
        Math.max(1, Math.ceil(sellerCount / SELLERS_PER_PAGE)),
      )
      const start = (page - 1) * SELLERS_PER_PAGE
      const visibleKeys = new Set(
        visibleSellers.slice(start, start + SELLERS_PER_PAGE).map(({ key }) => key),
      )
      const rows: SellerMatrixRow[] = []
      const comparisonRows: SalesComparisonRow[] = []
      const allRows = activeMetrics.map(
        (metric, metricIndex): SellerMatrixRow => ({
          key: 'all-' + metric.key,
          sellerName: t('reports.profitability.allSellerLabel'),
          sellerEmployeeCode: null,
          metricKey: metric.key,
          metricLabel: metric.label,
          metricTooltip: metric.tooltip,
          metricIndex,
          totalValue: null,
          missingDays: 0,
          incompleteDates: [],
          missingInputs: {},
          dateValues: {},
        }),
      )
      const incompleteByMetric = allRows.map(() => new Set<string>())
      const orderDays = new Map<string, { ids: Set<string>; count: number }>()
      let totalOperatingCost = 0
      for (const { key, rows: sellerRows, first } of sellers) {
        const calendarCosts = Object.assign(
          {},
          ...[...sellerRows.values()].map((row) => row.operatingCostByDate),
        )
        const confirmedZeroAds = new Set(
          [...sellerRows.values()].flatMap((row) => row.confirmedZeroAdsDates ?? []),
        )
        const emptyDayProfits = Object.assign(
          {},
          ...[...sellerRows.values()].map((row) => row.salesProfitOnEmptyDates),
        )
        const days = dates.map((date) => {
          const row = sellerRows.get(date)
          const operatingCost =
            row?.operatingCostCoverage === 'RECORDED'
              ? row.operatingCostAmount
              : (calendarCosts[date] ?? null)
          totalOperatingCost += operatingCost ?? 0
          const adSpend = row ? knownAdSpend(row) : confirmedZeroAds.has(date) ? 0 : null
          if (row && metricFilter !== 'profit') {
            const orders = orderDays.get(date) ?? { ids: new Set<string>(), count: 0 }
            if (row.orderIds?.length) for (const id of row.orderIds) orders.ids.add(id)
            else orders.count += row.orderCount
            orderDays.set(date, orders)
          }
          return { date, row, operatingCost, adSpend }
        })

        const sellerMetrics = activeMetrics.map((metric, metricIndex): SellerMatrixRow => {
          const combined = allRows[metricIndex]
          const dateValues: SellerMatrixRow['dateValues'] = {}
          const missingInputs: SellerMatrixRow['missingInputs'] = {}
          const incompleteDates: string[] = []
          let totalValue: number | null = null
          for (const { date, row, operatingCost, adSpend } of days) {
            const missing = row && metric.key === 'totalCost' ? missingCostInputs(row) : []
            let value: number | null
            if (metric.key === 'profitAfterExpenses') {
              const stages = row ? row.salesProfit : emptyDayProfits[date]
              value = stages ? stages.profit2Amount : !row && assumeZero ? 0 : null
              missing.push(
                ...(stages?.profit2MissingInputs ?? (row ? ['data'] : ['ads', 'opcost'])),
              )
            } else if (metric.key === 'grossProfit') {
              value = row ? (row.salesProfit?.profit1Amount ?? null) : 0
              if (row) missing.push(...(row.salesProfit?.profit1MissingInputs ?? ['data']))
            } else if (metric.key === 'adSpend') {
              value = adSpend
            } else if (metric.key === 'operatingCost') {
              value = operatingCost
              if (value == null) missing.push('opcost')
            } else if (row && metric.key === 'refundAndCancel') {
              value = row.salesProfit?.refundAndCancelAmount ?? null
              const reason = row.salesProfit ? row.salesProfit.refundAndCancelMissing : 'data'
              if (reason) missing.push(reason)
            } else if (row) {
              value = metric.value?.(row) ?? null
            } else {
              value = 0
            }
            dateValues[date] = value
            combined.dateValues[date] ??= null
            if (value !== null) {
              totalValue = (totalValue ?? 0) + value
              combined.dateValues[date] = (combined.dateValues[date] ?? 0) + value
            }
            missingInputs[date] = missing
            if (
              value === null ||
              missing.length ||
              (metric.key === 'adSpend' && row?.adsCoverage === 'PARTIAL')
            ) {
              incompleteDates.push(date)
              incompleteByMetric[metricIndex].add(date)
              const causes = missing.length ? missing : [metric.key === 'adSpend' ? 'ads' : 'data']
              combined.missingInputs[date] = [
                ...new Set([...(combined.missingInputs[date] ?? []), ...causes]),
              ]
            }
          }
          return {
            key: 'seller-' + key + '-' + metric.key,
            sellerName: first.sellerName || first.sellerEmployeeCode || '—',
            sellerEmployeeCode:
              first.sellerEmployeeCode === 'UNASSIGNED' ? null : first.sellerEmployeeCode,
            metricKey: metric.key,
            metricLabel: metric.label,
            metricTooltip: metric.tooltip,
            metricIndex,
            totalValue,
            missingDays: incompleteDates.length,
            incompleteDates,
            missingInputs,
            dateValues,
          }
        })

        const profit1 = sellerMetrics.find((row) => row.metricKey === 'grossProfit')!
        const profit2 = sellerMetrics.find((row) => row.metricKey === 'profitAfterExpenses')!
        for (const metric of sellerMetrics) {
          if (metric.totalValue != null) {
            const combined = allRows[metric.metricIndex]
            combined.totalValue = (combined.totalValue ?? 0) + metric.totalValue
          }
        }
        if (visibleKeys.has(key)) rows.push(...sellerMetrics)
        const comparison = (metric: SellerMatrixRow) => {
          return {
            amount: metric.totalValue,
            missing: metric.incompleteDates.map((date) => {
              const inputs = metric.missingInputs[date]
              return (
                date +
                ': ' +
                (inputs.length ? inputs : ['data'])
                  .map((input) => t('reports.profitability.input.' + input))
                  .join(', ')
              )
            }),
          }
        }
        comparisonRows.push({
          sellerEmployeeCode: first.sellerEmployeeCode,
          sellerName: first.sellerName,
          revenueAmount:
            sellerMetrics.find((entry) => entry.metricKey === 'revenue')?.totalValue ?? 0,
          netProfitAmount: null,
          salesValues: {
            grossProfit: comparison(profit1),
            profitAfterExpenses: comparison(profit2),
          },
        })
      }
      allRows.forEach((row, index) => {
        row.incompleteDates = [...incompleteByMetric[index]].sort()
        row.missingDays = row.incompleteDates.length
        if (row.metricKey === 'orders') {
          row.totalValue =
            displaySummaries.find((summary) => summary.currency === currency)?.orderCount ?? 0
          for (const date of dates) {
            const orders = orderDays.get(date)
            row.dateValues[date] = orders ? orders.ids.size + orders.count : 0
          }
        }
      })
      return {
        currency,
        dates,
        rows,
        allRows,
        comparisonRows,
        operatingCost: totalOperatingCost,
        page,
        sellerCount,
      }
    })
  }, [
    data,
    selectedDates,
    activeMetrics,
    sellerSearch,
    sellerPages,
    assumeZero,
    displaySummaries,
    metricFilter,
    t,
  ])

  const hasMultipleSellers = sellerMatrixByCurrency.some((group) => group.comparisonRows.length > 1)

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
              (row.metricKey === 'adSpend' || row.missingInputs[date]?.length > 0) ? (
                <Tooltip
                  title={
                    row.missingInputs[date].length
                      ? t(
                          row.metricKey === 'refundAndCancel'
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

  const assumption = t('reports.salesCsv.assumeZero')
  const summaries = displaySummaries.map((summary) => {
    const group = sellerMatrixByCurrency.find((group) => group.currency === summary.currency)
    const allRows = group?.allRows
    const profit1 = allRows?.find((row) => row.metricKey === 'grossProfit')
    const profit2 = allRows?.find((row) => row.metricKey === 'profitAfterExpenses')
    const fee = summary.hasKnownFinance ? summary.fee : null
    const ads = summary.ads
    const stageDetail = (count: number, total: number) =>
      t('reports.profitability.stageCoverage', { count, total })
    const metrics = [
      ['orders', t('reports.columns.orders'), summary.orderCount, false, ''],
      ['revenue', t('reports.columns.revenue'), summary.revenueAmount, false, ''],
      [
        'refundAndCancel',
        t('reports.columns.refundAndCancel'),
        summary.refundAndCancel,
        summary.refundAndCancelPartial,
        t('reports.tooltips.refundAndCancel'),
      ],
      [
        'fee',
        t('reports.columns.fee'),
        fee,
        Boolean(summary.missingSnapshots),
        t('finance.orderCost.feeEvidence'),
      ],
      [
        'totalCost',
        t('reports.columns.salesBaseCost'),
        summary.knownCost,
        summary.totalCostAmount == null,
        t('reports.tooltips.salesBaseCost'),
      ],
      [
        'profit1',
        t('reports.profitability.profit1'),
        profit1?.totalValue ?? null,
        Boolean(profit1?.missingDays),
        t('reports.profitability.knownBeforeAdsHelp'),
      ],
      [
        'spend',
        t('reports.columns.spend'),
        ads,
        summary.adsCount < summary.rows,
        stageDetail(summary.adsCount, summary.rows),
      ],
      [
        'profit2',
        t('reports.profitability.profit2'),
        profit2?.totalValue ?? null,
        Boolean(profit2?.missingDays),
        t('reports.profitability.profit2Help'),
      ],
    ] as const
    return { summary, metrics, operatingCost: group?.operatingCost ?? 0 }
  })

  return (
    <div className={styles.stack}>
      {!isError &&
        (isPending || data.length > 0) &&
        summaries.map(({ summary, metrics }) => (
          <section
            key={summary.currency}
            className={styles.currencySection}
            aria-label={summary.currency}
          >
            {displaySummaries.length > 1 ? (
              <Typography.Text strong className={styles.currencyLabel}>
                {summary.currency}
              </Typography.Text>
            ) : null}
            <div className={styles.salesMetrics}>
              {metrics.map(([key, label, amount, partial, detail]) => {
                const isProfit = key.startsWith('profit')
                const help = isProfit
                  ? t(`reports.profitability.${key}Help`)
                  : key === 'refundAndCancel'
                    ? detail
                    : undefined
                const Icon = isProfit
                  ? RiseOutlined
                  : key === 'orders'
                    ? ShoppingCartOutlined
                    : key === 'revenue' || key === 'totalCost'
                      ? DollarOutlined
                      : MinusCircleOutlined
                const variant =
                  key === 'orders'
                    ? 'primary'
                    : key === 'profit2'
                      ? amount == null
                        ? 'neutral'
                        : amount < 0
                          ? 'danger'
                          : 'success'
                      : isProfit || key === 'revenue'
                        ? 'info'
                        : 'warning'
                return (
                  <MetricCard
                    key={key}
                    icon={<Icon />}
                    variant={variant}
                    label={
                      help ? (
                        <span>
                          <span>{label}</span>{' '}
                          {partial && amount != null ? (
                            <Typography.Text type="warning">* </Typography.Text>
                          ) : null}
                          <Tooltip title={assumeZero ? help + ' ' + assumption : help}>
                            <Button
                              type="text"
                              size="small"
                              aria-label={help}
                              icon={<InfoCircleOutlined />}
                            />
                          </Tooltip>
                        </span>
                      ) : (
                        label
                      )
                    }
                    value={
                      key === 'orders'
                        ? summary.orderCount
                        : formatReportMoney(amount, summary.currency)
                    }
                    loading={isPending}
                  />
                )
              })}
            </div>
          </section>
        ))}

      <div className={styles.salesToolbar}>
        {filterBar ? <div className={styles.salesFilters}>{filterBar}</div> : null}
        <div className={styles.salesExportActions}>
          {summaries.map(({ summary, metrics, operatingCost }) => (
            <Button
              key={summary.currency}
              icon={<DownloadOutlined />}
              disabled={isError || isPending || !data.length}
              onClick={() => {
                const missingPeriod = !hasCompletePeriod(
                  data.filter((row) => (row.currency || 'USD') === summary.currency),
                  selectedDates,
                )
                const csvMetrics = metrics.map(([key, label, amount, partial, detail]) => {
                  const provisional = partial || missingPeriod
                  const estimated = assumeZero && (amount == null || provisional)
                  return {
                    label,
                    amount: estimated ? (amount ?? 0) : amount,
                    isCount: key === 'orders',
                    coverage: t(
                      `reports.salesCsv.${estimated ? 'partial' : amount == null ? 'unavailable' : provisional ? 'partial' : 'complete'}`,
                    ),
                    detail: estimated
                      ? assumption
                      : missingPeriod
                        ? [detail, t('reports.salesCsv.missingPeriod')].filter(Boolean).join(' ')
                        : detail,
                  }
                })
                if (assumeZero) {
                  csvMetrics.splice(
                    metrics.findIndex(([key]) => key === 'profit2'),
                    0,
                    {
                      label: t('reports.columns.operatingCost'),
                      amount: operatingCost,
                      isCount: false,
                      coverage: t('reports.salesCsv.partial'),
                      detail: assumption,
                    },
                  )
                }
                const csv = buildSalesReportCsv(
                  summary.currency,
                  csvMetrics,
                  ['currency', 'metric', 'total', 'coverage', 'detail'].map((key) =>
                    t(`reports.salesCsv.${key}`),
                  ),
                )
                const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
                const link = document.createElement('a')
                link.href = url
                link.download = `sales-summary-${summary.currency}-${selectedDates[0] || 'all'}-${selectedDates.at(-1) || 'all'}.csv`
                link.click()
                URL.revokeObjectURL(url)
              }}
            >
              {t('reports.exportCsv')}
              {summaries.length > 1 ? ' · ' + summary.currency : ''}
            </Button>
          ))}
        </div>
      </div>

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
        ? sellerMatrixByCurrency
            .filter(({ comparisonRows }) => comparisonRows.length > 1)
            .map(({ currency, comparisonRows }) => (
              <ReportProfitComparisonChart
                key={currency}
                rows={comparisonRows}
                currency={currency}
                variant="sales"
              />
            ))
        : null}
      {!isError &&
        sellerMatrixByCurrency.map((group) => (
          <section
            key={group.currency}
            aria-label={`${t('reports.profitability.dailyTable')} · ${group.currency}`}
          >
            <SectionCard
              title={`${t('reports.profitability.dailyTable')} · ${group.currency}`}
              extra={
                <Space wrap size="middle">
                  <Input
                    placeholder={t('reports.profitability.searchSeller')}
                    prefix={
                      <SearchOutlined style={{ color: 'var(--ant-color-text-quaternary)' }} />
                    }
                    allowClear
                    size="small"
                    value={sellerSearch}
                    onChange={(e) => {
                      setSellerSearch(e.target.value)
                      setSellerPages({})
                    }}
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
                key={group.page}
                bordered
                className={styles.dailyTable}
                tableLayout="fixed"
                rowKey="key"
                dataSource={[...group.allRows, ...group.rows]}
                loading={isPending}
                pagination={false}
                rowClassName={(row) => {
                  if (row.metricKey === 'grossProfit') return styles.dailyRowGrossProfit
                  if (row.metricKey === 'profitAfterExpenses') return styles.dailyRowNetProfit
                  if (row.metricIndex === 0) return styles.dailySellerGroupStart
                  return ''
                }}
                columns={columnsByCurrency.get(group.currency) || []}
                scroll={{ x: 400 + group.dates.length * 95, y: 600 }}
              />
              {group.sellerCount > SELLERS_PER_PAGE ? (
                <CommonTablePagination
                  pagination={{
                    current: group.page,
                    pageSize: SELLERS_PER_PAGE,
                    total: group.sellerCount,
                    showSizeChanger: false,
                    onChange: (page) =>
                      setSellerPages((current) => ({ ...current, [group.currency]: page })),
                  }}
                />
              ) : null}
            </SectionCard>
          </section>
        ))}
    </div>
  )
}
