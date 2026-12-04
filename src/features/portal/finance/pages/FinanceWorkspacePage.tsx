import dayjs from 'dayjs'
import { useUrlFilters } from '@/shared/hooks/useUrlFilters'
import { useCallback, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData, useSearchParams } from 'react-router-dom'
import { DownloadOutlined, EyeOutlined, PictureOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Alert, Button, Grid, Image, Select, Space, Tooltip, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableOrderId,
  DateRangePicker,
  type DateRangeValue,
  FeedbackAlert,
  FilterBar,
  getDefaultDateRange,
  SearchInput,
  SectionCard,
  StatusTag,
} from '@/shared/ui'

import type { FinanceSnapshot, FinanceParams } from '../api/financeApi'
import { FinanceCurrencySummary } from '../components/FinanceCurrencySummary'
import { formatFinanceMoney } from '../components/financeFormatters'
import { FinanceItemSnapshotModal } from '../components/FinanceItemSnapshotModal'
import { FinanceOrderDetailModal } from '../components/FinanceOrderDetailModal'
import { SettlementCashFlow } from '../components/SettlementCashFlow'
import { useFinanceMutations } from '../hooks/useFinanceMutations'
import { useFinanceWorkspace } from '../hooks/useFinanceWorkspace'
import styles from './FinanceWorkspacePage.module.scss'

export interface FinanceWorkspacePageProps {
  initialSalesChannelCode?: string
  fixedSalesChannelCode?: string
  hideCashFlow?: boolean
  hideReconciliationLinks?: boolean
  title?: string
}

