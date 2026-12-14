import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRightOutlined,
  DollarOutlined,
  DownloadOutlined,
  PlusOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
} from '@ant-design/icons'
import { Button, Segmented, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'

import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import { DateRangePicker, FeedbackAlert, getDateRangePreset, SectionCard } from '@/shared/ui'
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
} from './operationsDashboardFormatters'
import { useOperationsDashboard } from './useOperationsDashboard'

export function OperationsDashboardPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [dates, setDates] = useState<[Dayjs, Dayjs]>(() => getDateRangePreset(7))
  const [salesChannelCode, setSalesChannelCode] = useState<DashboardChannelFilter>('ALL')

  const dateFromIso = dates[0].toISOString()
  const dateToIso = dates[1].toISOString()
  const { value, handle } = useOperationsDashboard(
    dateFromIso,
    dateToIso,
    salesChannelCode === 'ALL' ? undefined : salesChannelCode,
  )

  if (!value.canViewDashboard) {
    return <AccessDeniedResult />
  }

  const handleAddProduct = () => {
    navigate('/portal/catalog')
  }

  const numberFormat = new Intl.NumberFormat(i18n.language)
  const formatCount = (count: number | null | undefined) =>
    count == null ? '—' : numberFormat.format(count)

  const approvedShare =
    value.listingTotal && value.listingSummary
      ? Math.min(100, Math.round((value.listingSummary.approvedCount / value.listingTotal) * 100))
      : null

  const ordersLink = buildDashboardOrdersLink(salesChannelCode, dateFromIso, dateToIso)
  const listingsLink = buildDashboardListingsLink(salesChannelCode)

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
                style={{ width: 260 }}
                value={{ dateFrom: dateFromIso, dateTo: dateToIso }}
                onChange={(next) => {
                  if (next.dateFrom && next.dateTo) {
                    setDates([dayjs(next.dateFrom), dayjs(next.dateTo)])
                  }
                }}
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
              {value.canCatalog && (
                <Button type="primary" icon={<PlusOutlined />} onClick={handleAddProduct}>
                  {t('foundation.portalDashboard.addProduct')}
                </Button>
              )}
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
                <div className={styles.gxonHeroHeader}>
                  <span className={styles.metricTitle}>
                    <span className={styles.metricIcon}>
                      <ShopOutlined aria-hidden="true" />
                    </span>
                    {t('foundation.portalDashboard.totalListings')}
                  </span>
                  <Link to={listingsLink} aria-label={t('foundation.portalDashboard.viewListings')}>
                    <ArrowRightOutlined />
                  </Link>
                </div>

                <div className={styles.listingHeroBody}>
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
                  <div className={styles.gxonHeroThumbnails}>
                    {value.topListings
                      .filter((listing) => listing.productImageUrl)
                      .slice(0, 2)
                      .map((listing) => (
                        <div key={listing.id} className={styles.gxonThumb}>
                          <img src={listing.productImageUrl || undefined} alt="" loading="lazy" />
                        </div>
                      ))}
                  </div>
                </div>

                <div className={styles.listingHeroFooter}>
                  <Link to={listingsLink} className={styles.listingViewAllBtn}>
                    {t('foundation.portalDashboard.viewAllListings')}
                  </Link>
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

        {/* Right Aside Column (~28%) */}
        <aside
          className={styles.dashboardAside}
          aria-label={t('foundation.portalDashboard.salesActivity')}
        >
          <MonthlyTargetCard />
          {value.canFinanceData && (
            <TopSellersRanking
              sellers={value.topSellers}
              allSellers={value.allSellers}
              comparisonRange={value.comparisonRangeLabel}
            />
          )}
        </aside>
      </div>
    </div>
  )
}
