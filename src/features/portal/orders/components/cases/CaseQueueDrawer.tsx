import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Checkbox, Input, InputNumber, Radio, Select, Table, Space } from 'antd'
import { DetailDrawer, FormattedDateTime, FeedbackAlert } from '@/shared/ui'
import { normalizeApiError } from '@/shared/api'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { OrderCase, OrderCaseFilters } from '../../api/orderApi'
import { caseReasons } from '../../api/orderCaseReasons'
import { useCaseQueue } from '../../hooks/useOrderCases'
import { OrderCaseModal } from '../OrderCaseModal'
import { CaseImpact } from './CaseSelector'
import styles from './CaseQueueDrawer.module.scss'

type Props = {
  readonly open: boolean
  readonly onClose: () => void
  readonly shopId: string
  readonly vendors: { value: string; label: string }[]
  readonly account?: CurrentAccount
}
export function CaseQueueDrawer(props: Props) {
  return props.open ? <Queue key={props.shopId} {...props} /> : null
}
function Queue({ shopId, onClose, vendors, account }: Props) {
  const { t } = useTranslation()
  const [filters, setFilters] = useState<OrderCaseFilters>({
    shopId,
    status: 'OPEN',
    page: 1,
    limit: 20,
  })
  const [selected, setSelected] = useState<OrderCase>()
  const query = useCaseQueue(filters)
  const total = query.data?.pagination.total ?? 0
  const lastPage = Math.max(1, Math.ceil(total / filters.limit))
  if (query.data && filters.page > lastPage) setFilters({ ...filters, page: lastPage })
  function change(values: Partial<OrderCaseFilters>) {
    setFilters((prev) => ({ ...prev, ...values, page: 1 }))
  }
  const options = (group: string, values: readonly string[]) =>
    values.map((value) => ({ value, label: t('orders.case.' + group + '.' + value) }))
  return (
    <DetailDrawer
      open
      defaultMode="drawer"
      drawerWidth="min(1150px,96vw)"
      allowModeToggle={false}
      title={
        <Space>
          {t('orders.case.queue')}
          <span>{total}</span>
        </Space>
      }
      onClose={onClose}
    >
      <Space wrap>
        <Radio.Group
          optionType="button"
          value={filters.blocking == null ? 'all' : filters.blocking ? 'block' : 'warn'}
          onChange={(e) =>
            change({ blocking: e.target.value === 'all' ? undefined : e.target.value === 'block' })
          }
          options={['all', 'blocking', 'warning'].map((key, i) => ({
            label: t('orders.case.' + key),
            value: ['all', 'block', 'warn'][i],
          }))}
        />
        <Checkbox
          checked={filters.shipByOverdue}
          onChange={(e) => change({ shipByOverdue: e.target.checked || undefined })}
        >
          {t('orders.case.overdue')}
        </Checkbox>
        <Button onClick={() => void query.refetch()}>{t('orders.actions.refresh')}</Button>
      </Space>
      <div className={styles.filters}>
        <Input.Search
          allowClear
          aria-label={t('orders.case.search')}
          placeholder={t('orders.case.search')}
          onSearch={(q) => change({ q: q.trim() })}
        />
        <Select
          allowClear
          aria-label={t('orders.case.status')}
          placeholder={t('orders.case.status')}
          value={filters.status}
          options={options('statuses', ['OPEN', 'RESOLVED', 'CANCELLED'])}
          onChange={(status) => change({ status })}
        />
        <Select
          allowClear
          aria-label={t('orders.case.source')}
          placeholder={t('orders.case.source')}
          value={filters.source}
          options={options('sources', ['SYSTEM', 'MANUAL', 'LEGACY'])}
          onChange={(source) => change({ source })}
        />
        {vendors.length > 0 && (
          <Select
            allowClear
            showSearch={{ optionFilterProp: 'label' }}
            aria-label={t('orders.case.vendor')}
            placeholder={t('orders.case.vendor')}
            options={vendors}
            onChange={(vendorId) => change({ vendorId })}
          />
        )}
        <Select
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          aria-label={t('orders.case.reason')}
          placeholder={t('orders.case.reason')}
          options={options('reasons', caseReasons)}
          onChange={(reasonCode) => change({ reasonCode })}
        />
        <Select
          allowClear
          aria-label={t('orders.case.severity')}
          placeholder={t('orders.case.severity')}
          value={filters.severity}
          options={options('severities', ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])}
          onChange={(severity) => change({ severity })}
        />
        <InputNumber
          min={0}
          precision={0}
          aria-label={t('orders.case.age')}
          placeholder={t('orders.case.age')}
          onChange={(value) => change({ minAgeHours: value ?? undefined })}
        />
      </div>
      {query.isError ? (
        <FeedbackAlert
          type="error"
          title={t(
            normalizeApiError(query.error).status === 403
              ? 'orders.case.denied'
              : 'orders.messages.caseLoadFailed',
          )}
        />
      ) : (
        <Table<OrderCase>
          size="small"
          rowKey="id"
          loading={query.isFetching}
          dataSource={query.data?.items.filter((item) => item.shopId === shopId)}
          scroll={{ x: 900 }}
          pagination={{
            total,
            pageSize: filters.limit,
            current: filters.page,
            showSizeChanger: false,
            onChange: (page) => setFilters({ ...filters, page }),
          }}
          columns={[
            {
              title: t('orders.case.order'),
              width: 170,
              render: (_, row) => (
                <Button className={styles.order} type="link" onClick={() => setSelected(row)}>
                  {row.orderExternalId || t('orders.actions.manageCase')}
                </Button>
              ),
            },
            {
              title: t('orders.case.status'),
              width: 120,
              render: (_, row) => <CaseImpact row={row} />,
            },
            {
              title: t('orders.case.reason'),
              render: (_, row) =>
                row.reasonCode
                  ? t('orders.case.reasons.' + row.reasonCode, { defaultValue: row.reasonCode })
                  : row.title,
            },
            { title: t('orders.case.sku'), dataIndex: 'sku', ellipsis: true, width: 140 },
            { title: t('orders.case.vendor'), dataIndex: 'vendorName', ellipsis: true, width: 130 },
            {
              title: t('orders.case.first'),
              width: 150,
              render: (_, row) => (
                <FormattedDateTime value={row.firstDetectedAt ?? row.createdAt} />
              ),
            },
          ]}
        />
      )}
      {selected && !query.isError && (
        <OrderCaseModal
          open
          onClose={() => setSelected(undefined)}
          shopId={shopId}
          externalId={selected.orderExternalId ?? undefined}
          initialCaseId={selected.id}
          orderId={selected.orderId}
          account={account}
        />
      )}
    </DetailDrawer>
  )
}