export const FinanceWorkspacePage = ({
  initialSalesChannelCode,
  fixedSalesChannelCode,
  hideCashFlow = false,
  hideReconciliationLinks = false,
  title,
}: FinanceWorkspacePageProps = {}) => {
  const { t } = useTranslation()
  const { lg } = Grid.useBreakpoint()
  const compactFilters = lg === false
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false)
  const advancedFiltersId = useId()
  const [searchParams, setSearchParams] = useSearchParams()
  const account = useRouteLoaderData('workspace') as CurrentAccount
  const permissions = [
    ...account.permissions,
    ...account.scopes.flatMap((scope) => scope.permissions),
  ]
  const globalRead =
    account.permissions.includes('FINANCE:READ') ||
    account.permissions.includes('FINANCE:WRITE') ||
    account.permissions.includes('REPORTS:READ')
  const canWrite = permissions.includes('FINANCE:WRITE') || permissions.includes('REPORTS:WRITE')

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [urlFilters, setUrlFilters] = useUrlFilters<FinanceParams>(
    {
      ...getDefaultDateRange(7, dayjs(), 'Asia/Ho_Chi_Minh'),
      salesChannelCode: fixedSalesChannelCode || initialSalesChannelCode,
    },
    [
      'externalOrderId',
      'costStatus',
      'financialStatus',
      'salesChannelCode',
      'sellerEmployeeCode',
      'teamId',
      'departmentId',
      'shopId',
      'marketplaceCode',
      'currency',
      'dateFrom',
      'dateTo',
    ],
  )
  const search = urlFilters.externalOrderId || ''
  const {
    costStatus,
    financialStatus,
    salesChannelCode,
    sellerEmployeeCode,
    teamId,
    departmentId,
    shopId,
    marketplaceCode,
    currency,
  } = urlFilters
  const activeAdvancedFilters = [
    sellerEmployeeCode,
    teamId,
    departmentId,
    financialStatus,
    marketplaceCode,
    currency,
  ].filter(Boolean).length
  const dates = { dateFrom: urlFilters.dateFrom, dateTo: urlFilters.dateTo }
  const [selected, setSelected] = useState<FinanceSnapshot>()
  const [selectedItemId, setSelectedItemId] = useState<string>()
  const activeItemId = selectedItemId || searchParams.get('orderItemId') || undefined

  const handleSearchChange = useCallback(
    (value: string) => {
      setUrlFilters((current) => ({ ...current, externalOrderId: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleSalesChannelChange = useCallback(
    (value?: string) => {
      setUrlFilters((current) => ({ ...current, salesChannelCode: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleSellerChange = useCallback(
    (value?: string) => {
      setUrlFilters((current) => ({ ...current, sellerEmployeeCode: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleTeamChange = useCallback(
    (value?: string) => {
      setUrlFilters((current) => ({ ...current, teamId: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleDepartmentChange = useCallback(
    (value?: string) => {
      setUrlFilters((current) => ({ ...current, departmentId: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleDateRangeChange = useCallback(
    (value: DateRangeValue) => {
      setUrlFilters((current) => ({ ...current, dateFrom: value.dateFrom, dateTo: value.dateTo }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleCostStatusChange = useCallback(
    (value?: string) => {
      setUrlFilters((current) => ({ ...current, costStatus: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const handleFinancialStatusChange = useCallback(
    (value?: string) => {
      setUrlFilters((current) => ({ ...current, financialStatus: value }))
      setPage(1)
    },
    [setUrlFilters],
  )

  const effectiveSalesChannelCode = fixedSalesChannelCode || salesChannelCode

  const { snapshots, filterOptions, shops, shopNameById, queryParams } = useFinanceWorkspace({
    globalRead,
    page,
    pageSize,
    search,
    costStatus,
    financialStatus,
    salesChannelCode: effectiveSalesChannelCode,
    sellerEmployeeCode,
    teamId,
    departmentId,
    shopId,
    marketplaceCode,
    currency,
    dates,
  })

  const { recalculate, recalculateItem, exportCsv } = useFinanceMutations(queryParams)

  const handleInspectItem = useCallback((orderItemId: string) => {
    setSelected(undefined)
    setSelectedItemId(orderItemId)
  }, [])

  const handleCloseOrderDetail = useCallback(() => {
    setSelected(undefined)
  }, [])

  const handleCloseItemSnapshot = useCallback(() => {
    setSelectedItemId(undefined)
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('orderItemId')
      return next
    })
  }, [setSearchParams])

  const tableError = snapshots.isError ? (
    <FeedbackAlert
      type="error"
      title={t('portal.finance.loadFailed', { defaultValue: 'Failed to load financial records' })}
      description={snapshots.error instanceof Error ? snapshots.error.message : undefined}
      action={
        <Button type="link" onClick={() => void snapshots.refetch()}>
          {t('common.retry', { defaultValue: 'Retry' })}
        </Button>
      }
    />
  ) : undefined

  const columns = useMemo<TableColumnsType<FinanceSnapshot>>(
    () => [
      {
        title: t('finance.columns.order'),
        width: 190,
        render: (_, row) => (
          <Space align="start" size={8}>
            {row.productImageUrl ? (
              <Image
                src={row.productImageUrl}
                alt={row.productTitle || row.externalOrderId || ''}
                width={38}
                height={38}
                style={{
                  objectFit: 'cover',
                  borderRadius: 6,
                  border: '1px solid #e5e7eb',
                }}
                preview={{
                  mask: <EyeOutlined style={{ fontSize: 12 }} />,
                }}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 6,
                  background: '#f3f4f6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#9ca3af',
                  fontSize: 16,
                  border: '1px solid #e5e7eb',
                  flexShrink: 0,
                }}
              >
                <PictureOutlined />
              </div>
            )}
            <Space orientation="vertical" size={2} style={{ minWidth: 0 }}>
              <CopyableOrderId strong value={row.externalOrderId} />
              {row.productTitle ? (
                <Typography.Text
                  ellipsis
                  style={{ fontSize: 11, maxWidth: 130 }}
                  title={row.productTitle}
                >
                  {row.productTitle}
                </Typography.Text>
              ) : null}
            </Space>
          </Space>
        ),
      },
      {
        title: t('finance.columns.channel'),
        width: 150,
        ellipsis: true,
        render: (_, row) => (
          <Space orientation="vertical" size={0}>
            <span>{`${row.salesChannelCode || '—'} · ${row.marketplaceCode || '—'}`}</span>
            <Typography.Text type="secondary" ellipsis>
              {(row.shopId ? shopNameById.get(row.shopId) : undefined) || '—'}
            </Typography.Text>
          </Space>
        ),
      },
      {
        title: t('finance.columns.seller'),
        width: 170,
        ellipsis: true,
        render: (_, row) => (
          <>
            {row.seller.name || row.seller.employeeCode || '—'}
            <br />
            <Typography.Text type="secondary">{row.team.name || '—'}</Typography.Text>
          </>
        ),
      },
      {
        title: t('finance.columns.revenue'),
        width: 110,
        align: 'right',
        render: (_, row) =>
          formatFinanceMoney(row.revenue.customerPaidAmount, row.revenue.currency),
      },
      {
        title: t('finance.columns.cost'),
        width: 100,
        align: 'right',
        render: (_, row) => formatFinanceMoney(row.cost.totalCostAmount, row.revenue.currency),
      },
      {
        title: t('finance.columns.profit'),
        width: 100,
        align: 'right',
        render: (_, row) => formatFinanceMoney(row.margin.grossProfitAmount, row.revenue.currency),
      },
      {
        title: t('finance.columns.margin'),
        width: 90,
        align: 'right',
        render: (_, row) => {
          if (row.margin.grossMarginBps == null) {
            return '—'
          }
          const marginPercent = (row.margin.grossMarginBps / 100).toFixed(1)
          const marginVal = row.margin.grossMarginBps / 100
          const barWidth = Math.min(Math.max(marginVal, 0), 100)
          const barColor =
            marginVal >= 20
              ? 'var(--ant-color-success)'
              : marginVal >= 10
                ? 'var(--ant-color-warning)'
                : 'var(--ant-color-error)'

          return (
            <div className={styles.marginCell}>
              <span className={styles.marginPercentText}>{`${marginPercent}%`}</span>
              <div className={styles.marginMiniTrack}>
                <div
                  className={styles.marginMiniFill}
                  style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                />
              </div>
            </div>
          )
        },
      },
      {
        title: t('finance.columns.status'),
        width: 150,
        render: (_, row) => {
          const statusTag = (
            <StatusTag status={row.snapshotStatus === 'MISSING_COST' ? 'critical' : 'processing'}>
              {row.cost.costStatus === 'MISSING'
                ? t('finance.costStatuses.MISSING')
                : t('finance.costStatuses.PRESENT')}
            </StatusTag>
          )

          return (
            <Space orientation="vertical" size={4}>
              {row.cost.missingCostReason ? (
                <Tooltip title={t(`finance.missingReasons.${row.cost.missingCostReason}`)}>
                  <span>{statusTag}</span>
                </Tooltip>
              ) : (
                statusTag
              )}
              {row.revenue.feeSource ? (
                <StatusTag
                  status={
                    row.revenue.feeSource.startsWith('ESTIMATED_') ? 'warning' : 'operational'
                  }
                >
                  {t(`finance.detail.feeSources.${row.revenue.feeSource}`)}
                </StatusTag>
              ) : null}
              {row.financialStatus && row.financialStatus !== 'ACTIVE' ? (
                <StatusTag status="warning">{row.financialStatus.replaceAll('_', ' ')}</StatusTag>
              ) : null}
            </Space>
          )
        },
      },
    ],
    [shopNameById, t],
  )

  return (
    <section className={styles.page}>
      {Boolean(snapshots.data?.missingSnapshotCount) && (
        <Alert
          type="warning"
          showIcon
          message={t('finance.missingSnapshots', { count: snapshots.data?.missingSnapshotCount })}
        />
      )}
      <Alert
        type="info"
        showIcon
        closable
        message={<Typography.Text strong>{t('finance.banners.overviewTitle')}</Typography.Text>}
        description={t('finance.banners.overviewDesc')}
      />

      <FinanceCurrencySummary
        summaries={snapshots.data?.summaryByCurrency}
        onFilterMissingCost={() => handleCostStatusChange('MISSING')}
      />

      <SectionCard
        title={title || t('finance.profitability')}
        extra={
          <Space className={styles.headerActions}>
            {!hideReconciliationLinks ? (
              <>
                <Button type="link" href="/portal/integrations?tab=finance">
                  {t('finance.actions.manageReconciliation')}
                </Button>
                <Button type="link" href="/portal/finance/settlements">
                  {t('finance.actions.settlements')}
                </Button>
                <Button type="link" href="/portal/finance/cash-flow">
                  {t('finance.cashFlow')}
                </Button>
                <Button type="link" href="/portal/finance/transactions">
                  {t('finance.transactions')}
                </Button>
              </>
            ) : null}
            <Typography.Text type="secondary">
              {globalRead ? t('finance.scope.global') : t('finance.scope.scoped')}
            </Typography.Text>
            <Button
              icon={<DownloadOutlined />}
              loading={exportCsv.isPending}
              onClick={() => exportCsv.mutate()}
            >
              {t('finance.actions.exportCsv')}
            </Button>
          </Space>
        }
      >
        <FilterBar
          label={t('finance.filters.label')}
          contentClassName={styles.profitabilityFilters}
        >
          <SearchInput
            aria-label={t('finance.filters.search')}
            className={styles.searchFilter}
            value={search}
            onSearchChange={handleSearchChange}
            placeholder={t('finance.filters.search')}
          />
          <DateRangePicker
            aria-label={t('finance.filters.date')}
            className={styles.dateFilter}
            style={{ maxWidth: '100%' }}
            timeZone="Asia/Ho_Chi_Minh"
            value={dates}
            onChange={handleDateRangeChange}
          />
          {!fixedSalesChannelCode ? (
            <Select
              allowClear
              aria-label={t('finance.filters.channel')}
              value={salesChannelCode}
              onChange={handleSalesChannelChange}
              placeholder={t('finance.filters.channel')}
              options={filterOptions.data?.channels.map((value) => ({ value, label: value }))}
            />
          ) : null}
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            aria-label={t('finance.filters.shop')}
            placeholder={t('finance.filters.shop')}
            value={shopId}
            onChange={(value) => {
              setUrlFilters((current) => ({ ...current, shopId: value }))
              setPage(1)
            }}
            options={(shops.data?.items || []).map((shop) => ({
              value: shop.id,
              label: shop.name,
            }))}
          />
          <Select
            allowClear
            aria-label={t('finance.filters.cost')}
            value={costStatus}
            onChange={handleCostStatusChange}
            placeholder={t('finance.filters.cost')}
            options={[
              { value: 'PRESENT', label: t('finance.costStatuses.PRESENT') },
              { value: 'MISSING', label: t('finance.costStatuses.MISSING') },
            ]}
          />
          {compactFilters ? (
            <Button
              aria-controls={advancedFiltersId}
              aria-expanded={advancedFiltersOpen}
              onClick={() => setAdvancedFiltersOpen((open) => !open)}
            >
              {activeAdvancedFilters
                ? t('finance.filters.advancedActive', { count: activeAdvancedFilters })
                : t('finance.filters.advanced')}
            </Button>
          ) : null}
          <div
            className={compactFilters ? styles.advancedFiltersCompact : styles.advancedFilters}
            hidden={compactFilters && !advancedFiltersOpen}
            id={advancedFiltersId}
          >
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              aria-label={t('finance.filters.seller')}
              value={sellerEmployeeCode}
              onChange={handleSellerChange}
              placeholder={t('finance.filters.seller')}
              options={filterOptions.data?.sellers.map((seller) => ({
                value: seller.employeeCode,
                label: `${seller.employeeCode} · ${seller.name || t('finance.filters.unnamed')}`,
              }))}
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              aria-label={t('finance.filters.team')}
              value={teamId}
              onChange={handleTeamChange}
              placeholder={t('finance.filters.team')}
              options={filterOptions.data?.teams.map((team) => ({
                value: team.id,
                label: team.name || team.code || t('finance.filters.unnamed'),
              }))}
            />
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              aria-label={t('finance.filters.department')}
              value={departmentId}
              onChange={handleDepartmentChange}
              placeholder={t('finance.filters.department')}
              options={filterOptions.data?.departments.map((department) => ({
                value: department.id,
                label: department.name || department.code || t('finance.filters.unnamed'),
              }))}
            />
            <Select
              allowClear
              aria-label={t('finance.filters.financialStatus')}
              value={financialStatus}
              onChange={handleFinancialStatusChange}
              placeholder={t('finance.filters.financialStatus')}
              options={['ACTIVE', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].map((value) => ({
                value,
                label: value.replaceAll('_', ' '),
              }))}
            />
            <Select
              allowClear
              aria-label={t('finance.filters.marketplace')}
              placeholder={t('finance.filters.marketplace')}
              value={marketplaceCode}
              onChange={(value) => {
                setUrlFilters((current) => ({ ...current, marketplaceCode: value }))
                setPage(1)
              }}
              options={(filterOptions.data?.marketplaces || []).map((value) => ({
                value,
                label: value,
              }))}
            />
            <Select
              allowClear
              aria-label={t('finance.filters.currency')}
              placeholder={t('finance.filters.currency')}
              value={currency}
              onChange={(value) => {
                setUrlFilters((current) => ({ ...current, currency: value }))
                setPage(1)
              }}
              options={['USD', 'CAD', 'EUR', 'GBP', 'VND'].map((value) => ({
                value,
                label: value,
              }))}
            />
          </div>
        </FilterBar>

        <CoreDataTable
          fillViewport
          tableLayout="fixed"
          rowKey="id"
          columns={columns}
          dataSource={snapshots.data?.items}
          loading={snapshots.isLoading}
          error={tableError}
          onRow={(row) => ({ onClick: () => setSelected(row) })}
          pagination={{
            current: page,
            pageSize,
            total: snapshots.data?.pagination.total,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPage)
              setPageSize(nextPageSize)
            },
          }}
          scroll={{ x: 1010 }}
        />
      </SectionCard>

      {globalRead && !hideCashFlow ? <SettlementCashFlow /> : null}

      <FinanceOrderDetailModal
        selectedOrder={selected}
        filters={queryParams}
        canWrite={canWrite}
        isRecalculatingOrder={recalculate.isPending}
        isRecalculatingItem={recalculateItem.isPending}
        onClose={handleCloseOrderDetail}
        onInspectItem={handleInspectItem}
        onRecalculateOrder={(orderId) => recalculate.mutate(orderId)}
        onRecalculateItem={(itemId) => recalculateItem.mutate(itemId)}
      />

      <FinanceItemSnapshotModal
        selectedItemId={activeItemId}
        canWrite={canWrite}
        isRecalculatingItem={recalculateItem.isPending}
        onClose={handleCloseItemSnapshot}
        onRecalculateItem={(itemId) => recalculateItem.mutate(itemId)}
      />
    </section>
  )
}
