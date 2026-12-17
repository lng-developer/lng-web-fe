import { emptyTableFeedback } from '@/shared/ui/useBatchSearch'
import { canAccessTogether, useActionAccess } from '@/shared/auth/permissions'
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
  dateRangeToCalendarDays,
  getDefaultCalendarRange,
  normalizeCalendarRange,
  resolveCalendarDateRange,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import {
  CopyableOrderId,
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  SearchInput,
  useBatchSearch,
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
  const can = useActionAccess()
  const globalRead =
    can(
      'SHOPS:LOOKUP',
      account.permissions.includes('FINANCE:READ') ||
        account.permissions.includes('FINANCE:WRITE') ||
        account.permissions.includes('REPORTS:READ'),
    ) || can('SHOPS:LIST', false)
  const hasGlobalSnapshots = can('FINANCE_SNAPSHOTS:LIST', globalRead, { scopeType: 'global' })
  const canWrite = permissions.includes('FINANCE:WRITE') || permissions.includes('REPORTS:WRITE')

  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [urlFilters, setUrlFilters] = useUrlFilters<FinanceParams>(
    {
      ...getDefaultCalendarRange(7, timeZone),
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
  // Address changes and pagination must use the same applied filters.
  const search = urlFilters.externalOrderId || ''
  const onSearchChange = (externalOrderId: string) =>
    setUrlFilters((current) => ({ ...current, externalOrderId }))
  const batch = useBatchSearch({ search, onSearchChange })
  const filterKey = JSON.stringify([urlFilters, timeZone, batch.params, batch.allTime])
  const [pagination, setPagination] = useState({ filterKey, page: 1 })
  const filtersChanged = pagination.filterKey !== filterKey
  const page = filtersChanged ? 1 : pagination.page
  if (filtersChanged) setPagination({ filterKey, page: 1 })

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
  const { dateFrom, dateTo } = urlFilters
  const dates = useMemo(
    () => normalizeCalendarRange({ dateFrom, dateTo }, timeZone),
    [dateFrom, dateTo, timeZone],
  )
  const [selected, setSelected] = useState<FinanceSnapshot>()
  const [selectedItemId, setSelectedItemId] = useState<string>()
  const activeItemId = selectedItemId || searchParams.get('orderItemId') || undefined

  const updateFilters = (changes: FinanceParams) => {
    setUrlFilters((current) => ({ ...current, ...changes }))
  }

  const detailFilters = {
    ...urlFilters,
    externalOrderId: undefined,
    ...(batch.allTime
      ? { dateFrom: undefined, dateTo: undefined }
      : resolveCalendarDateRange(dates, timeZone)),
    groupBy: 'ORDER' as const,
    page,
    limit: pageSize,
    salesChannelCode: fixedSalesChannelCode || salesChannelCode,
    dateBasis: 'ORDERED_AT',
  }
  const canExport = canAccessTogether(
    account,
    ['FINANCE_SNAPSHOTS:LIST', 'FINANCE_SNAPSHOTS:EXPORT'],
    true,
    shopId ? { scopeType: 'shop', scopeId: shopId } : undefined,
  )
  const queryParams = { ...detailFilters, ...batch.params, search: search.trim() || undefined }
  const { snapshots, filterOptions, shops, shopNameById } = useFinanceWorkspace(
    globalRead,
    queryParams,
  )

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

  const columns = useMemo<TableColumnsType<FinanceSnapshot>>(
    () => [
      {
        title: t('finance.columns.order'),
        width: 190,
        render: (_, row) => (
          <div className={styles.orderCell}>
            {row.productImageUrl ? (
              <Image
                src={row.productImageUrl}
                alt={row.productTitle || row.externalOrderId || ''}
                width={38}
                height={38}
                className={styles.orderThumbnail}
                loading="lazy"
                preview={{
                  mask: <EyeOutlined style={{ fontSize: 12 }} />,
                }}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <div className={styles.orderThumbnail} aria-hidden>
                <PictureOutlined />
              </div>
            )}
            <div className={styles.orderIdentity}>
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
            </div>
          </div>
        ),
      },
      {
        title: t('finance.columns.channel'),
        width: 150,
        ellipsis: true,
        render: (_, row) => (
          <div className={styles.channelCell}>
            <span>{`${row.salesChannelCode || '—'} · ${row.marketplaceCode || '—'}`}</span>
            <Typography.Text type="secondary" ellipsis>
              {(row.shopId ? shopNameById.get(row.shopId) : undefined) || '—'}
            </Typography.Text>
          </div>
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
        render: (_, row) => formatFinanceMoney(row.cost?.totalCostAmount, row.revenue.currency),
      },
      {
        title: t('finance.columns.profit'),
        width: 100,
        align: 'right',
        render: (_, row) => formatFinanceMoney(row.margin?.grossProfitAmount, row.revenue.currency),
      },
      {
        title: t('finance.columns.margin'),
        width: 90,
        align: 'right',
        render: (_, row) => {
          if (row.margin?.grossMarginBps == null) {
            return '—'
          }
          const marginPercent = (row.margin?.grossMarginBps / 100).toFixed(1)
          const marginVal = row.margin?.grossMarginBps / 100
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
              {row.cost?.costStatus === 'MISSING'
                ? t('finance.costStatuses.MISSING')
                : t('finance.costStatuses.PRESENT')}
            </StatusTag>
          )

          return (
            <div className={styles.statusCell}>
              {row.cost?.missingCostReason ? (
                <Tooltip title={t(`finance.missingReasons.${row.cost?.missingCostReason}`)}>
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
            </div>
          )
        },
      },
    ],
    [shopNameById, t],
  )

  const { data: snapshotData, isLoading, isError, error, refetch } = snapshots
  // Opening a detail panel or starting a mutation does not change the table inputs.
  const feedback = emptyTableFeedback(snapshotData?.items, { control: batch, query: snapshots })
  const snapshotTable = useMemo(
    () => (
      <CoreDataTable
        feedback={feedback}
        fillViewport
        tableLayout="fixed"
        rowKey="id"
        columns={columns}
        dataSource={snapshotData?.items}
        loading={isLoading}
        error={
          isError ? (
            <FeedbackAlert
              type="error"
              title={t('portal.finance.loadFailed', {
                defaultValue: 'Failed to load financial records',
              })}
              description={error instanceof Error ? error.message : undefined}
              action={
                <Button type="link" onClick={() => void refetch()}>
                  {t('common.retry', { defaultValue: 'Retry' })}
                </Button>
              }
            />
          ) : undefined
        }
        onRow={(row) => ({
          onClick: () => {
            if (
              can(
                'FINANCE_SNAPSHOTS:READ_SUMMARY',
                true,
                row.shopId ? { scopeType: 'shop', scopeId: row.shopId } : undefined,
              )
            )
              setSelected(row)
          },
        })}
        pagination={{
          current: page,
          pageSize,
          total: snapshotData?.pagination.total,
          onChange: (nextPage, nextPageSize) => {
            setPagination({ filterKey, page: nextPage })
            setPageSize(nextPageSize)
          },
        }}
        scroll={{ x: 1010 }}
      />
    ),
    [
      feedback,
      can,
      columns,
      snapshotData,
      isLoading,
      isError,
      error,
      refetch,
      t,
      page,
      pageSize,
      filterKey,
    ],
  )

  return (
    <section className={styles.page}>
      {Boolean(snapshots.data?.missingSnapshotCount) && (
        <Alert
          type="warning"
          showIcon
          title={t('finance.missingSnapshots', { count: snapshots.data?.missingSnapshotCount })}
        />
      )}
      <Alert
        type="info"
        showIcon
        closable
        title={<Typography.Text strong>{t('finance.banners.overviewTitle')}</Typography.Text>}
        description={t('finance.banners.overviewDesc')}
      />

      <FinanceCurrencySummary
        summaries={snapshots.data?.summaryByCurrency}
        onFilterMissingCost={() => updateFilters({ costStatus: 'MISSING' })}
      />

      <SectionCard
        title={title || t('finance.profitability')}
        extra={
          <Space className={styles.headerActions}>
            {!hideReconciliationLinks ? (
              <>
                {can('FINANCE_IMPORTS:LIST', true) && (
                  <Button type="link" href="/portal/integrations?tab=finance">
                    {t('finance.actions.manageReconciliation')}
                  </Button>
                )}
                {can('SETTLEMENTS:LIST', true) && (
                  <Button type="link" href="/portal/finance/settlements">
                    {t('finance.actions.settlements')}
                  </Button>
                )}
                {can('CASH_FLOW:READ', true) && (
                  <Button type="link" href="/portal/finance/cash-flow">
                    {t('finance.cashFlow')}
                  </Button>
                )}
                {can('FINANCE_IMPORTS:READ_TRANSACTIONS', true) && (
                  <Button type="link" href="/portal/finance/transactions">
                    {t('finance.transactions')}
                  </Button>
                )}
              </>
            ) : null}
            <Typography.Text type="secondary">
              {hasGlobalSnapshots ? t('finance.scope.global') : t('finance.scope.scoped')}
            </Typography.Text>
            {canExport && (
              <Button
                icon={<DownloadOutlined />}
                loading={exportCsv.isPending}
                onClick={() => exportCsv.mutate()}
              >
                {t('finance.actions.exportCsv')}
              </Button>
            )}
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
            batch={batch}
            batchMatched={snapshots.isPlaceholderData ? undefined : snapshots.data?.batchMatched}
            onSearchChange={onSearchChange}
            placeholder={t('finance.filters.search')}
          />
          <DateRangePicker
            aria-label={t('finance.filters.date')}
            className={styles.dateFilter}
            style={{ maxWidth: '100%' }}
            timeZone={timeZone}
            value={batch.allTime ? {} : dates}
            onChange={(range) => {
              batch.selectDate()
              updateFilters(dateRangeToCalendarDays(range, timeZone))
            }}
          />
          {!fixedSalesChannelCode ? (
            <Select
              allowClear
              aria-label={t('finance.filters.channel')}
              value={salesChannelCode}
              onChange={(value) => updateFilters({ salesChannelCode: value })}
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
            onChange={(value) => updateFilters({ shopId: value })}
            options={(shops.data?.items || []).map((shop) => ({
              value: shop.id,
              label: shop.name,
            }))}
          />
          <Select
            allowClear
            aria-label={t('finance.filters.cost')}
            value={costStatus}
            onChange={(value) => updateFilters({ costStatus: value })}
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
              onChange={(value) => updateFilters({ sellerEmployeeCode: value })}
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
              onChange={(value) => updateFilters({ teamId: value })}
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
              onChange={(value) => updateFilters({ departmentId: value })}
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
              onChange={(value) => updateFilters({ financialStatus: value })}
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
              onChange={(value) => updateFilters({ marketplaceCode: value })}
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
              onChange={(value) => updateFilters({ currency: value })}
              options={['USD', 'CAD', 'EUR', 'GBP', 'VND'].map((value) => ({
                value,
                label: value,
              }))}
            />
          </div>
        </FilterBar>

        {snapshotTable}
      </SectionCard>

      {can('SETTLEMENTS:LIST', globalRead) && !hideCashFlow ? <SettlementCashFlow /> : null}

      <FinanceOrderDetailModal
        selectedOrder={selected}
        filters={detailFilters}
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
