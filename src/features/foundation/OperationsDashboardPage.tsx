import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRightOutlined,
  BarChartOutlined,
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
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import styles from './FoundationPage.module.scss'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import { SummaryLineChart } from './OperationsDashboardCharts'
import { ChannelCharts, RevenueProfitTable } from './OperationsDashboardFinancePanels'
import { RecentOrdersTable, TopSellersRanking } from './OperationsDashboardLists'
import { useOperationsDashboard } from './useOperationsDashboard'

export function OperationsDashboardPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [dates, setDates] = useState<[Dayjs, Dayjs]>(() => getDateRangePreset(7))
  const [summaryExpanded, setSummaryExpanded] = useState(false)
  const [salesChannelCode, setSalesChannelCode] = useState<'ALL' | 'AMAZON' | 'ETSY'>('ALL')
  const { value, handle } = useOperationsDashboard(
    dates[0].toISOString(),
    dates[1].toISOString(),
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

  const handleViewOrder = (orderId?: string) => {
    navigate(orderId ? `/portal/orders?search=${encodeURIComponent(orderId)}` : '/portal/orders')
  }

  return (
    <div className={styles.gxonDashboard}>
      <WorkspaceRefresh queryKey={['foundation']} />
      {/* Header */}
      <header className={styles.gxonHeader}>
        <div className={styles.gxonHeaderLeft}>
          <Typography.Title level={2}>
            {t('foundation.portalDashboard.dashboard', { defaultValue: 'Dashboard' })}
          </Typography.Title>
          <Typography.Text type="secondary">{value.dateRangeLabel}</Typography.Text>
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
            <PeriodChangeIcon
              range={value.comparisonRangeLabel}
              current={value.displayedOrderTotal}
              previous={value.previousOrderTotal}
            />
          </div>
          {value.orderStatus.length > 0 ? (
            <dl className={styles.kpiDetails}>
              {value.orderStatus.map(({ label, value: count, previousValue }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className={styles.kpiComparisonValue}>
                    {formatCount(count)}
                    <PeriodChangeIcon
                      range={value.comparisonRangeLabel}
                      current={count}
                      previous={previousValue}
                      neutral
                    />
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
            <dl className={styles.summaryComparisons}>
              <div>
                <dt>
                  <i className={styles.summaryLegendRevenue} />
                  {t('foundation.portalDashboard.revenue')}
                </dt>
                <dd>
                  <PeriodChangeIcon
                    range={value.comparisonRangeLabel}
                    current={value.summaryComparison.revenue}
                    previous={value.summaryComparison.previousRevenue}
                    currency={value.summaryComparison.currency ?? undefined}
                  />
                </dd>
              </div>
              <div>
                <dt>
                  <i className={styles.summaryLegendNetCashFlow} />
                  {t('foundation.portalDashboard.grossProfit')}
                </dt>
                <dd>
                  <PeriodChangeIcon
                    range={value.comparisonRangeLabel}
                    current={value.summaryComparison.grossProfit}
                    previous={value.summaryComparison.previousGrossProfit}
                    currency={value.summaryComparison.currency ?? undefined}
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
            <PeriodChangeIcon
              range={value.comparisonRangeLabel}
              current={value.buyerInsights?.newBuyerCount}
              previous={value.previousBuyers?.newBuyerCount}
            />
          </div>
          <dl className={styles.kpiDetails}>
            <div>
              <dt>{t('foundation.portalDashboard.returningBuyers')}</dt>
              <dd className={styles.kpiComparisonValue}>
                {formatCount(value.buyerInsights?.returningBuyerCount)}
                <PeriodChangeIcon
                  range={value.comparisonRangeLabel}
                  current={value.buyerInsights?.returningBuyerCount}
                  previous={value.previousBuyers?.returningBuyerCount}
                />
              </dd>
            </div>
            <div>
              <dt>{t('foundation.portalDashboard.unidentifiedOrders')}</dt>
              <dd className={styles.kpiComparisonValue}>
                {formatCount(value.buyerInsights?.unidentifiedOrderCount)}
                <PeriodChangeIcon
                  range={value.comparisonRangeLabel}
                  neutral
                  current={value.buyerInsights?.unidentifiedOrderCount}
                  previous={value.previousBuyers?.unidentifiedOrderCount}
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
          comparisonRange={value.comparisonRangeLabel}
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
          <TopSellersRanking
            sellers={value.topSellers}
            comparisonRange={value.comparisonRangeLabel}
          />
        </SectionCard>
      </section>
    </div>
  )
}
