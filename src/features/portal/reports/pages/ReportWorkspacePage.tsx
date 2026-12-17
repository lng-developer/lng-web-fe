import { canAccessTogether, useActionAccess } from '@/shared/auth/permissions'
import { useUrlFilters } from '@/shared/hooks/useUrlFilters'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useRouteLoaderData } from 'react-router-dom'
import { DollarOutlined, DownloadOutlined, FundOutlined, RiseOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Button, Select, Space, Typography } from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  DEFAULT_REPORT_TIMEZONE,
  dateRangeToCalendarDays,
  getDefaultCalendarRange,
  normalizeCalendarRange,
  resolveCalendarDateRange,
  type ReportTimeZone,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import {
  DateRangePicker,
  EmptyState,
  FilterBar,
  LoadingState,
  MetricCard,
  SectionCard,
  UiTabLabel,
  UiTabs,
} from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import type {
  FinanceDaily,
  ReportFilters,
  SellerDailyProfit,
  SellerPerformance,
} from '../api/reportApi'
import { ReportAdsEmployeeTab } from '../components/ReportAdsEmployeeTab'
import { ReportAdsTab } from '../components/ReportAdsTab'
import { ReportCoverageStrip } from '../components/ReportCoverageStrip'
import { ReportLoadError } from '../components/ReportLoadError'
import { formatReportMoney, formatReportPercent } from '../components/reportFormatters'
import { ReportProfitComparisonChart } from '../components/ReportProfitComparisonChart'
import { ReportSalesTab } from '../components/ReportSalesTab'
import { ReportTeamTab } from '../components/ReportTeamTab'
import { ReportOrderCostPage } from './ReportOrderCostPage'
import { type ProfitabilityView, type TabKey, useReportData } from '../hooks/useReportData'
import styles from './ReportWorkspacePage.module.scss'

type DailyMatrixRow = {
  key: string
  seller: string
  metric: string
  metricKey: keyof SellerDailyProfit
  sellerGroup: number
  isFirstSellerRow: boolean
  total: number | null
  values: Record<string, number | null>
}

type SelectFilterKey = Exclude<keyof ReportFilters, 'dateBasis' | 'page' | 'limit'>

const datesInRange = (
  dateFrom?: string,
  dateTo?: string,
  timeZone: ReportTimeZone = DEFAULT_REPORT_TIMEZONE,
) => {
  if (!dateFrom || !dateTo) return []
  if (!dayjs(dateFrom).isValid() || !dayjs(dateTo).isValid()) return []
  const days = dateRangeToCalendarDays({ dateFrom, dateTo }, timeZone)
  const start = dayjs.utc(days.dateFrom)
  const end = dayjs.utc(days.dateTo)
  if (end.isBefore(start)) return []
  const dates: string[] = []
  for (let date = start; !date.isAfter(end, 'day'); date = date.add(1, 'day')) {
    dates.push(date.format('YYYY-MM-DD'))
  }
  return dates
}

const SALES_CHANNEL_BY_ROUTE: Record<string, 'AMAZON' | 'ETSY'> = {
  amazon: 'AMAZON',
  etsy: 'ETSY',
}

const TAB_BY_REPORT_VIEW: Record<string, TabKey> = {
  'order-cost': 'order-cost',
  ads: 'ads-employee',
  sales: 'sales-profit',
}

