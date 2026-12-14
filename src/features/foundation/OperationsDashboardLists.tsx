import { useTranslation } from 'react-i18next'
import { EyeOutlined, ShoppingOutlined, TrophyFilled } from '@ant-design/icons'
import { Button, Select, type TableColumnsType } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { type OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { formatOrderStatusLabel, orderStatusTone } from '@/features/portal/orders'
import {
  CopyableOrderId,
  EmployeeAvatar,
  FilterBar,
  FormattedDateTime,
  SearchInput,
  SectionCard,
  StatusTag,
} from '@/shared/ui'

import styles from './FoundationPage.module.scss'
import { PeriodChangeIcon } from './PeriodChangeIcon'
import { money } from './operationsDashboardFormatters'
import { type TopSeller } from './useOperationsDashboard'

export function TopSellersRanking({
  sellers,
  comparisonRange,
}: {
  sellers: TopSeller[]
  comparisonRange?: string
}) {
  const { t } = useTranslation()
  if (sellers.length === 0) {
    return (
      <p className={styles.dashboardEmpty}>{t('foundation.portalDashboard.noSellersForPeriod')}</p>
    )
  }

  const trophyLabels = [
    t('foundation.portalDashboard.sellerTrophyDiamond'),
    t('foundation.portalDashboard.sellerTrophyGold'),
    t('foundation.portalDashboard.sellerTrophySilver'),
    t('foundation.portalDashboard.sellerTrophyBronze'),
  ]

  return (
    <ol className={styles.sellerRanking}>
      {sellers.map((seller, index) => (
        <li key={seller.id}>
          <strong className={styles.sellerRankName}>{seller.name}</strong>
          <div className={styles.sellerRankAvatar}>
            <EmployeeAvatar name={seller.name} avatarUrl={seller.avatarUrl} size={72} />
            <span
              className={styles.sellerRankBadge}
              role="img"
              aria-label={trophyLabels[index]}
              title={trophyLabels[index]}
            >
              <TrophyFilled aria-hidden="true" />
            </span>
          </div>
          <div className={styles.sellerRankFooter}>
            <div className={styles.sellerRankRevenue}>
              <strong>{money(seller.revenueAmount, seller.currency || 'USD')}</strong>
              <PeriodChangeIcon
                range={comparisonRange}
                current={seller.revenueAmount / 100}
                previous={seller.previousRevenue != null ? seller.previousRevenue / 100 : null}
                currency={seller.currency || 'USD'}
              />
            </div>
            <span>{t('foundation.portalDashboard.sellerItems', { count: seller.itemCount })}</span>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function RecentOrdersTable({
  rows,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  onViewOrder,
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
  periodKey: string
  loading: boolean
  unavailable: boolean
}) {
  const { t } = useTranslation()
  const columns: TableColumnsType<OrderWorkbenchRow> = [
    {
      title: t('foundation.portalDashboard.product'),
      key: 'product',
      width: 232,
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
      width: 190,
      render: (_, { order }) => <CopyableOrderId value={order.externalOrderId || order.id} />,
    },
    {
      title: t('foundation.portalDashboard.quantity'),
      key: 'quantity',
      width: 65,
      render: (_, { items }) => (
        <span className={styles.qtyPill}>{items[0]?.item.quantity ?? '—'}</span>
      ),
    },
    {
      title: t('foundation.portalDashboard.price'),
      key: 'price',
      align: 'right',
      width: 100,
      render: (_, { items, order }) =>
        money(items[0]?.pricing?.customerPaidAmount, order.pricing?.currency || 'USD'),
    },
    {
      title: t('foundation.portalDashboard.totalPrice'),
      key: 'total',
      align: 'right',
      width: 108,
      render: (_, { order }) => (
        <strong>
          {money(order.pricing?.customerPaidAmount, order.pricing?.currency || 'USD')}
        </strong>
      ),
    },
    {
      title: t('foundation.portalDashboard.status'),
      key: 'status',
      width: 126,
      render: (_, { order }) => (
        <StatusTag status={orderStatusTone(order.status)}>
          {formatOrderStatusLabel(order.status, t)}
        </StatusTag>
      ),
    },
    {
      title: t('foundation.portalDashboard.action'),
      key: 'action',
      width: 82,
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
    <SectionCard title={title} className={styles.recentOrdersTableCard}>
      <FilterBar label={title}>
        <Select
          aria-label={t('foundation.portalDashboard.status')}
          value={statusFilter}
          onChange={onStatusChange}
          style={{ width: 160 }}
          options={[
            { label: t('foundation.portalDashboard.allStatus'), value: 'all' },
            ...['CONFIRMED', 'SHIPPED', 'PENDING', 'PROCESSING', 'CANCELLED'].map((value) => ({
              label: t(`orders.statuses.${value}`),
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
        scroll={{ x: 903 }}
      />
    </SectionCard>
  )
}
