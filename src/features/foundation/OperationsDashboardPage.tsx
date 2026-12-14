import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRightOutlined,
  DollarOutlined,
  DownloadOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons'
import { Button, Segmented, Typography } from 'antd'

import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import {
  dateRangeToCalendarDays,
  resolveCalendarDateRange,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, FeedbackAlert, SectionCard, type DateRangeValue } from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import styles from './FoundationPage.module.scss'
import { MiniBars, SummaryLineChart } from './OperationsDashboardCharts'
import { ChannelCharts } from './OperationsDashboardFinancePanels'
import { RecentOrdersTable, TopSellersRanking } from './OperationsDashboardLists'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import { MonthlyTargetCard } from './monthly-target/MonthlyTargetCard'
import {
  buildDashboardListingsLink,
  buildDashboardOrdersLink,
  type DashboardChannelFilter,
  formatCurrency,
  getCurrentMonthMtdRange,
} from './operationsDashboardFormatters'
import { useOperationsDashboard } from './useOperationsDashboard'

export function OperationsDashboardPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [dates, setDates] = useState<DateRangeValue>()
  const [salesChannelCode, setSalesChannelCode] = useState<DashboardChannelFilter>('ALL')

  const [monthStart, today] = getCurrentMonthMtdRange(timeZone)
  const calendarDays = dates ?? {
    dateFrom: monthStart.format('YYYY-MM-DD'),
    dateTo: today.format('YYYY-MM-DD'),
  }
  const { dateFrom: dateFromIso, dateTo: dateToIso } = resolveCalendarDateRange(
    calendarDays,
    timeZone,
  )
  const { value, handle } = useOperationsDashboard(
    dateFromIso,
    dateToIso,
    salesChannelCode === 'ALL' ? undefined : salesChannelCode,
    timeZone,
  )

  if (!value.canViewDashboard) {
    return <AccessDeniedResult />
  }

  const numberFormat = new Intl.NumberFormat(i18n.language)
  const formatCount = (count: number | null | undefined) =>
    count == null ? '—' : numberFormat.format(count)

  const approvedShare =
    value.listingTotal && value.listingSummary
      ? Math.min(100, Math.round((value.listingSummary.approvedCount / value.listingTotal) * 100))
      : null

  const ordersLink = buildDashboardOrdersLink(
    salesChannelCode,
    calendarDays.dateFrom,
    calendarDays.dateTo,
  )
  const listingsLink = buildDashboardListingsLink(salesChannelCode)
  const featuredListingImage = value.topListings.find(
    (listing) => listing.productImageUrl,
  )?.productImageUrl

  const handleViewOrder = (orderId?: string) => {
    navigate(
      orderId ? `/portal/orders?resourceId=${encodeURIComponent(orderId)}` : '/portal/orders',
    )
  }

  const revenueDisplay =
    value.summaryComparison.revenue != null && value.summaryComparison.currency
      ? formatCurrency(value.summaryComparison.revenue, value.summaryComparison.currency)
      : '—'

  return (
    <div className={styles.gxonDashboard}>
      <WorkspaceRefresh queryKey={['foundation']} />

      <div className={styles.dashboardTwoCol}>
        {/* Left Main Column (~72%) */}
        <div className={styles.dashboardMainCol}>
          <header className={styles.gxonHeader}>
            <div className={styles.gxonHeaderLeft}>
              <Typography.Title level={2}>
                {t('foundation.portalDashboard.dashboard')}
              </Typography.Title>
              <Typography.Text type="secondary">{value.dateRangeLabel}</Typography.Text>
            </div>
            <div className={styles.gxonHeaderRight}>
              <DateRangePicker
                aria-label={t('foundation.portalDashboard.dateRange')}
                timeZone={timeZone}
                style={{ width: 260 }}
                value={calendarDays}
                onChange={(next) => setDates(dateRangeToCalendarDays(next, timeZone))}
              />
              <Segmented
                aria-label={t('foundation.portalDashboard.channel')}
                options={[
                  { label: t('orders.tabs.ALL'), value: 'ALL' },
                  { label: 'Amazon', value: 'AMAZON' },
                  { label: 'Etsy', value: 'ETSY' },
                ]}
                value={salesChannelCode}
                onChange={(next) => setSalesChannelCode(next as DashboardChannelFilter)}
              />
            </div>
          </header>

          {value.hasQueryError ? (
            <FeedbackAlert
              type="warning"
              title={t('foundation.portalDashboard.dataIncomplete')}
              description={t('foundation.portalDashboard.dataIncompleteDescription')}
            />
          ) : null}

          {/* Row 1: 3 Hero KPI Cards (Revenue, Orders, Active Listings) */}
          <section className={styles.gxonHeroCards}>
            {value.canFinanceData && (
              <article className={styles.gxonHeroCard} data-metric="revenue">
                <div className={styles.gxonHeroHeader}>
                  <span className={styles.metricTitle}>
                    <span className={styles.metricIcon}>
                      <DollarOutlined aria-hidden="true" />
                    </span>
                    {t('foundation.portalDashboard.totalRevenue')}
                  </span>
                  {value.summaryComparison.currency ? (
                    <span className={styles.summaryCurrency}>
                      {value.summaryComparison.currency}
                    </span>
                  ) : null}
                </div>

                <div className={styles.heroMetricLine}>
                  <strong className={styles.gxonHeroValue}>{revenueDisplay}</strong>
                  <PeriodChangeIcon
                    range={value.comparisonRangeLabel}
                    current={value.summaryComparison.revenue}
                    previous={value.summaryComparison.previousRevenue}
                    currency={value.summaryComparison.currency ?? undefined}
                  />
                </div>

                <div className={styles.gxonHeroSparkline}>
                  {value.revenueSparkline.length > 0 ? (
                    <MiniBars
                      data={value.revenueSparkline}
                      currency={value.trendCurrency}
                      compact
                    />
                  ) : (
                    <p className={styles.kpiHint}>{t('foundation.portalDashboard.noData')}</p>
                  )}
                </div>
              </article>
            )}

            {value.canOrders && (
              <article className={styles.gxonHeroCard} data-metric="orders">
                <div className={styles.gxonHeroHeader}>
                  <span className={styles.metricTitle}>
                    <span className={styles.metricIcon}>
                      <ShoppingCartOutlined aria-hidden="true" />
                    </span>
                    {t('foundation.portalDashboard.totalOrders')}
                  </span>
                  <Link to={ordersLink} aria-label={t('foundation.portalDashboard.viewOrders')}>
                    <ArrowRightOutlined />
                  </Link>
                </div>

                <div className={styles.heroMetricLine}>
                  <strong className={styles.gxonHeroValue}>
                    {formatCount(value.displayedOrderTotal)}
                  </strong>
                  <PeriodChangeIcon
                    range={value.comparisonRangeLabel}
                    current={value.displayedOrderTotal}
                    previous={value.previousOrderTotal}
                  />
                </div>

                {value.shippedOrderRate != null && value.displayedOrderTotal != null ? (
                  <div className={styles.ordersProgressWrap}>
                    <div className={styles.ordersProgressHeader}>
                      <span>
                        {t('foundation.portalDashboard.fulfilledProgress', {
                          shipped: formatCount(value.shippedOrderCount),
                          total: formatCount(value.displayedOrderTotal),
                        })}
                      </span>
                      <strong>{value.shippedOrderRate}%</strong>
                    </div>
                    <div className={styles.ordersProgressTrack} aria-hidden="true">
                      <span
                        className={styles.ordersProgressFill}
                        style={{ width: `${value.shippedOrderRate}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className={styles.kpiHint}>
                    {t('foundation.portalDashboard.noOrderBreakdown')}
                  </p>
                )}
              </article>
            )}

            {value.canCatalog && (
              <article
                className={`${styles.gxonHeroCard} ${styles.heroCardListings}`}
                data-metric="catalog"
              >
                {featuredListingImage ? (
                  <div className={styles.listingHeroBackdrop} aria-hidden="true">
                    <img src={featuredListingImage} alt="" loading="lazy" />
                  </div>
                ) : null}

                <div className={styles.listingHeroContent}>
                  <div className={styles.gxonHeroHeader}>
                    <span className={styles.metricTitle}>
                      <span className={styles.metricIcon}>
                        <ShopOutlined aria-hidden="true" />
                      </span>
                      {t('foundation.portalDashboard.totalListings')}
                    </span>
                  </div>

                  <div>
                    <div className={styles.heroMetricLine}>
                      <strong className={styles.gxonHeroValue}>
                        {formatCount(value.listingTotal)}
                      </strong>
                    </div>
                    {approvedShare != null ? (
                      <p className={styles.kpiHint}>
                        {t('foundation.portalDashboard.approvedShare')}: <b>{approvedShare}%</b> ·{' '}
                        {t('foundation.portalDashboard.listingsWithoutPsd')}:{' '}
                        <b>{formatCount(value.listingSummary?.noPsdCount)}</b>
                      </p>
                    ) : null}
                  </div>

                  <div className={styles.listingHeroFooter}>
                    <Link to={listingsLink} className={styles.listingViewAllBtn}>
                      {t('foundation.portalDashboard.viewAllListings')}
                    </Link>
                  </div>
                </div>
              </article>
            )}
          </section>

          {/* Row 2: Summary Dual-Line Chart (7fr) + Sales by Channel Donut (5fr) */}
          {value.canFinanceData && (
            <div className={styles.gxonChartsRow}>
              <section
                aria-label={t('foundation.portalDashboard.summary')}
                className={styles.chartColLine}
              >
                <SectionCard
                  title={t('foundation.portalDashboard.summary')}
                  className={styles.dashboardEqualHeightCard}
                  extra={
                    value.canReports ? (
                      <Button
                        size="small"
                        icon={<DownloadOutlined aria-hidden="true" />}
                        loading={value.exportCsv.isPending}
                        onClick={() => value.exportCsv.mutate()}
                      >
                        {t('foundation.portalDashboard.downloadReport')}
                      </Button>
                    ) : null
                  }
                >
                  <p className={styles.cardSubtitle}>
                    {t('foundation.portalDashboard.summarySubtitle')} ({value.trendCurrency})
                  </p>
                  {value.timelinePoints.length > 0 ? (
                    <SummaryLineChart
                      points={value.timelinePoints}
                      currency={value.trendCurrency}
                    />
                  ) : (
                    <p className={styles.dashboardEmpty}>
                      {t('foundation.portalDashboard.noData')}
                    </p>
                  )}
                </SectionCard>
              </section>

              <ChannelCharts
                charts={value.channelCharts}
                previousCharts={value.previousChannelCharts}
                comparisonRange={value.comparisonRangeLabel}
                financeLoading={value.financeLoading}
                adsLoading={value.adsLoading}
                canReports={value.canReports}
              />
            </div>
          )}

          {/* Row 3: Recent Orders Table */}
          {value.canOrders && (
            <RecentOrdersTable
              loading={value.recentOrdersLoading}
              unavailable={value.recentOrdersUnavailable}
              periodKey={JSON.stringify([dateFromIso, dateToIso, salesChannelCode])}
              rows={value.filteredRecentOrders}
              searchQuery={value.searchQuery}
              onSearchChange={handle.setSearchQuery}
              statusFilter={value.selectedStatus}
              onStatusChange={handle.setSelectedStatus}
              onViewOrder={handleViewOrder}
              onExportCsv={() => value.exportOrdersCsv.mutate()}
              exportLoading={value.exportOrdersCsv.isPending}
            />
          )}
        </div>

        {/* Right Aside Unified Panel (~28%) */}
        {value.canFinanceData && (
          <aside
            className={styles.dashboardAside}
            aria-label={t('foundation.portalDashboard.salesActivity')}
          >
            <MonthlyTargetCard
              dateFrom={dates && dateFromIso}
              dateTo={dates && dateToIso}
              dateRangeLabel={dates ? value.dateRangeLabel : undefined}
              timeZone={timeZone}
            />
            <TopSellersRanking
              sellers={value.topSellers}
              allSellers={value.allSellers}
              comparisonRange={value.comparisonRangeLabel}
            />
          </aside>
        )}
      </div>
    </div>
  )
}
