import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DollarOutlined,
  DownloadOutlined,
  EyeOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserSwitchOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { Button, Descriptions, Input, Select, Space, Tag, Timeline, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'

import { canAccessTogether, useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import {
  type Customer,
  type CustomerCareStatus,
  type CustomerLifecycle,
} from '@/features/portal/customers/api/customerApi'
import {
  useAddCustomerNoteMutation,
  useCustomerDetailQuery,
  useCustomersQuery,
  useCustomerSummaryQuery,
  useCustomerTimelineQuery,
  useExportCustomersCsvMutation,
  useUpdateCustomerCareStatusMutation,
} from '@/features/portal/customers/hooks'
import { getPermissions } from '@/shared/auth/session'
import { useCurrentAccount } from '@/shared/auth/useAuthStore'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  DetailModal,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  MetricCard,
  SearchInput,
  useBatchSearch,
} from '@/shared/ui'

import styles from './CustomerWorkspacePage.module.scss'

const lifecycleColors: Record<CustomerLifecycle, string> = {
  NEW: 'blue',
  RETURNING: 'green',
  VIP: 'gold',
  AT_RISK: 'red',
  ISSUE_PRONE: 'volcano',
}

const careOptions: CustomerCareStatus[] = ['NONE', 'NEEDS_FOLLOW_UP', 'IN_PROGRESS', 'RESOLVED']
const lifecycleOptions: CustomerLifecycle[] = ['NEW', 'RETURNING', 'VIP', 'AT_RISK', 'ISSUE_PRONE']

export const CustomerWorkspacePage = () => {
  const { i18n, t } = useTranslation()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const onSearchChange = (value: string) => {
    setPage(1)
    setSearch(value)
  }
  const batch = useBatchSearch({
    search,
    onSearchChange,
    fields: ['customer'],
    hasDateFilter: false,
  })
  const { params: batchParams } = batch
  const [lifecycle, setLifecycle] = useState<CustomerLifecycle | undefined>()
  const [careStatus, setCareStatus] = useState<CustomerCareStatus | undefined>()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [note, setNote] = useState('')

  const can = useActionAccess()
  const canSummary = can('CUSTOMERS:READ_SUMMARY', true)
  const account = useCurrentAccount()
  // A search covers every shop returned by list and summary, even when the current page only shows one.
  const canSearch =
    can('CUSTOMERS:READ_PII', true, { scopeType: 'global' }) ||
    (can('CUSTOMERS:READ_PII', true) &&
      !can('CUSTOMERS:LIST', false, { scopeType: 'global' }) &&
      !can('CUSTOMERS:READ_SUMMARY', false, { scopeType: 'global' }) &&
      account?.scopes?.every(
        (scope) =>
          scope.scopeType !== 'shop' ||
          (!can('CUSTOMERS:LIST', false, scope) && !can('CUSTOMERS:READ_SUMMARY', false, scope)) ||
          can('CUSTOMERS:READ_PII', false, scope),
      ))
  const forCustomer = useCallback(
    (row: Customer, code: string, legacy: boolean) =>
      row.shops?.length
        ? row.shops.every((shop) => can(code, legacy, { scopeType: 'shop', scopeId: shop.shopId }))
        : can(code, legacy, { scopeType: 'global' }),
    [can],
  )
  const canWrite = useMemo(() => {
    const permissions = new Set(getPermissions())
    return permissions.has('CUSTOMERS:WRITE') || permissions.has('CUSTOMERS:MANAGE')
  }, [])
  const money = useMemo(
    () =>
      (value: number | undefined, currency = 'USD') =>
        value == null
          ? t('customers.empty.dash')
          : new Intl.NumberFormat(i18n.language === 'vi' ? 'vi-VN' : 'en-US', {
              style: 'currency',
              currency,
            }).format((value || 0) / 100),
    [i18n.language, t],
  )

  const labelOf = useCallback(
    (value: string) => t(`customers.values.${value}`, { defaultValue: value.replaceAll('_', ' ') }),
    [t],
  )

  const summaryParams = useMemo(
    () => ({ search: search || undefined, ...batchParams, lifecycle, careStatus }),
    [search, batchParams, lifecycle, careStatus],
  )
  const params = useMemo(
    () => ({ ...summaryParams, page, limit: pageSize, sort: 'lastOrderDesc' }),
    [summaryParams, page, pageSize],
  )

  const customers = useCustomersQuery(params)
  const summary = useCustomerSummaryQuery(summaryParams, canSummary)
  const detail = useCustomerDetailQuery(selectedId)
  const timelineCustomer = detail.data ?? customers.data?.items.find((row) => row.id === selectedId)
  const timeline = useCustomerTimelineQuery(
    timelineCustomer && forCustomer(timelineCustomer, 'CUSTOMERS:READ_TIMELINE', true)
      ? selectedId
      : null,
  )

  const careMutation = useUpdateCustomerCareStatusMutation()
  const noteMutation = useAddCustomerNoteMutation()
  const exportCsv = useExportCustomersCsvMutation(params)

  const tableError = customers.isError ? (
    <FeedbackAlert
      type="error"
      title={t('customers.loadFailed', { defaultValue: 'Failed to load customers' })}
      description={customers.error instanceof Error ? customers.error.message : undefined}
      action={
        <Button type="link" onClick={() => void customers.refetch()}>
          {t('common.retry', { defaultValue: 'Retry' })}
        </Button>
      }
    />
  ) : undefined

  const columns = useMemo<ColumnsType<Customer>>(
    () => [
      {
        title: t('customers.columns.customer'),
        render: (_, row) => (
          <Space orientation="vertical" size={0}>
            <Typography.Text strong>
              {row.name || row.emailMasked || row.phoneMasked || t('customers.empty.unknown')}
            </Typography.Text>
            <Typography.Text type="secondary">
              {row.emailMasked || row.phoneMasked || t('customers.empty.noContact')}
            </Typography.Text>
          </Space>
        ),
      },
      {
        title: t('customers.columns.lifecycle'),
        dataIndex: 'lifecycle',
        width: 128,
        render: (value: CustomerLifecycle) => (
          <Tag color={lifecycleColors[value]}>{labelOf(value)}</Tag>
        ),
      },
      {
        title: t('customers.columns.care'),
        dataIndex: 'careStatus',
        width: 156,
        render: (value: CustomerCareStatus, row) =>
          forCustomer(row, 'CUSTOMERS:UPDATE_CARE_STATUS', canWrite) ? (
            <Select
              size="small"
              value={value}
              options={careOptions.map((option) => ({ value: option, label: labelOf(option) }))}
              onChange={(status) => careMutation.mutate({ id: row.id, status })}
            />
          ) : (
            <Tag>{labelOf(value)}</Tag>
          ),
      },
      { title: t('customers.columns.orders'), dataIndex: 'orderCount', sorter: true, width: 88 },
      {
        title: t('customers.columns.revenue'),
        width: 128,
        render: (_, row) => money(row.totalRevenueAmount, row.currency),
      },
      {
        title: t('customers.columns.lastOrder'),
        width: 144,
        render: (_, row) => (
          <FormattedDateTime value={row.lastOrderAt} fallback={t('customers.empty.dash')} />
        ),
      },
      {
        title: '',
        width: 104,
        render: (_, row) => (
          <Button
            type="link"
            disabled={!forCustomer(row, 'CUSTOMERS:READ_DETAIL', true)}
            onClick={() => setSelectedId(row.id)}
          >
            <EyeOutlined /> {t('customers.actions.view')}
          </Button>
        ),
      },
    ],
    [t, labelOf, forCustomer, canWrite, money, careMutation],
  )

  const selected = detail.data

  return (
    <section className={styles.page}>
      {canSummary && summary.isError ? (
        <FeedbackAlert
          type="error"
          title={t('customers.summaryLoadFailed')}
          action={
            <Button type="link" onClick={() => void summary.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : null}
      {canSummary && (
        <section className={styles.metrics}>
          <MetricCard
            icon={<TeamOutlined />}
            label={t('customers.metrics.total')}
            value={summary.data?.total ?? t('customers.empty.dash')}
            loading={summary.isFetching}
            variant="primary"
          />
          <MetricCard
            icon={<UserAddOutlined />}
            label={t('customers.metrics.new')}
            value={summary.data?.newCount ?? t('customers.empty.dash')}
            loading={summary.isFetching}
            variant="info"
          />
          <MetricCard
            icon={<UserSwitchOutlined />}
            label={t('customers.metrics.returning')}
            value={summary.data?.returningCount ?? t('customers.empty.dash')}
            loading={summary.isFetching}
            variant="success"
          />
          <MetricCard
            icon={<WarningOutlined />}
            label={t('customers.metrics.followUp')}
            value={summary.data?.needsFollowUpCount ?? t('customers.empty.dash')}
            loading={summary.isFetching}
            variant="warning"
          />
          <MetricCard
            icon={<DollarOutlined />}
            label={t('customers.metrics.revenue')}
            value={
              summary.data ? money(summary.data.totalRevenueAmount) : t('customers.empty.dash')
            }
            loading={summary.isFetching}
            variant="neutral"
          />
        </section>
      )}

      <FilterBar label={t('customers.filters.label')}>
        {canSearch && (
          <SearchInput
            batch={batch}
            batchMatched={customers.isPlaceholderData ? undefined : customers.data?.batchMatched}
            delay={300}
            allowClear
            placeholder={t('customers.filters.search')}
            value={search}
            onSearchChange={onSearchChange}
            className={styles.search}
          />
        )}
        <Select
          allowClear
          placeholder={t('customers.filters.lifecycle')}
          value={lifecycle}
          options={lifecycleOptions.map((option) => ({ value: option, label: labelOf(option) }))}
          onChange={(value) => {
            setPage(1)
            setLifecycle(value)
          }}
          className={styles.select}
        />
        <Select
          allowClear
          placeholder={t('customers.filters.careStatus')}
          value={careStatus}
          options={careOptions.map((option) => ({ value: option, label: labelOf(option) }))}
          onChange={(value) => {
            setPage(1)
            setCareStatus(value)
          }}
          className={styles.select}
        />
        {canAccessTogether(account, ['CUSTOMERS:LIST', 'CUSTOMERS:EXPORT'], true) ? (
          <Button
            icon={<DownloadOutlined />}
            loading={exportCsv.isPending}
            onClick={() => exportCsv.mutate()}
          >
            {t('customers.actions.exportCsv')}
          </Button>
        ) : null}
      </FilterBar>

      <div className={styles.tableArea}>
        <CoreDataTable
          feedback={{ control: batch, query: customers }}
          fillViewport
          tableLayout="fixed"
          scroll={{ x: 960 }}
          rowKey="id"
          columns={columns}
          dataSource={customers.data?.items ?? []}
          loading={customers.isFetching}
          error={tableError}
          emptyText={t('customers.empty.noCustomers')}
          pagination={{
            current: page,
            pageSize,
            total: customers.data?.total ?? customers.data?.items.length ?? 0,
            hideOnSinglePage: false,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPageSize === pageSize ? nextPage : 1)
              setPageSize(nextPageSize)
            },
          }}
        />
      </div>

      <DetailModal
        destroyOnClose
        title={selected?.name || selected?.emailMasked || t('customers.title')}
        open={Boolean(selectedId)}
        width="min(1100px, 90vw)"
        drawerWidth="min(720px, 60vw)"
        onClose={() => setSelectedId(null)}
        footer={null}
      >
        {selected ? (
          <Space orientation="vertical" size="large" className={styles.drawer}>
            <Descriptions column={1} size="small" bordered>
              <Descriptions.Item label={t('customers.columns.lifecycle')}>
                <Tag color={lifecycleColors[selected.lifecycle]}>{labelOf(selected.lifecycle)}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.columns.care')}>
                {labelOf(selected.careStatus)}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.columns.orders')}>
                {selected.orderCount}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.columns.revenue')}>
                {money(selected.totalRevenueAmount, selected.currency)}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.columns.country')}>
                {selected.countries.join(', ') || t('customers.empty.dash')}
              </Descriptions.Item>
              <Descriptions.Item label={t('customers.columns.shop')}>
                {selected.shops
                  .map((shop) => shop.name)
                  .filter(Boolean)
                  .join(', ') || t('customers.empty.dash')}
              </Descriptions.Item>
            </Descriptions>

            {forCustomer(selected, 'CUSTOMERS:ADD_NOTE', canWrite) ? (
              <Space.Compact className={styles.noteBox}>
                <Input.TextArea
                  rows={2}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={t('customers.actions.addNote')}
                />
                <Button
                  type="primary"
                  disabled={!note.trim()}
                  loading={noteMutation.isPending}
                  onClick={() =>
                    selectedId && noteMutation.mutate({ id: selectedId, body: note.trim() })
                  }
                >
                  {t('customers.actions.add')}
                </Button>
              </Space.Compact>
            ) : null}

            <Timeline
              items={[
                ...(timeline.data?.notes ?? []).map((item) => ({
                  children: (
                    <>
                      <Typography.Text>{item.body}</Typography.Text>
                      <br />
                      <FormattedDateTime value={item.createdAt} fallback="-" />
                    </>
                  ),
                })),
                ...(timeline.data?.events ?? []).map((item) => ({
                  children: (
                    <>
                      <Typography.Text>{item.message || item.eventType}</Typography.Text>
                      <br />
                      <FormattedDateTime value={item.occurredAt} fallback="-" />
                    </>
                  ),
                })),
              ]}
            />
          </Space>
        ) : null}
      </DetailModal>
    </section>
  )
}
