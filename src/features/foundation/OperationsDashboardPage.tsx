import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRightOutlined, ShopOutlined, ShoppingCartOutlined } from '@ant-design/icons'
import { Typography } from 'antd'

import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import {
  dateRangeToCalendarDays,
  resolveCalendarDateRange,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, FeedbackAlert, type DateRangeValue } from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import styles from './FoundationPage.module.scss'
import { DashboardCount, DashboardRetry, MetricSkeleton } from './DashboardMotion'
import { DashboardSummaryCard } from './DashboardSummaryCard'
import { ChannelCharts } from './OperationsDashboardFinancePanels'
import { DailySummaryTable, RecentOrdersTable, TopSellersRanking } from './OperationsDashboardLists'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import { MonthlyTargetCard } from './monthly-target/MonthlyTargetCard'
import {
  buildDashboardListingsLink,
  buildDashboardOrdersLink,
  getCurrentMonthMtdRange,
} from './operationsDashboardFormatters'
import { useOperationsDashboard } from './useOperationsDashboard'

export function OperationsDashboardPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [dates, setDates] = useState<DateRangeValue>()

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
    undefined,
    timeZone,
    !dates,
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

  const { period, overviewUpdating, recentUpdating, sectionFailed } = value
  const updating = overviewUpdating || recentUpdating
  const shownDays = dateRangeToCalendarDays(period, period.timeZone)
  const ordersLink = buildDashboardOrdersLink('ALL', shownDays.dateFrom, shownDays.dateTo)
  const listingsLink = buildDashboardListingsLink('ALL')
  const featuredListingImage = value.filteredRecentOrders.find(
    (row) => row.items[0]?.listing?.productImageUrl,
  )?.items[0]?.listing?.productImageUrl

  const handleViewOrder = (orderId?: string) => {
    navigate(
      orderId ? `/portal/orders?resourceId=${encodeURIComponent(orderId)}` : '/portal/orders',
    )
  }

  return (
    <div
      className={styles.gxonDashboard}
      key={value.targetFinance.scope}
      data-overview-updating={overviewUpdating}
      data-recent-updating={recentUpdating}
    >
      <WorkspaceRefresh queryKey={['foundation']} />
      {updating && <div className={styles.refreshLine} aria-hidden="true" />}

      <div className={styles.dashboardTwoCol}>
        {/* Left Main Column (~72%) */}
        <div className={styles.dashboardMainCol}>
          <header className={styles.gxonHeader}>
            <div className={styles.gxonHeaderLeft}>
              <Typography.Title level={2}>
                {t('foundation.portalDashboard.dashboard')}
              </Typography.Title>
              <Typography.Text type="secondary">
                {value.dateRangeLabel}
                {updating && (
                  <span role="status" className={styles.updatingLabel}>
                    {t('foundation.portalDashboard.updating')}
                  </span>
                )}
              </Typography.Text>
            </div>
            <div className={styles.gxonHeaderRight}>
              <DateRangePicker
                aria-label={t('foundation.portalDashboard.dateRange')}
                timeZone={timeZone}
                style={{ width: 260 }}
                value={calendarDays}
                onChange={(next) => setDates(dateRangeToCalendarDays(next, timeZone))}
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

          {/* Row 1: 3 Hero KPI Cards (Orders, Summary Trend, Active Listings) */}
          <section className={styles.gxonHeroCards}>
            {value.canOrders && (
              <article className={styles.gxonHeroCard} data-metric="orders">
                <div className={styles.gxonHeroHeader}>
                  <span className={styles.metricTitle}>
                    <span className={styles.metricIcon}>
                      <ShoppingCartOutlined aria-hidden="true" />
                    </span>
                    {t('foundation.portalDashboard.totalOrders')}
                  </span>
                  {value.canListOrders && (
                    <Link to={ordersLink} aria-label={t('foundation.portalDashboard.viewOrders')}>
                      <ArrowRightOutlined />
                    </Link>
                  )}
                </div>

                {value.overviewLoading ? (
                  <MetricSkeleton />
                ) : sectionFailed('orderSummary') ? (
                  <DashboardRetry retry={handle.retryOverview} />
                ) : (
                  <>
                    <div className={styles.heroMetricLine}>
                      <strong className={styles.gxonHeroValue}>
                        <DashboardCount
                          value={value.displayedOrderTotal}
                          format={(n) => formatCount(Math.round(n))}
                        />
                      </strong>
                      {value.previousOrdersFailed && (
                        <DashboardRetry retry={handle.retryOverview} />
                      )}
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
                            style={{ transform: `scaleX(${value.shippedOrderRate / 100})` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className={styles.kpiHint}>
                        {t('foundation.portalDashboard.noOrderBreakdown')}
                      </p>
                    )}
                  </>
                )}
              </article>
            )}

            {value.canFinanceData && (
              <DashboardSummaryCard
                points={value.timelinePoints}
                currency={value.trendCurrency}
                period={value.dateRangeLabel}
                loading={value.financeLoading}
                retry={sectionFailed('dailyProfit') ? handle.retryOverview : undefined}
              />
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

                  {value.overviewLoading ? (
                    <MetricSkeleton />
                  ) : sectionFailed('listingSummary') ? (
                    <DashboardRetry retry={handle.retryOverview} />
                  ) : (
                    <div>
                      <div className={styles.heroMetricLine}>
                        <strong className={styles.gxonHeroValue}>
                          <DashboardCount
                            value={value.listingTotal}
                            format={(n) => formatCount(Math.round(n))}
                          />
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
                  )}

                  <div className={styles.listingHeroFooter}>
                    {value.canViewListings && (
                      <Link to={listingsLink} className={styles.listingViewAllBtn}>
                        {t('foundation.portalDashboard.viewAllListings')}
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            )}
          </section>

          {/* Row 2: Daily Summary + Revenue by Channel */}
          {value.canFinanceData && (
            <div className={styles.gxonChartsRow}>
              <section
                aria-label={t('foundation.portalDashboard.dailySummary')}
                className={styles.chartColLine}
              >
                <DailySummaryTable
                  rows={value.dailySummaryRows}
                  loading={value.financeLoading}
                  retry={sectionFailed('dailyProfit') ? handle.retryOverview : undefined}
                  periodKey={JSON.stringify([period.dateFrom, period.dateTo, period.timeZone])}
                  onExportCsv={value.canExportReport ? () => value.exportCsv.mutate() : undefined}
                  exportLoading={value.exportCsv.isPending}
                />
              </section>

              <ChannelCharts
                charts={value.channelCharts}
                previousCharts={value.previousChannelCharts}
                comparisonRange={value.comparisonRangeLabel}
                financeLoading={value.financeLoading}
                retry={sectionFailed('dailyProfit') ? handle.retryOverview : undefined}
                canReports={value.canOpenReports}
              />
            </div>
          )}

          {/* Row 3: Recent Orders Table */}
          {value.canListOrders && (
            <RecentOrdersTable
              loading={value.recentOrdersLoading}
              retry={value.recentOrdersUnavailable ? handle.retryRecent : undefined}
              periodKey={JSON.stringify([dateFromIso, dateToIso])}
              rows={value.filteredRecentOrders}
              searchQuery={value.searchQuery}
              onSearchChange={handle.setSearchQuery}
              statusFilter={value.selectedStatus}
              onStatusChange={handle.setSelectedStatus}
              onViewOrder={handleViewOrder}
              onExportCsv={value.canExportOrders ? () => value.exportOrdersCsv.mutate() : undefined}
              exportLoading={value.exportOrdersCsv.isPending}
            />
          )}
        </div>

        {/* Right Aside Unified Panel (~28%) */}
        {(value.canReadTarget || value.canRank) && (
          <aside
            className={styles.dashboardAside}
            aria-label={t('foundation.portalDashboard.salesActivity')}
          >
            {value.canReadTarget && (
              <MonthlyTargetCard
                finance={value.targetFinance}
                retry={handle.retryOverview}
                updating={overviewUpdating}
                dateFrom={period.monthToDate ? undefined : period.dateFrom}
                dateTo={period.monthToDate ? undefined : period.dateTo}
                dateRangeLabel={!period.monthToDate ? value.dateRangeLabel : undefined}
                timeZone={period.timeZone}
              />
            )}
            {value.canRank && (
              <TopSellersRanking
                sellers={value.topSellers}
                loading={value.financeLoading}
                retry={sectionFailed('sellerRanking') ? handle.retryOverview : undefined}
                allSellers={value.allSellers}
                comparisonRange={value.comparisonRangeLabel}
              />
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
