import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadOutlined, EyeOutlined, ShoppingOutlined, TrophyFilled } from '@ant-design/icons'
import { Button, Select, type TableColumnsType } from 'antd'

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
import { PeriodChangeIcon } from './PeriodChangeIcon'
import { money } from './operationsDashboardFormatters'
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
  comparisonRange,
}: {
  sellers: TopSeller[]
  allSellers?: TopSeller[]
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

  return (
    <>
      <section aria-label={title} className={styles.asidePanelSection}>
        <div className={styles.asidePanelHeader}>
          <h2 className={styles.asidePanelTitle}>{title}</h2>
          {fullList.length > 0 ? (
            <Button size="small" onClick={() => setModalOpen(true)}>
              {t('foundation.portalDashboard.viewAll')}
            </Button>
          ) : null}
        </div>
        {sellers.length === 0 ? (
          <p className={styles.dashboardEmpty}>
            {t('foundation.portalDashboard.noSellersForPeriod')}
          </p>
        ) : (
          <ol className={styles.sellerRanking}>
            {sellers.map((seller, index) => (
              <li key={seller.id} data-rank={index + 1}>
                <div className={styles.sellerRankAvatar}>
                  <EmployeeAvatar
                    name={seller.name}
                    avatarUrl={seller.avatarUrl}
                    size={104}
                    style={{ width: '100%', height: '100%' }}
                  />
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
        open={modalOpen}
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
  unavailable,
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
  unavailable: boolean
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
                <FormattedDateTime
                  value={row.order.orderedAt || row.order.createdAt}
                  format="date"
                />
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
      <CoreDataTable
        key={JSON.stringify([periodKey, searchQuery, statusFilter, rows.length])}
        rowKey={(row) => row.order.id}
        columns={columns}
        dataSource={rows}
        loading={loading}
        emptyText={t('foundation.portalDashboard.noData')}
        error={unavailable ? t('orders.error') : undefined}
        pagination={{ showSizeChanger: false }}
        scroll={{ x: 868 }}
      />
    </SectionCard>
  )
}
