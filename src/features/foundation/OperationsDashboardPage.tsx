import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import {
  ApartmentOutlined,
  ArrowRightOutlined,
  BarChartOutlined,
  BuildOutlined,
  CheckCircleOutlined,
  CloudSyncOutlined,
  PlusOutlined,
  ReloadOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { Button, Segmented, Typography } from 'antd'
import dayjs, { type Dayjs } from 'dayjs'

import { workspaceRouteLinks } from '@/app/router/workspaceRoutes'
import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import { DateRangePicker, FeedbackAlert, getDateRangePreset, SectionCard } from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { WeeklyChange, WeeklyComparisonBars } from './DashboardWeeklyChange'
import { SummaryLineChart } from './OperationsDashboardCharts'
import { ChannelCharts, RevenueProfitTable } from './OperationsDashboardFinancePanels'
import { RecentOrdersTable, TopSellersRanking } from './OperationsDashboardLists'
import { useOperationsDashboard } from './useOperationsDashboard'

export function OperationsDashboardPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const operationalHealthRef = useRef<HTMLDivElement>(null)
  const [loadOperationalHealth, setLoadOperationalHealth] = useState(
    () => typeof IntersectionObserver === 'undefined',
  )
  const [dates, setDates] = useState<[Dayjs, Dayjs]>(() => getDateRangePreset(7))
  const [summaryExpanded, setSummaryExpanded] = useState(false)
  const [salesChannelCode, setSalesChannelCode] = useState<'ALL' | 'AMAZON' | 'ETSY'>('ALL')
  const { value, handle } = useOperationsDashboard(
    dates[0].toISOString(),
    dates[1].toISOString(),
    loadOperationalHealth,
    salesChannelCode === 'ALL' ? undefined : salesChannelCode,
  )

  useEffect(() => {
    if (loadOperationalHealth || !operationalHealthRef.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setLoadOperationalHealth(true)
      observer.disconnect()
    })
    observer.observe(operationalHealthRef.current)
    return () => observer.disconnect()
  }, [loadOperationalHealth])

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

  const handleViewOrder = (orderId?: string) => {
    navigate(orderId ? `/portal/orders?search=${encodeURIComponent(orderId)}` : '/portal/orders')
  }

  return (
    <div className={styles.gxonDashboard}>
      {/* Header */}
      <header className={styles.gxonHeader}>
        <div className={styles.gxonHeaderLeft}>
          <Typography.Title level={2}>
            {t('foundation.portalDashboard.dashboard', { defaultValue: 'Dashboard' })}
          </Typography.Title>
          <Typography.Text type="secondary">{value.dateRangeLabel}</Typography.Text>
          {value.previousPeriodLabel ? (
            <span className={styles.comparisonPeriod}>
              {t('foundation.portalDashboard.comparisonPeriod', {
                range: value.previousPeriodLabel,
              })}
            </span>
          ) : null}
        </div>
        <div className={styles.gxonHeaderRight}>
          <DateRangePicker
            aria-label={t('foundation.portalDashboard.dateRange')}
            style={{ width: 280 }}
            value={{ dateFrom: dates[0].toISOString(), dateTo: dates[1].toISOString() }}
            onChange={(next) => {
              if (next.dateFrom && next.dateTo) setDates([dayjs(next.dateFrom), dayjs(next.dateTo)])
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
            onChange={(value) => setSalesChannelCode(value as 'ALL' | 'AMAZON' | 'ETSY')}
          />
          <Button
            type="primary"
            icon={<PlusOutlined />}
            style={{ background: '#ff7a1a', borderColor: '#ff7a1a' }}
            onClick={handleAddProduct}
          >
            {t('foundation.portalDashboard.addProduct', { defaultValue: 'Add Product' })}
          </Button>
          <Button
            icon={<ReloadOutlined />}
            onClick={handle.refetch}
            title={t('common.refresh', { defaultValue: 'Refresh' })}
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

      {/* 4 Hero KPI Cards */}
      <section className={styles.gxonHeroCards}>
        <article className={styles.gxonHeroCard} data-metric="orders">
          <div className={styles.gxonHeroHeader}>
            <span className={styles.metricTitle}>
              <span className={styles.metricIcon}>
                <ShoppingCartOutlined aria-hidden="true" />
              </span>
              {t('foundation.portalDashboard.totalOrders')}
            </span>
            <Link
              to={workspaceRouteLinks.orders}
              aria-label={t('foundation.portalDashboard.viewOrders')}
            >
              <ArrowRightOutlined />
            </Link>
          </div>
          <div className={styles.heroMetricLine}>
            <strong className={styles.gxonHeroValue}>
              {formatCount(value.displayedOrderTotal)}
            </strong>
            <WeeklyChange current={value.displayedOrderTotal} previous={value.previousOrderTotal} />
          </div>
          <WeeklyComparisonBars
            current={value.displayedOrderTotal}
            previous={value.previousOrderTotal}
          />
          {value.orderStatus.length > 0 ? (
            <dl className={styles.kpiDetails}>
              {value.orderStatus.map(({ label, value: count, previousValue }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className={styles.kpiComparisonValue}>
                    {formatCount(count)}
                    <WeeklyChange current={count} previous={previousValue} compact neutral />
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={styles.kpiHint}>{t('foundation.portalDashboard.noOrderBreakdown')}</p>
          )}
        </article>

        {/* Card 2: Summary */}
        <div className={styles.summaryHeroSlot}>
          <article
            data-metric="summary"
            className={`${styles.gxonHeroCard} ${
              summaryExpanded ? styles.gxonHeroCardSummaryExpanded : ''
            }`}
          >
            <div className={styles.gxonHeroHeader}>
              <span className={styles.metricTitle}>
                <span className={styles.metricIcon}>
                  <BarChartOutlined aria-hidden="true" />
                </span>
                {t('foundation.portalDashboard.summary')}
              </span>
              <span className={styles.summaryCurrency}>{value.trendCurrency}</span>
            </div>
            <div className={styles.summaryHeaderLegend} aria-hidden="true">
              <span>
                <i className={styles.summaryLegendRevenue} />
                {t('foundation.portalDashboard.revenue')}
              </span>
              {value.timelinePoints.some((point) => point.previousRevenue != null) ? (
                <span>
                  <i className={styles.summaryLegendPrevious} />
                  {t('foundation.portalDashboard.previousRevenue')}
                </span>
              ) : null}
              <span>
                <i className={styles.summaryLegendNetCashFlow} />
                {t('foundation.portalDashboard.grossProfit')}
              </span>
            </div>

            <dl className={styles.summaryComparisons}>
              <div>
                <dt>{t('foundation.portalDashboard.revenue')}</dt>
                <dd>
                  <WeeklyChange
                    current={value.summaryComparison.revenue}
                    previous={value.summaryComparison.previousRevenue}
                    currency={value.summaryComparison.currency ?? undefined}
                    compact
                  />
                </dd>
              </div>
              <div>
                <dt>{t('foundation.portalDashboard.grossProfit')}</dt>
                <dd>
                  <WeeklyChange
                    current={value.summaryComparison.grossProfit}
                    previous={value.summaryComparison.previousGrossProfit}
                    currency={value.summaryComparison.currency ?? undefined}
                    compact
                  />
                </dd>
              </div>
            </dl>
            <div className={`${styles.gxonHeroSparkline} ${styles.summaryHeroSparkline}`}>
              <SummaryLineChart
                points={value.timelinePoints}
                currency={value.trendCurrency}
                compact
                onExpandedChange={setSummaryExpanded}
              />
            </div>
          </article>
        </div>

        <article className={styles.gxonHeroCard} data-metric="customers">
          <div className={styles.gxonHeroHeader}>
            <span className={styles.metricTitle}>
              <span className={styles.metricIcon}>
                <UserAddOutlined aria-hidden="true" />
              </span>
              {t('foundation.portalDashboard.newCustomers')}
            </span>
            <Link to="/portal/customers" aria-label={t('foundation.portalDashboard.viewCustomers')}>
              <ArrowRightOutlined />
            </Link>
          </div>
          <div className={styles.heroMetricLine}>
            <strong className={styles.gxonHeroValue}>
              {formatCount(value.buyerInsights?.newBuyerCount)}
            </strong>
            <WeeklyChange
              current={value.buyerInsights?.newBuyerCount}
              previous={value.previousBuyers?.newBuyerCount}
            />
          </div>
          <WeeklyComparisonBars
            current={value.buyerInsights?.newBuyerCount}
            previous={value.previousBuyers?.newBuyerCount}
          />
          <dl className={styles.kpiDetails}>
            <div>
              <dt>{t('foundation.portalDashboard.returningBuyers')}</dt>
              <dd className={styles.kpiComparisonValue}>
                {formatCount(value.buyerInsights?.returningBuyerCount)}
                <WeeklyChange
                  current={value.buyerInsights?.returningBuyerCount}
                  previous={value.previousBuyers?.returningBuyerCount}
                  compact
                />
              </dd>
            </div>
            <div>
              <dt>{t('foundation.portalDashboard.unidentifiedOrders')}</dt>
              <dd className={styles.kpiComparisonValue}>
                {formatCount(value.buyerInsights?.unidentifiedOrderCount)}
                <WeeklyChange
                  neutral
                  current={value.buyerInsights?.unidentifiedOrderCount}
                  previous={value.previousBuyers?.unidentifiedOrderCount}
                  compact
                />
              </dd>
            </div>
          </dl>
        </article>

        <article className={styles.gxonHeroCard} data-metric="catalog">
          <div className={styles.gxonHeroHeader}>
            <span className={styles.metricTitle}>
              <span className={styles.metricIcon}>
                <ShopOutlined aria-hidden="true" />
              </span>
              {t('foundation.portalDashboard.totalListings')}
            </span>
            <Link to="/portal/catalog" aria-label={t('foundation.portalDashboard.viewListings')}>
              <ArrowRightOutlined />
            </Link>
          </div>
          <div className={styles.heroMetricLine}>
            <strong className={styles.gxonHeroValue}>{formatCount(value.listingTotal)}</strong>
            <span
              className={styles.weeklyUnavailable}
              title={t('foundation.portalDashboard.catalogNoWeeklyHistory')}
            >
              {t('foundation.portalDashboard.catalogCurrentSnapshot')}
            </span>
          </div>
          {approvedShare != null ? (
            <div className={styles.catalogApproval}>
              <span>{t('foundation.portalDashboard.approvedShare')}</span>
              <progress
                aria-label={t('foundation.portalDashboard.approvedShare')}
                value={approvedShare}
                max={100}
              />
              <strong>{approvedShare}%</strong>
            </div>
          ) : null}
          <div className={styles.listingKpiDetails}>
            <dl className={styles.kpiDetails}>
              <div>
                <dt>{t('foundation.portalDashboard.approvedListings')}</dt>
                <dd>{formatCount(value.listingSummary?.approvedCount)}</dd>
              </div>
              <div>
                <dt>{t('foundation.portalDashboard.listingsWithoutPsd')}</dt>
                <dd>{formatCount(value.listingSummary?.noPsdCount)}</dd>
              </div>
            </dl>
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
        </article>
      </section>

      <div className={styles.gxonChartsRow}>
        <ChannelCharts
          charts={value.channelCharts}
          previousCharts={value.previousChannelCharts}
          financeLoading={value.financeLoading}
          adsLoading={value.adsLoading}
        />
        <RevenueProfitTable rows={value.cashFlowRows} loading={value.financeLoading} />
      </div>

      <section
        className={styles.gxonMainGrid}
        aria-label={t('foundation.portalDashboard.salesActivity')}
      >
        <RecentOrdersTable
          rows={value.filteredRecentOrders}
          searchQuery={value.searchQuery}
          onSearchChange={handle.setSearchQuery}
          statusFilter={value.selectedStatus}
          onStatusChange={handle.setSelectedStatus}
          onViewOrder={handleViewOrder}
        />
        <SectionCard
          title={t('foundation.portalDashboard.topSellers')}
          className={styles.sellerRankingCard}
          extra={
            value.canReports ? (
              <Link to="/portal/reports">{t('foundation.portalDashboard.viewReports')}</Link>
            ) : undefined
          }
        >
          <TopSellersRanking sellers={value.topSellers} />
        </SectionCard>
      </section>

      {/* Operational Health (Placed below main grid for visual hierarchy) */}
      {/* Operational Health (Diagnostics Cards Grid) */}
      {value.canReports ? (
        <div ref={operationalHealthRef}>
          <SectionCard
            title={t('foundation.portalDashboard.operationalHealth')}
            extra={
              <div className={styles.healthStatusHeaderExtra}>
                {value.operationalIssues.length > 0 || value.vendorFailures.length > 0 ? (
                  <span className={styles.healthStatusBadgeWarning}>
                    <span className={styles.statusDotWarning} />
                    {t('foundation.portalDashboard.tasksNeedAttention', {
                      count:
                        value.operationalIssues.reduce((s, i) => s + i.count, 0) +
                        value.vendorFailures.reduce((s, v) => s + v.failedCount, 0),
                      defaultValue: `${
                        value.operationalIssues.reduce((s, i) => s + i.count, 0) +
                        value.vendorFailures.reduce((s, v) => s + v.failedCount, 0)
                      } tasks need attention`,
                    })}
                  </span>
                ) : (
                  <span className={styles.healthStatusBadgeSuccess}>
                    <span className={styles.statusDotSuccess} />
                    {t('foundation.portalDashboard.systemStable', {
                      defaultValue: 'System stable',
                    })}
                  </span>
                )}
              </div>
            }
          >
            {(() => {
              const mappingIssue = value.operationalIssues.find((i) => i.key === 'mapping')
              const productionIssue = value.operationalIssues.find((i) => i.key === 'production')
              const otherIssues = value.operationalIssues.filter(
                (i) => i.key !== 'mapping' && i.key !== 'production',
              )
              const totalVendorFailures = value.vendorFailures.reduce(
                (sum, v) => sum + (v.failedCount || 0),
                0,
              )

              return (
                <div className={styles.operationalDiagnosticsWrap}>
                  <div className={styles.diagnosticsGrid}>
                    {/* Card 1: Needs Mapping */}
                    <article className={`${styles.diagnosticCard} ${styles.diagnosticCard_amber}`}>
                      <div className={styles.diagCardHeader}>
                        <div className={`${styles.diagIconWrap} ${styles.diagIconWrap_amber}`}>
                          <ApartmentOutlined />
                        </div>
                        {(mappingIssue?.count ?? 0) > 0 ? (
                          <span className={styles.diagTagWarning}>
                            {t('foundation.portalDashboard.needsAction', {
                              defaultValue: 'Action required',
                            })}
                          </span>
                        ) : (
                          <span className={styles.diagTagSuccess}>
                            {t('foundation.portalDashboard.good', { defaultValue: 'Good' })}
                          </span>
                        )}
                      </div>
                      <div className={styles.diagCardBody}>
                        <strong className={styles.diagCardValue}>{mappingIssue?.count ?? 0}</strong>
                        <span className={styles.diagCardTitle}>
                          {t('foundation.portalDashboard.needsMapping')}
                        </span>
                        <p className={styles.diagCardDesc}>
                          {(mappingIssue?.count ?? 0) > 0
                            ? t('foundation.portalDashboard.needsMappingDesc', {
                                defaultValue: 'New orders awaiting SKU mapping rules',
                              })
                            : t('foundation.portalDashboard.mappingCompleteDesc', {
                                defaultValue: 'All orders mapped',
                              })}
                        </p>
                      </div>
                      <Link
                        className={styles.diagCardLink}
                        to={mappingIssue?.href || '/portal/mapping'}
                      >
                        <span>
                          {t('foundation.portalDashboard.configureMapping', {
                            defaultValue: 'Configure mapping',
                          })}
                        </span>
                      </Link>
                    </article>

                    {/* Card 2: Needs Production */}
                    <article className={`${styles.diagnosticCard} ${styles.diagnosticCard_blue}`}>
                      <div className={styles.diagCardHeader}>
                        <div className={`${styles.diagIconWrap} ${styles.diagIconWrap_blue}`}>
                          <BuildOutlined />
                        </div>
                        {(productionIssue?.count ?? 0) > 0 ? (
                          <span className={styles.diagTagInfo}>
                            {t('foundation.portalDashboard.waitingProduction', {
                              defaultValue: 'Awaiting production',
                            })}
                          </span>
                        ) : (
                          <span className={styles.diagTagSuccess}>
                            {t('foundation.portalDashboard.good', { defaultValue: 'Good' })}
                          </span>
                        )}
                      </div>
                      <div className={styles.diagCardBody}>
                        <strong className={styles.diagCardValue}>
                          {productionIssue?.count ?? 0}
                        </strong>
                        <span className={styles.diagCardTitle}>
                          {t('foundation.portalDashboard.needsProduction')}
                        </span>
                        <p className={styles.diagCardDesc}>
                          {(productionIssue?.count ?? 0) > 0
                            ? t('foundation.portalDashboard.needsProductionDesc', {
                                defaultValue: 'Ready for print workshop & processing',
                              })
                            : t('foundation.portalDashboard.noPendingProductionDesc', {
                                defaultValue: 'No orders awaiting production approval',
                              })}
                        </p>
                      </div>
                      <Link
                        className={styles.diagCardLink}
                        to={productionIssue?.href || '/portal/production'}
                      >
                        <span>
                          {t('foundation.portalDashboard.openProduction', {
                            defaultValue: 'Open production',
                          })}
                        </span>
                      </Link>
                    </article>

                    {/* Card 3: Vendor Health */}
                    <article
                      className={`${styles.diagnosticCard} ${
                        totalVendorFailures > 0
                          ? styles.diagnosticCard_red
                          : styles.diagnosticCard_green
                      }`}
                    >
                      <div className={styles.diagCardHeader}>
                        <div
                          className={`${styles.diagIconWrap} ${
                            totalVendorFailures > 0
                              ? styles.diagIconWrap_red
                              : styles.diagIconWrap_green
                          }`}
                        >
                          {totalVendorFailures > 0 ? <ShopOutlined /> : <CheckCircleOutlined />}
                        </div>
                        {totalVendorFailures > 0 ? (
                          <span className={styles.diagTagCritical}>
                            {t('foundation.portalDashboard.vendorErrors', {
                              count: totalVendorFailures,
                              defaultValue: `${totalVendorFailures} errors`,
                            })}
                          </span>
                        ) : (
                          <span className={styles.diagTagSuccess}>100% OK</span>
                        )}
                      </div>
                      <div className={styles.diagCardBody}>
                        <strong
                          className={
                            totalVendorFailures > 0
                              ? styles.diagCardValueCritical
                              : styles.diagCardValueSuccess
                          }
                        >
                          {totalVendorFailures > 0
                            ? t('foundation.portalDashboard.vendorErrors', {
                                count: totalVendorFailures,
                                defaultValue: `${totalVendorFailures} errors`,
                              })
                            : '100%'}
                        </strong>
                        <span className={styles.diagCardTitle}>
                          {t('foundation.portalDashboard.vendorHealth')}
                        </span>
                        <p className={styles.diagCardDesc}>
                          {totalVendorFailures > 0
                            ? value.vendorFailures
                                .map(
                                  (v) =>
                                    `${v.vendorName || v.vendorCode || t('common.unknown')}: ${v.failedCount}`,
                                )
                                .join(', ')
                            : t('foundation.portalDashboard.noVendorFailures')}
                        </p>
                      </div>
                      <Link
                        className={styles.diagCardLink}
                        to={workspaceRouteLinks.vendorSubmissions}
                      >
                        <span>
                          {t('foundation.portalDashboard.checkVendors', {
                            defaultValue: 'Check vendors',
                          })}
                        </span>
                      </Link>
                    </article>

                    {/* Card 4: Import & Sync Health */}
                    <article className={`${styles.diagnosticCard} ${styles.diagnosticCard_purple}`}>
                      <div className={styles.diagCardHeader}>
                        <div className={`${styles.diagIconWrap} ${styles.diagIconWrap_purple}`}>
                          <CloudSyncOutlined />
                        </div>
                        <span className={styles.diagTagSuccess}>
                          {t('foundation.portalDashboard.connectedGood', {
                            defaultValue: 'Connected',
                          })}
                        </span>
                      </div>
                      <div className={styles.diagCardBody}>
                        <strong className={styles.diagCardValueSuccess}>
                          {t('foundation.portalDashboard.sync', { defaultValue: 'Sync' })}
                        </strong>
                        <span className={styles.diagCardTitle}>
                          {t('foundation.portalDashboard.integrationAndData', {
                            defaultValue: 'Integrations & Data',
                          })}
                        </span>
                        <p className={styles.diagCardDesc}>
                          {t('foundation.portalDashboard.integrationDesc', {
                            defaultValue: 'Sales channels, payment gateways & listings operational',
                          })}
                        </p>
                      </div>
                      <Link
                        className={styles.importHealthLink}
                        to={workspaceRouteLinks.integrations}
                      >
                        {t('foundation.portalDashboard.viewImportHealth')}
                      </Link>
                    </article>
                  </div>

                  {otherIssues.length > 0 ? (
                    <div className={styles.otherIssuesSubBar}>
                      <span className={styles.otherIssuesLabel}>
                        {t('foundation.portalDashboard.otherIssuesLabel', {
                          defaultValue: 'Other pending tasks:',
                        })}
                      </span>
                      <div className={styles.otherIssuesList}>
                        {otherIssues.map((issue) => (
                          <Link key={issue.key} className={styles.operationalIssue} to={issue.href}>
                            <span>{t(`foundation.portalDashboard.${issue.labelKey}`)}</span>
                            <strong>{issue.count}</strong>
                          </Link>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })()}
          </SectionCard>
        </div>
      ) : null}
    </div>
  )
}
