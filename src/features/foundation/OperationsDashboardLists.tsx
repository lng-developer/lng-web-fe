import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadOutlined, EyeOutlined, ShoppingOutlined, TrophyFilled } from '@ant-design/icons'
import { Button, Select, Tooltip, type TableColumnsType } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { type OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { formatOrderStatusLabel, orderStatusTone } from '@/features/portal/orders'
import {
  CopyableOrderId,
  EmployeeAvatar,
  FilterBar,
  FormattedDateTime,
  PopupModal,
  SearchInput,
  SectionCard,
  StatusTag,
} from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { DashboardRetry, Placeholder, TableSkeleton } from './DashboardMotion'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import type { DailySummaryRow } from './operationsDashboardFinance'
import { formatCurrency, formatDashboardDateKey, money } from './operationsDashboardFormatters'
import { type TopSeller } from './useOperationsDashboard'

const RECENT_ORDER_STATUS_OPTIONS = [
  'IMPORTED',
  'ON_HOLD',
  'PROCESSING',
  'PARTIALLY_SHIPPED',
  'SHIPPED',
  'CANCELLED',
  'REFUNDED',
] as const

export function TopSellersRanking({
  sellers,
  allSellers,
  loading,
  retry,
  comparisonRange,
}: {
  sellers: TopSeller[]
  allSellers?: TopSeller[]
  loading?: boolean
  retry?: () => void
  comparisonRange?: string
}) {
  const { t } = useTranslation()
  const [modalOpen, setModalOpen] = useState(false)
  const fullList = allSellers && allSellers.length > 0 ? allSellers : sellers

  const trophyLabels = [
    t('foundation.portalDashboard.sellerTrophyDiamond'),
    t('foundation.portalDashboard.sellerTrophyGold'),
    t('foundation.portalDashboard.sellerTrophySilver'),
    t('foundation.portalDashboard.sellerTrophyBronze'),
  ]

  const title = t('foundation.portalDashboard.topSellers')
  const highestRevenue = new Map<string | null, number>()
  for (const seller of sellers) {
    highestRevenue.set(
      seller.currency,
      Math.max(highestRevenue.get(seller.currency) ?? 1, seller.revenueAmount),
    )
  }

  return (
    <>
      <section aria-label={title} className={styles.asidePanelSection}>
        <div className={styles.asidePanelHeader}>
          <h2 className={styles.asidePanelTitle}>{title}</h2>
          {!retry && fullList.length > 0 ? (
            <Button size="small" onClick={() => setModalOpen(true)}>
              {t('foundation.portalDashboard.viewAll')}
            </Button>
          ) : null}
        </div>
        {loading ? (
          <ol aria-busy="true" className={styles.sellerRanking}>
            {trophyLabels.map((label) => (
              <li key={label}>
                <Placeholder round width={92} height={92} />
                <Placeholder width="68%" height={16} />
                <Placeholder width="47%" height={16} />
                <Placeholder width="60%" height={14} />
              </li>
            ))}
          </ol>
        ) : retry ? (
          <DashboardRetry retry={retry} />
        ) : sellers.length === 0 ? (
          <p className={styles.dashboardEmpty}>
            {t('foundation.portalDashboard.noSellersForPeriod')}
          </p>
        ) : (
          <ol className={styles.sellerRanking}>
            {sellers.map((seller, index) => (
              <li key={seller.id} data-rank={index + 1}>
                <div className={styles.sellerRankAvatar}>
                  <EmployeeAvatar name={seller.name} avatarUrl={seller.avatarUrl} size={92} />
                  <span
                    className={styles.sellerRankBadge}
                    role="img"
                    aria-label={trophyLabels[index]}
                    title={trophyLabels[index]}
                  >
                    <TrophyFilled aria-hidden="true" />
                  </span>
                </div>
                <strong className={styles.sellerRankName} title={seller.name}>
                  {seller.name}
                </strong>
                <div className={styles.sellerRankFooter}>
                  <span aria-hidden="true" className={styles.sellerBar}>
                    <span
                      style={{
                        transform: `scaleX(${seller.revenueAmount / (highestRevenue.get(seller.currency) ?? 1)})`,
                      }}
                    />
                  </span>
                  <div className={styles.sellerRankRevenue}>
                    <strong>{money(seller.revenueAmount, seller.currency || 'USD')}</strong>
                    <PeriodChangeIcon
                      range={comparisonRange}
                      current={seller.revenueAmount / 100}
                      previous={
                        seller.previousRevenue != null ? seller.previousRevenue / 100 : null
                      }
                      currency={seller.currency || 'USD'}
                    />
                  </div>
                  <span>
                    {t('foundation.portalDashboard.sellerItems', { count: seller.itemCount })}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <PopupModal
        title={t('foundation.portalDashboard.allSellersTitle')}
        open={modalOpen && !retry && !loading}
        onCancel={() => setModalOpen(false)}
        footer={null}
      >
        <ol className={styles.allSellersList}>
          {fullList.map((seller, index) => (
            <li key={seller.id} className={styles.allSellersRow}>
              <div className={styles.allSellersIdentity}>
                <span className={styles.allSellersRank}>#{index + 1}</span>
                <EmployeeAvatar name={seller.name} avatarUrl={seller.avatarUrl} size={36} />
                <div className={styles.allSellersMeta}>
                  <strong>{seller.name}</strong>
                  <span>
                    {t('foundation.portalDashboard.sellerItems', { count: seller.itemCount })}
                  </span>
                </div>
              </div>
              <div className={styles.allSellersMetrics}>
                <strong>{money(seller.revenueAmount, seller.currency || 'USD')}</strong>
                <PeriodChangeIcon
                  range={comparisonRange}
                  current={seller.revenueAmount / 100}
                  previous={seller.previousRevenue != null ? seller.previousRevenue / 100 : null}
                  currency={seller.currency || 'USD'}
                />
              </div>
            </li>
          ))}
        </ol>
      </PopupModal>
    </>
  )
}

export function RecentOrdersTable({
  rows,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  onViewOrder,
  onExportCsv,
  exportLoading = false,
  periodKey,
  loading,
  retry,
}: {
  rows: OrderWorkbenchRow[]
  searchQuery: string
  onSearchChange: (q: string) => void
  statusFilter: string
  onStatusChange: (status: string) => void
  onViewOrder: (orderId: string) => void
  onExportCsv?: () => void
  exportLoading?: boolean
  periodKey: string
  loading: boolean
  retry?: () => void
}) {
  const { t } = useTranslation()
  const columns: TableColumnsType<OrderWorkbenchRow> = [
    {
      title: t('foundation.portalDashboard.product'),
      key: 'product',
      width: 224,
      align: 'left',
      render: (_, row) => {
        const first = row.items[0]
        const title = first?.item.title || first?.listing?.title || first?.item.sku || '—'
        const imageUrl = first?.listing?.productImageUrl
        return (
          <div className={styles.productCell}>
            <div className={styles.productThumb}>
              {imageUrl ? (
                <img src={imageUrl} alt="" loading="lazy" />
              ) : (
                <ShoppingOutlined aria-hidden />
              )}
            </div>
            <div className={styles.productMeta}>
              <span className={styles.productTitle} title={title}>
                {title}
              </span>
              <span className={styles.productDate}>
                <FormattedDateTime value={row.order.orderedAt || row.order.createdAt} />
              </span>
            </div>
          </div>
        )
      },
    },
    {
      title: t('foundation.portalDashboard.orderId'),
      key: 'id',
      width: 184,
      render: (_, { order }) => <CopyableOrderId value={order.externalOrderId || order.id} />,
    },
    {
      title: t('foundation.portalDashboard.quantity'),
      key: 'quantity',
      width: 64,
      render: (_, { items }) => (
        <span className={styles.qtyPill}>{items[0]?.item.quantity ?? '—'}</span>
      ),
    },
    {
      title: t('foundation.portalDashboard.price'),
      key: 'price',
      align: 'right',
      width: 96,
      render: (_, { items, order }) =>
        money(items[0]?.pricing?.customerPaidAmount, order.pricing?.currency || 'USD'),
    },
    {
      title: t('foundation.portalDashboard.totalPrice'),
      key: 'total',
      align: 'right',
      width: 104,
      render: (_, { order }) => (
        <strong>
          {money(order.pricing?.customerPaidAmount, order.pricing?.currency || 'USD')}
        </strong>
      ),
    },
    {
      title: t('foundation.portalDashboard.status'),
      key: 'status',
      width: 124,
      render: (_, { order }) => (
        <StatusTag status={orderStatusTone(order.status)}>
          {formatOrderStatusLabel(order.status, t)}
        </StatusTag>
      ),
    },
    {
      title: t('foundation.portalDashboard.action'),
      key: 'action',
      width: 72,
      render: (_, { order }) => (
        <Button
          type="text"
          size="small"
          icon={<EyeOutlined />}
          onClick={() => onViewOrder(order.id)}
          title={t('common.viewDetails')}
          aria-label={t('common.viewDetails')}
        />
      ),
    },
  ]

  const title = t('foundation.portalDashboard.recentOrders')
  return (
    <SectionCard
      title={title}
      className={styles.recentOrdersTableCard}
      extra={
        onExportCsv ? (
          <Button
            size="small"
            icon={<DownloadOutlined aria-hidden="true" />}
            loading={exportLoading}
            onClick={onExportCsv}
          >
            {t('foundation.portalDashboard.downloadOrdersCsv')}
          </Button>
        ) : null
      }
    >
      <FilterBar label={title}>
        <Select
          aria-label={t('foundation.portalDashboard.status')}
          value={statusFilter}
          onChange={onStatusChange}
          style={{ width: 160 }}
          options={[
            { label: t('foundation.portalDashboard.allStatus'), value: 'all' },
            ...RECENT_ORDER_STATUS_OPTIONS.map((value) => ({
              label: formatOrderStatusLabel(value, t),
              value,
            })),
          ]}
        />
        <SearchInput
          aria-label={t('common.search')}
          placeholder={t('common.search')}
          value={searchQuery}
          onSearchChange={onSearchChange}
          style={{ width: 180 }}
        />
      </FilterBar>
      {loading ? (
        <TableSkeleton kind="recent" columns={columns} />
      ) : retry ? (
        <DashboardRetry retry={retry} />
      ) : (
        <CoreDataTable
          key={JSON.stringify([periodKey, searchQuery, statusFilter, rows.length])}
          rowKey={(row) => row.order.id}
          columns={columns}
          dataSource={rows}
          rowClassName={styles.revealRow}
          emptyText={t('foundation.portalDashboard.noData')}
          pagination={{ showSizeChanger: false }}
          scroll={{ x: 868 }}
        />
      )}
    </SectionCard>
  )
}

export function DailySummaryTable({
  rows,
  loading,
  retry,
  periodKey,
  onExportCsv,
  exportLoading = false,
}: {
  rows: DailySummaryRow[]
  retry?: () => void
  loading: boolean
  periodKey: string
  onExportCsv?: () => void
  exportLoading?: boolean
}) {
  const { t, i18n } = useTranslation()
  const numberFormat = new Intl.NumberFormat(i18n.language)

  const renderAmount = (amount: number, row: DailySummaryRow) => (
    <span className={styles.dailySummaryValue}>{formatCurrency(amount / 100, row.currency)}</span>
  )

  const missingCostText = (row: DailySummaryRow) =>
    row.missingCostCount
      ? t('foundation.portalDashboard.missingFulfillmentCost', { missing: row.missingCostCount })
      : t('foundation.portalDashboard.partialAmount')

  const columns: TableColumnsType<DailySummaryRow> = [
    {
      title: t('foundation.portalDashboard.date'),
      dataIndex: 'date',
      key: 'date',
      align: 'left',
      width: 112,
      render: (date: string) => (
        <span className={styles.dailySummaryDate}>
          {formatDashboardDateKey(date, i18n.language)}
        </span>
      ),
    },
    {
      title: t('foundation.portalDashboard.order'),
      dataIndex: 'orderCount',
      key: 'order',
      align: 'right',
      width: 84,
      render: (orderCount: number) => (
        <span className={styles.dailySummaryValue}>{numberFormat.format(orderCount)}</span>
      ),
    },
    {
      title: t('foundation.portalDashboard.revenue'),
      dataIndex: 'revenueAmount',
      key: 'revenue',
      align: 'right',
      width: 116,
      render: renderAmount,
    },
    {
      title: t('foundation.portalDashboard.fees'),
      dataIndex: 'marketplaceFeeAmount',
      key: 'fees',
      align: 'right',
      width: 96,
      render: renderAmount,
    },
    {
      title: t('foundation.portalDashboard.fulfillmentCost'),
      dataIndex: 'knownCostAmount',
      key: 'fulfillmentCost',
      align: 'right',
      width: 140,
      render: (amount: number | null, row) => {
        if (amount == null) return <span className={styles.dailySummaryMuted}>—</span>
        if (row.totalCostAmount == null) {
          return (
            <Tooltip title={missingCostText(row)} trigger={['hover', 'focus', 'click']}>
              <button type="button" className={styles.dailyCostValue}>
                {formatCurrency(amount / 100, row.currency)}
              </button>
            </Tooltip>
          )
        }
        const shipping = row.shippingCostAmount
        const other = amount - row.baseCostAmount - (shipping ?? 0)
        const breakdown = (
          <div className={styles.dailyCostBreakdown}>
            <span>{t('foundation.portalDashboard.baseCost')}</span>
            <b>{formatCurrency(row.baseCostAmount / 100, row.currency)}</b>
            {shipping != null && (
              <>
                <span>{t('foundation.portalDashboard.shippingCost')}</span>
                <b>{formatCurrency(shipping / 100, row.currency)}</b>
              </>
            )}
            <span>
              {t(
                shipping == null
                  ? 'foundation.portalDashboard.shippingAndExtras'
                  : 'foundation.portalDashboard.extraCharges',
              )}
            </span>
            <b>{formatCurrency(other / 100, row.currency)}</b>
          </div>
        )
        return (
          <Tooltip title={breakdown} trigger={['hover', 'focus', 'click']}>
            <button type="button" className={styles.dailyCostValue}>
              {formatCurrency(amount / 100, row.currency)}
            </button>
          </Tooltip>
        )
      },
    },
    {
      title: t('foundation.portalDashboard.ads'),
      dataIndex: 'adSpendAmount',
      key: 'ads',
      align: 'right',
      width: 92,
      render: (amount: number | null, row) => {
        if (amount == null) return <span className={styles.dailySummaryMuted}>—</span>
        const value = renderAmount(amount, row)
        return row.adsIncomplete ? (
          <Tooltip title={t('foundation.portalDashboard.partialAmount')}>{value}</Tooltip>
        ) : (
          value
        )
      },
    },
    {
      title: (
        <Tooltip title={t('foundation.portalDashboard.profitAfterAds')}>
          <span>{t('foundation.portalDashboard.profit')}</span>
        </Tooltip>
      ),
      dataIndex: 'profitAfterAdsAmount',
      key: 'profit',
      align: 'right',
      width: 116,
      render: (amount: number | null, row) => {
        if (amount == null && row.estimatedProfitAmount != null) {
          const details = (
            <div>
              <div>{t('foundation.portalDashboard.estimateRecorded')}</div>
              {row.totalCostAmount == null && <div>{missingCostText(row)}</div>}
              {row.adsIncomplete && <div>{t('foundation.portalDashboard.estimateAds')}</div>}
            </div>
          )
          return (
            <Tooltip title={details} trigger={['hover', 'focus', 'click']}>
              <button type="button" className={styles.dailyEstimate}>
                <span>{formatCurrency(row.estimatedProfitAmount / 100, row.currency)}</span>
                <small>{t('foundation.portalDashboard.estimate')}</small>
              </button>
            </Tooltip>
          )
        }
        if (amount == null) {
          return (
            <Tooltip title={t('foundation.portalDashboard.incompleteProfit')}>
              <span className={styles.dailySummaryMuted}>—</span>
            </Tooltip>
          )
        }
        const tone = amount > 0 ? 'up' : amount < 0 ? 'down' : 'neutral'
        return (
          <span
            className={`${styles.dailySummaryValue} ${styles.dailySummaryProfit}`}
            data-tone={tone}
          >
            {formatCurrency(amount / 100, row.currency)}
          </span>
        )
      },
    },
  ]

  const title = t('foundation.portalDashboard.dailySummary')
  return (
    <SectionCard
      title={title}
      className={styles.dashboardEqualHeightCard}
      extra={
        onExportCsv ? (
          <Button
            size="small"
            icon={<DownloadOutlined aria-hidden="true" />}
            loading={exportLoading}
            onClick={onExportCsv}
          >
            {t('foundation.portalDashboard.downloadReport')}
          </Button>
        ) : null
      }
    >
      {loading ? (
        <TableSkeleton kind="daily" columns={columns} />
      ) : retry ? (
        <DashboardRetry retry={retry} />
      ) : (
        <CoreDataTable
          key={periodKey}
          scroll={{ x: 'max-content' }}
          size="small"
          rowKey={(row) => row.key}
          columns={columns}
          dataSource={rows}
          rowClassName={styles.revealRow}
          emptyText={t('foundation.portalDashboard.noData')}
          pagination={{ pageSize: 6, showSizeChanger: false, hideOnSinglePage: true }}
        />
      )}
    </SectionCard>
  )
}