export function ReportWorkspacePage() {
  const { t } = useTranslation()
  const account = useRouteLoaderData('workspace') as CurrentAccount
  const { salesChannelCode: routeSalesChannelCode, reportView } = useParams()
  const fixedSalesChannelCode = SALES_CHANNEL_BY_ROUTE[routeSalesChannelCode?.toLowerCase() ?? '']
  const [selectedTab, setSelectedTab] = useState<TabKey>('overview')
  const [salesAdvancedOpen, setSalesAdvancedOpen] = useState(false)
  const dedicatedTab = TAB_BY_REPORT_VIEW[reportView?.toLowerCase() ?? '']
  const can = useActionAccess()
  const summaryEnabled = can('REPORTS:READ_SELLER', true)
  const dailyEnabled = can('REPORTS:READ_SELLER_DAILY', true)
  const tabs = {
    overview: summaryEnabled || dailyEnabled || can('REPORTS:READ_COVERAGE', true),
    'finance-daily': can('REPORTS:READ_DAILY', false),
    'order-cost': can('REPORTS:READ_ORDER_PROFIT', true),
    sales: can('REPORTS:READ_ADS_DAILY', true) || can('REPORTS:READ_ADS_CHANNEL', true),
    operations: can('REPORTS:READ_TEAM', true),
    'sales-profit': dailyEnabled,
    'ads-employee': can('REPORTS:READ_ADS_SELLER_DAILY', true),
  }
  const activeTab =
    dedicatedTab ||
    (tabs[selectedTab]
      ? selectedTab
      : ((Object.keys(tabs) as TabKey[]).find((key) => tabs[key]) ?? 'overview'))
  const isDedicatedReport = Boolean(dedicatedTab)
  const isAdsView = activeTab === 'ads-employee'
  const showAdvanced = activeTab !== 'sales-profit' || salesAdvancedOpen
  const [profitabilityView, setProfitabilityView] = useState<ProfitabilityView>(
    !summaryEnabled && dailyEnabled ? 'daily' : 'summary',
  )
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [filters, setFilters] = useUrlFilters<ReportFilters>(
    { ...getDefaultCalendarRange(7, timeZone), dateBasis: 'ORDERED_AT' },
    [
      'dateFrom',
      'dateTo',
      'shopId',
      'salesChannelCode',
      'marketplaceCode',
      'sellerEmployeeCode',
      'teamId',
      'departmentId',
      'financialStatus',
      'currency',
      'adStatus',
      'sellerAttributionSource',
    ],
  )
  const dates = normalizeCalendarRange(filters, timeZone)
  const effectiveFilters: ReportFilters = {
    ...filters,
    ...resolveCalendarDateRange(dates, timeZone),
    ...(fixedSalesChannelCode ? { salesChannelCode: fixedSalesChannelCode } : {}),
    timeZone,
  }
  const { dateFrom, dateTo } = effectiveFilters
  const reportDates = useMemo(
    () => datesInRange(dateFrom, dateTo, timeZone),
    [dateFrom, dateTo, timeZone],
  )

  const globalRead = account.permissions.includes('REPORTS:READ')
  const legacyOperationalScope =
    globalRead ||
    account.scopes.some(
      (scope) => scope.scopeType === 'shop' && scope.permissions.includes('REPORTS:READ'),
    )

  const operationalScope =
    can('REPORTS:READ_ADS_CHANNEL', legacyOperationalScope) ||
    can('REPORTS:READ_ADS_DAILY', legacyOperationalScope)
  const scope = filters.shopId ? { scopeType: 'shop', scopeId: filters.shopId } : undefined
  const canExport = canAccessTogether(
    account,
    [
      'EXPORT',
      'READ_PROFIT',
      'READ_SELLER',
      'READ_TEAM',
      'READ_ADS_CHANNEL',
      'READ_OPERATIONS',
      'READ_VENDOR',
      ...(can('REPORTS:READ_DAILY_PROFIT', true, { scopeType: 'global' }) ? [] : ['READ_DAILY']),
    ].map((action) => 'REPORTS:' + action),
    true,
    scope,
  )

  const {
    options,
    sellers,
    coverage,
    financeDaily,
    sellerDaily,
    adsSellerDaily,
    teams,
    channels,
    adsDaily,
    exportCsv,
  } = useReportData({
    filters: effectiveFilters,
    activeTab,
    profitabilityView,
    operationalScope,
  })

  const filterOptions = options.data

  const handleFilterChange = useCallback(
    (key: keyof ReportFilters, value?: string) => {
      setFilters((current) => ({ ...current, [key]: value }))
    },
    [setFilters],
  )

  const select = useCallback(
    (
      key: SelectFilterKey,
      placeholder: string,
      values: Array<{ value: string; label: string }>,
      className?: string,
    ) => (
      <Select
        allowClear
        aria-label={placeholder}
        showSearch
        popupMatchSelectWidth={false}
        optionFilterProp="label"
        value={filters[key]}
        placeholder={placeholder}
        options={values}
        className={className}
        onChange={(value) => handleFilterChange(key, value)}
      />
    ),
    [filters, handleFilterChange],
  )

  const handleDateRangeChange = useCallback(
    (range: { dateFrom?: string; dateTo?: string }) => {
      setFilters((current) => ({ ...current, ...dateRangeToCalendarDays(range, timeZone) }))
    },
    [setFilters, timeZone],
  )

  const handleTabChange = useCallback((key: string) => {
    setSelectedTab(key as TabKey)
  }, [])

  const exportButton = canExport && (
    <span className={styles.filterAction} data-testid="reports-tab-actions">
      <Button
        icon={<DownloadOutlined />}
        loading={exportCsv.isPending}
        onClick={() => exportCsv.mutate()}
      >
        {t('reports.exportCsv')}
      </Button>
    </span>
  )

  const sellersByCurrency = useMemo(
    () =>
      Object.entries(
        (sellers.data || []).reduce<Record<string, SellerPerformance[]>>((result, row) => {
          const currency = row.currency || 'USD'
          result[currency] = [...(result[currency] || []), row]
          return result
        }, {}),
      ),
    [sellers.data],
  )

  const sellerColumns: TableColumnsType<SellerPerformance> = useMemo(
    () => [
      {
        title: t('reports.columns.seller'),
        width: 200,
        ellipsis: true,
        render: (_, row) => row.sellerName || row.sellerEmployeeCode || '—',
      },
      {
        title: t('reports.columns.items'),
        dataIndex: 'itemCount',
        width: 80,
        align: 'right',
        sorter: (a, b) => a.itemCount - b.itemCount,
      },
      {
        title: t('reports.columns.revenue'),
        width: 120,
        align: 'right',
        sorter: (a, b) => a.revenueAmount - b.revenueAmount,
        render: (_, row) => formatReportMoney(row.revenueAmount, row.currency || 'USD'),
      },
      {
        title: t('reports.columns.baseCost'),
        width: 120,
        align: 'right',
        sorter: (a, b) => a.baseCostAmount - b.baseCostAmount,
        render: (_, row) => formatReportMoney(row.baseCostAmount, row.currency || 'USD'),
      },
      {
        title: t('reports.columns.operatingCost'),
        width: 128,
        align: 'right',
        sorter: (a, b) => a.operatingCostAmount - b.operatingCostAmount,
        render: (_, row) =>
          formatReportMoney(
            row.operatingCostCoverage === 'RECORDED' ? row.operatingCostAmount : null,
            row.currency || 'USD',
          ),
      },
      {
        title: t('reports.columns.spend'),
        width: 110,
        align: 'right',
        sorter: (a, b) => (a.adSpendAmount || 0) - (b.adSpendAmount || 0),
        render: (_, row) =>
          formatReportMoney(
            row.adsCoverage === 'RECORDED' ? row.adSpendAmount : null,
            row.currency || 'USD',
          ),
      },
      {
        title: t('reports.columns.netProfit'),
        width: 120,
        align: 'right',
        sorter: (a, b) => (a.netProfitAmount ?? -Infinity) - (b.netProfitAmount ?? -Infinity),
        render: (_, row) => {
          if (row.netProfitAmount === null) return '—'
          const text = formatReportMoney(row.netProfitAmount, row.currency || 'USD')
          if (row.netProfitAmount > 0) {
            return <span className={styles.dailyMoneyProfit}>{text}</span>
          }
          if (row.netProfitAmount < 0) {
            return <span className={styles.dailyMoneyLoss}>{text}</span>
          }
          return <span>{text}</span>
        },
      },
      {
        title: t('reports.columns.margin'),
        width: 90,
        align: 'right',
        sorter: (a, b) => (a.netMarginBps ?? -Infinity) - (b.netMarginBps ?? -Infinity),
        render: (_, row) => formatReportPercent(row.netMarginBps),
      },
    ],
    [t],
  )

  const filterBar = (
    <FilterBar
      className={styles.filterBar}
      label={t('reports.filters.label')}
      contentClassName={styles.filters}
    >
      <div className={styles.primaryFilters}>
        <div className={styles.dateFilter}>
          <DateRangePicker
            timeZone={timeZone}
            value={dates}
            aria-label={t('reports.filters.date')}
            placeholder={[t('reports.filters.from'), t('reports.filters.to')]}
            style={{ maxWidth: 'none' }}
            onChange={handleDateRangeChange}
          />
        </div>
        {select(
          'shopId',
          t('reports.filters.shop'),
          (filterOptions?.shops || []).map((row) => ({
            value: row.id,
            label: row.name || row.code || t('reports.filters.unnamed'),
          })),
        )}
        {select(
          'sellerEmployeeCode',
          t('reports.filters.seller'),
          (filterOptions?.sellers || []).map((row) => ({
            value: row.employeeCode,
            label: `${row.employeeCode} · ${row.name || t('reports.filters.unnamed')}`,
          })),
          styles.sellerFilter,
        )}
        {activeTab === 'sales-profit' && (
          <div className={styles.filterControls}>
            <Button
              aria-expanded={salesAdvancedOpen}
              onClick={() => setSalesAdvancedOpen((open) => !open)}
            >
              {t('finance.orderCost.advanced')}{' '}
              {[
                filters.currency,
                filters.marketplaceCode,
                filters.teamId,
                filters.departmentId,
                filters.financialStatus,
                !fixedSalesChannelCode && filters.salesChannelCode,
              ].filter(Boolean).length || ''}
            </Button>
            <Button
              onClick={() =>
                setFilters({
                  ...getDefaultCalendarRange(7, timeZone),
                  dateBasis: 'ORDERED_AT',
                })
              }
            >
              {t('finance.orderCost.clearFilters')}
            </Button>
          </div>
        )}
      </div>
      {showAdvanced || isAdsView ? (
        <div className={styles.advancedFilters}>
          {showAdvanced &&
            select(
              'currency',
              t('finance.filters.currency'),
              ['USD', 'CAD', 'EUR', 'GBP', 'VND'].map((value) => ({ value, label: value })),
            )}
          {fixedSalesChannelCode || !showAdvanced
            ? null
            : select(
                'salesChannelCode',
                t('reports.filters.channel'),
                (filterOptions?.channels || []).map((value) => ({ value, label: value })),
              )}
          {showAdvanced &&
            select(
              'marketplaceCode',
              t('reports.filters.marketplace'),
              (filterOptions?.marketplaces || []).map((value) => ({ value, label: value })),
            )}
          {isAdsView
            ? select(
                'adStatus',
                t('reports.filters.campaignStatus'),
                ['ENABLED', 'PAUSED', 'ARCHIVED'].map((value) => ({
                  value,
                  label: t(`reports.filters.adStatus.${value}`),
                })),
              )
            : null}
          {isAdsView
            ? select(
                'sellerAttributionSource',
                t('reports.filters.adsAttribution'),
                ['CAMPAIGN_NAME', 'PORTFOLIO_NAME', 'UNASSIGNED'].map((value) => ({
                  value,
                  label: t(`reports.filters.adsAttributionSource.${value}`),
                })),
              )
            : null}
          {!isAdsView && showAdvanced
            ? select(
                'teamId',
                t('reports.filters.team'),
                (filterOptions?.teams || []).map((row) => ({
                  value: row.id,
                  label: row.name || row.code || t('reports.filters.unnamed'),
                })),
              )
            : null}
          {!isAdsView && showAdvanced
            ? select(
                'departmentId',
                t('reports.filters.department'),
                (filterOptions?.departments || []).map((row) => ({
                  value: row.id,
                  label: row.name || row.code || t('reports.filters.unnamed'),
                })),
              )
            : null}
          {!isAdsView && showAdvanced
            ? select(
                'financialStatus',
                t('reports.filters.financialStatus'),
                ['ACTIVE', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].map((value) => ({
                  value,
                  label: value.replaceAll('_', ' '),
                })),
              )
            : null}
          {activeTab !== 'sales-profit' && exportButton}
        </div>
      ) : null}
    </FilterBar>
  )

  const profitabilityFormula = () => (
    <SectionCard title={t('reports.profitability.explanation')}>
      <Space orientation="vertical" size={4}>
        <Typography.Text>{t('reports.profitability.grossFormula')}</Typography.Text>
        <Typography.Text strong>{t('reports.profitability.netFormula')}</Typography.Text>
        <Typography.Text type="secondary">
          {t('reports.profitability.excludedCostNote')}
        </Typography.Text>
        <Typography.Text type="secondary">{t('reports.profitability.dataNote')}</Typography.Text>
      </Space>
    </SectionCard>
  )

  const overviewMetrics = (
    <div className={styles.stack}>
      {(sellersByCurrency.length
        ? sellersByCurrency
        : ([['USD', [] as SellerPerformance[]]] as const)
      ).map(([currency, rows]) => {
        const revenue = rows.reduce((total, row) => total + row.revenueAmount, 0)
        const grossProfit =
          rows.length > 0 && rows.some((row) => row.grossProfitAmount === null)
            ? null
            : rows.reduce((total, row) => total + (row.grossProfitAmount ?? 0), 0)
        const netProfit =
          rows.length > 0 && rows.some((row) => row.netProfitAmount === null)
            ? null
            : rows.reduce((total, row) => total + (row.netProfitAmount ?? 0), 0)
        return (
          <section key={currency} className={styles.currencySection} aria-label={currency}>
            {sellersByCurrency.length > 1 ? (
              <Typography.Text strong className={styles.currencyLabel}>
                {currency}
              </Typography.Text>
            ) : null}
            <div className={styles.metrics}>
              <MetricCard
                icon={<FundOutlined />}
                variant="primary"
                label={t('reports.metrics.sellers')}
                value={String(rows.length)}
                loading={sellers.isLoading}
              />
              <MetricCard
                icon={<DollarOutlined />}
                variant="info"
                label={t('reports.metrics.revenue')}
                value={formatReportMoney(revenue, currency)}
                loading={sellers.isLoading}
              />
              <MetricCard
                icon={<RiseOutlined />}
                variant="success"
                label={t('reports.metrics.grossProfit')}
                value={
                  grossProfit === null || !rows.length
                    ? '—'
                    : formatReportMoney(grossProfit, currency)
                }
                loading={sellers.isLoading}
              />
              <MetricCard
                icon={<RiseOutlined />}
                variant="success"
                label={t('reports.metrics.netProfit')}
                value={
                  netProfit === null || !rows.length ? '—' : formatReportMoney(netProfit, currency)
                }
                loading={sellers.isLoading}
              />
            </div>
          </section>
        )
      })}
    </div>
  )

  const sellerProfitabilitySummary = (
    <div className={styles.stack}>
      {sellersByCurrency.map(([currency, rows]) => {
        return (
          <section key={currency} className={styles.currencySection} aria-label={currency}>
            {sellersByCurrency.length > 1 ? (
              <Typography.Text strong className={styles.currencyLabel}>
                {currency}
              </Typography.Text>
            ) : null}
            <ReportProfitComparisonChart rows={rows} currency={currency} />
            <SectionCard title={t('reports.profitability.table')}>
              <CoreDataTable
                className={styles.dailyTable}
                tableLayout="fixed"
                rowKey={(row) => `${row.sellerEmployeeCode}-${row.currency}`}
                columns={sellerColumns}
                dataSource={rows}
                loading={sellers.isLoading}
                pagination={false}
                scroll={{ x: 970 }}
              />
            </SectionCard>
          </section>
        )
      })}
    </div>
  )

  const sellerDailySections = useMemo(() => {
    const metrics: Array<{ key: keyof SellerDailyProfit; label: string }> = [
      { key: 'orderCount', label: t('reports.columns.orders') },
      { key: 'revenueAmount', label: t('reports.columns.revenue') },
      { key: 'netRevenueAmount', label: 'Net revenue' },
      { key: 'baseCostAmount', label: t('reports.columns.baseCost') },
      {
        key: 'additionalFulfillmentCostAmount',
        label: t('reports.orderCost.additionalFulfillment'),
      },
      { key: 'marketplaceFeeAmount', label: t('reports.columns.marketplaceFee') },
      { key: 'adSpendAmount', label: t('reports.columns.spend') },
      { key: 'refundAmount', label: t('reports.columns.refund') },
      { key: 'discountAmount', label: t('reports.columns.discount') },
      { key: 'grossProfitAmount', label: t('reports.metrics.grossProfit') },
      { key: 'profitAfterAdsAmount', label: t('reports.metrics.profitAfterAds') },
      { key: 'operatingCostAmount', label: t('reports.columns.operatingCost') },
      { key: 'netProfitAmount', label: t('reports.columns.netProfit') },
    ]
    const byCurrency = new Map<string, SellerDailyProfit[]>()
    ;(sellerDaily.data || []).forEach((row) => {
      const currency = row.currency || 'USD'
      const rows = byCurrency.get(currency)
      if (rows) rows.push(row)
      else byCurrency.set(currency, [row])
    })
    return [...byCurrency.entries()].map(([currency, rows]) => {
      const dates = reportDates.length ? reportDates : [...new Set(rows.map((row) => row.date))]
      const sellersByKey = new Map<string, Map<string, SellerDailyProfit>>()
      rows.forEach((row) => {
        const key = `${row.sellerEmployeeCode || 'UNASSIGNED'}-${row.sellerName || ''}`
        const sellerRows = sellersByKey.get(key) ?? new Map<string, SellerDailyProfit>()
        if (!sellerRows.has(row.date)) sellerRows.set(row.date, row)
        sellersByKey.set(key, sellerRows)
      })
      const matrixRows: DailyMatrixRow[] = [...sellersByKey.entries()].flatMap(
        ([sellerKey, sellerRows], sellerGroup) =>
          metrics.map(({ key, label }, metricIndex) => {
            const first = sellerRows.values().next().value
            const sellerName = first?.sellerName || first?.sellerEmployeeCode || '—'
            const values = Object.fromEntries(
              dates.map((date) => {
                const row = sellerRows.get(date)
                if (key === 'adSpendAmount' && row?.adsCoverage !== 'RECORDED') return [date, null]
                if (key === 'operatingCostAmount' && row?.operatingCostCoverage !== 'RECORDED')
                  return [date, null]
                const value = row?.[key]
                if (key === 'orderCount') return [date, Number(value || 0)]
                return [date, value === null || value === undefined ? null : Number(value)]
              }),
            )
            const knownValues = Object.values(values).filter(
              (value): value is number => value !== null,
            )
            return {
              key: `${sellerKey}-${key}`,
              seller: metricIndex === 0 ? sellerName : '',
              metric: label,
              metricKey: key,
              sellerGroup,
              isFirstSellerRow: metricIndex === 0,
              total:
                knownValues.length === dates.length && knownValues.length > 0
                  ? knownValues.reduce((total, value) => total + value, 0)
                  : null,
              values,
            }
          }),
      )
      return { currency, dates, matrixRows }
    })
  }, [reportDates, sellerDaily.data, t])

  const visibleSellerDailySections = sellerDaily.isError ? [] : sellerDailySections
  const sellerDailyTab = (
    <div className={styles.stack}>
      {profitabilityFormula()}
      {visibleSellerDailySections.length === 0 &&
        (sellerDaily.isLoading ? (
          <LoadingState variant="table" />
        ) : (
          <SectionCard title={t('reports.profitability.dailyTable')}>
            {sellerDaily.isError ? (
              <ReportLoadError
                onRetry={() => void sellerDaily.refetch()}
                isRetrying={sellerDaily.isFetching}
              />
            ) : (
              <EmptyState title={t('reports.empty')} />
            )}
          </SectionCard>
        ))}
      {visibleSellerDailySections.map(({ currency, dates, matrixRows }) => {
        const renderAmount = (amount: number | null, row: DailyMatrixRow) => {
          if (amount === null) return '—'
          if (row.metricKey === 'orderCount') return <span>{amount}</span>
          const isProfit =
            row.metricKey === 'grossProfitAmount' || row.metricKey === 'netProfitAmount'
          if (isProfit) {
            if (amount > 0) {
              return (
                <span className={styles.dailyMoneyProfit}>
                  {formatReportMoney(amount, currency)}
                </span>
              )
            }
            if (amount < 0) {
              return (
                <span className={styles.dailyMoneyLoss}>{formatReportMoney(amount, currency)}</span>
              )
            }
            return <span className={styles.dailyMetric}>{formatReportMoney(amount, currency)}</span>
          }
          if (row.metricKey === 'revenueAmount') {
            return <span className={styles.dailyMetric}>{formatReportMoney(amount, currency)}</span>
          }
          return <span>{formatReportMoney(amount, currency)}</span>
        }
        const columns: TableColumnsType<DailyMatrixRow> = [
          {
            title: t('reports.columns.seller'),
            dataIndex: 'seller',
            width: 150,
            fixed: 'left',
            render: (_, row) =>
              row.seller ? <Typography.Text strong>{row.seller}</Typography.Text> : null,
            onCell: () => ({ className: styles.dailySellerCell }),
          },
          {
            title: t('reports.columns.metric'),
            dataIndex: 'metric',
            width: 176,
            fixed: 'left',
            render: (_, row) => <span className={styles.dailyMetric}>{row.metric}</span>,
            onCell: () => ({ className: styles.dailyMetricCell }),
          },
          {
            title: t('reports.columns.total'),
            width: 116,
            fixed: 'left',
            align: 'right',
            render: (_, row) => renderAmount(row.total, row),
            onCell: () => ({ className: styles.dailyTotalCell }),
          },
          ...dates.map((date) => {
            const d = dayjs(date)
            return {
              title: (
                <div style={{ textAlign: 'center', lineHeight: 1.2 }}>
                  <div>{d.format('DD/MM')}</div>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {d.format('ddd')}
                  </Typography.Text>
                </div>
              ),
              width: 112,
              align: 'right' as const,
              render: (_: unknown, row: DailyMatrixRow) => renderAmount(row.values[date], row),
            }
          }),
        ]
        return (
          <section key={currency} className={styles.currencySection} aria-label={currency}>
            <Typography.Text strong className={styles.currencyLabel}>
              {currency}
            </Typography.Text>
            <SectionCard title={t('reports.profitability.dailyTable')}>
              <CoreDataTable
                className={styles.dailyTable}
                tableLayout="fixed"
                rowKey="key"
                columns={columns}
                dataSource={matrixRows}
                loading={sellerDaily.isLoading}
                pagination={false}
                scroll={{ x: 520 + dates.length * 112, y: 560 }}
                rowClassName={(row) =>
                  [
                    row.metricKey === 'grossProfitAmount'
                      ? styles.dailyRowGrossProfit
                      : row.metricKey === 'netProfitAmount'
                        ? styles.dailyRowNetProfit
                        : row.sellerGroup % 2
                          ? styles.dailySellerStripe
                          : '',
                    row.isFirstSellerRow ? styles.dailySellerGroupStart : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                }
              />
            </SectionCard>
          </section>
        )
      })}
    </div>
  )

  const sellerProfitabilityTab = (
    <div className={styles.stack}>
      {!sellers.isError && (profitabilityView === 'summary' || sellers.data !== undefined)
        ? overviewMetrics
        : null}
      {filterBar}
      <ReportCoverageStrip
        rows={coverage.data}
        dateBasis={filters.dateBasis}
        error={
          coverage.isError ? (
            <ReportLoadError
              onRetry={() => void coverage.refetch()}
              isRetrying={coverage.isFetching}
            />
          ) : undefined
        }
      />
      <Space className={styles.profitabilityMode}>
        {summaryEnabled && (
          <Button
            type={profitabilityView === 'summary' ? 'primary' : 'default'}
            onClick={() => setProfitabilityView('summary')}
          >
            {t('reports.profitability.summary')}
          </Button>
        )}
        {dailyEnabled && (
          <Button
            type={profitabilityView === 'daily' ? 'primary' : 'default'}
            onClick={() => setProfitabilityView('daily')}
          >
            {t('reports.profitability.daily')}
          </Button>
        )}
      </Space>
      {profitabilityView === 'summary' ? (
        sellers.isError ? (
          <ReportLoadError onRetry={() => void sellers.refetch()} isRetrying={sellers.isFetching} />
        ) : (
          sellerProfitabilitySummary
        )
      ) : (
        sellerDailyTab
      )}
    </div>
  )

  const teamTab = (
    <div className={styles.stack}>
      {filterBar}
      {(teams.isError || !teams.data?.length) &&
        (teams.isLoading ? (
          <LoadingState variant="table" />
        ) : (
          <SectionCard title={t('reports.sales.byTeam')}>
            {teams.isError ? (
              <ReportLoadError onRetry={() => void teams.refetch()} isRetrying={teams.isFetching} />
            ) : (
              <EmptyState title={t('reports.empty')} />
            )}
          </SectionCard>
        ))}
      {!teams.isError &&
        [...new Set((teams.data || []).map((row) => row.currency || 'USD'))].map((currency) => (
          <ReportTeamTab
            key={currency}
            teamsData={(teams.data || []).filter((row) => (row.currency || 'USD') === currency)}
            isTeamsPending={teams.isLoading}
          />
        ))}
    </div>
  )

  const adsTab = (
    <ReportAdsTab
      operationalScope={operationalScope}
      adsDailyData={adsDaily.data}
      isAdsDailyPending={adsDaily.isLoading}
      adsDailyError={
        adsDaily.isError ? (
          <ReportLoadError
            onRetry={() => void adsDaily.refetch()}
            isRetrying={adsDaily.isFetching}
          />
        ) : undefined
      }
      channelsData={channels.data}
      isChannelsPending={channels.isLoading}
      channelsError={
        channels.isError ? (
          <ReportLoadError
            onRetry={() => void channels.refetch()}
            isRetrying={channels.isFetching}
          />
        ) : undefined
      }
      filterBar={filterBar}
    />
  )

  const reportContent =
    activeTab === 'order-cost' ? (
      <ReportOrderCostPage fixedSalesChannelCode={fixedSalesChannelCode} />
    ) : activeTab === 'ads-employee' ? (
      <ReportAdsEmployeeTab
        data={adsSellerDaily.data}
        isPending={adsSellerDaily.isLoading}
        error={
          adsSellerDaily.isError ? (
            <ReportLoadError
              onRetry={() => void adsSellerDaily.refetch()}
              isRetrying={adsSellerDaily.isFetching}
            />
          ) : undefined
        }
        dates={reportDates}
        filterBar={filterBar}
      />
    ) : activeTab === 'sales-profit' ? (
      <ReportSalesTab
        shopId={filters.shopId}
        data={sellerDaily.data}
        isPending={sellerDaily.isFetching}
        isError={sellerDaily.isError}
        onRetry={() => void sellerDaily.refetch()}
        canCompareSellers={operationalScope}
        dates={reportDates}
        filterBar={filterBar}
      />
    ) : activeTab === 'overview' ? (
      sellerProfitabilityTab
    ) : activeTab === 'sales' ? (
      adsTab
    ) : (
      teamTab
    )

  return (
    <div className={styles.page}>
      <WorkspaceRefresh queryKey={['reports']} />
      {isDedicatedReport ? (
        <div className={styles.stack}>{reportContent}</div>
      ) : (
        <UiTabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={[
            {
              key: 'overview',
              label: <UiTabLabel>{t('reports.tabs.profitability')}</UiTabLabel>,
              children: sellerProfitabilityTab,
            },
            {
              key: 'finance-daily',
              label: <UiTabLabel>{t('reports.tabs.dailyFinance')}</UiTabLabel>,
              children: (
                <>
                  {filterBar}
                  {financeDaily.isError ? (
                    <ReportLoadError
                      onRetry={() => void financeDaily.refetch()}
                      isRetrying={financeDaily.isFetching}
                    />
                  ) : (
                    <CoreDataTable<FinanceDaily>
                      rowKey={(row) =>
                        [
                          row.date,
                          row.shopId,
                          row.salesChannelCode,
                          row.marketplaceCode,
                          row.currency,
                        ].join('|')
                      }
                      dataSource={financeDaily.data ?? []}
                      loading={financeDaily.isLoading}
                      scroll={{ x: 900 }}
                      columns={[
                        { title: t('reports.filters.date'), dataIndex: 'date' },
                        {
                          title: t('reports.filters.shop'),
                          dataIndex: 'shopId',
                          render: (id) => {
                            const shop = filterOptions?.shops?.find((row) => row.id === id)
                            return shop?.name || shop?.code || id || '—'
                          },
                        },
                        { title: t('reports.filters.channel'), dataIndex: 'salesChannelCode' },
                        { title: t('reports.filters.marketplace'), dataIndex: 'marketplaceCode' },
                        {
                          title: t('reports.metrics.revenue'),
                          dataIndex: 'revenueAmount',
                          align: 'right',
                          render: (_, row) =>
                            row.currency && row.revenueAmount != null
                              ? formatReportMoney(row.revenueAmount, row.currency)
                              : '—',
                        },
                        {
                          title: t('reports.metrics.grossProfit'),
                          dataIndex: 'grossProfitAmount',
                          align: 'right',
                          render: (_, row) =>
                            row.currency && row.grossProfitAmount != null
                              ? formatReportMoney(row.grossProfitAmount, row.currency)
                              : '—',
                        },
                      ]}
                    />
                  )}
                </>
              ),
            },
            {
              key: 'order-cost',
              label: <UiTabLabel>{t('reports.tabs.orderCost')}</UiTabLabel>,
              children: <ReportOrderCostPage fixedSalesChannelCode={fixedSalesChannelCode} />,
            },
            {
              key: 'sales',
              label: <UiTabLabel>{t('reports.tabs.ads')}</UiTabLabel>,
              children: adsTab,
            },
            {
              key: 'operations',
              label: <UiTabLabel>{t('reports.tabs.teams')}</UiTabLabel>,
              children: teamTab,
            },
          ].filter((tab) => tabs[tab.key as TabKey])}
        />
      )}
    </div>
  )
}
