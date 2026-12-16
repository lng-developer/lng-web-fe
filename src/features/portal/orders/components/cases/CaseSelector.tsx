import { Button, Tag, Pagination, Space } from 'antd'
import { useTranslation } from 'react-i18next'
import type { OrderCase } from '../../api/orderApi'
import styles from './CaseDetails.module.scss'
export function CaseImpact({ row }: { readonly row: OrderCase }) {
  const { t } = useTranslation()
  if (row.status !== 'OPEN' || row.blocking == null)
    return <Tag>{t('orders.case.statuses.' + row.status)}</Tag>
  return (
    <Tag color={row.blocking ? 'error' : 'warning'}>
      {t(row.blocking ? 'orders.case.blocking' : 'orders.case.warning')}
    </Tag>
  )
}
export function CaseSelector({
  items,
  page,
  total,
  selected,
  onSelect,
  onPage,
}: {
  readonly items: OrderCase[]
  readonly page: number
  readonly total: number
  readonly selected: string | null
  readonly onSelect: (id: string) => void
  readonly onPage: (page: number) => void
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.list}>
      {items.map((row) => (
        <Button
          key={row.id}
          className={styles.entry}
          aria-pressed={row.id === selected}
          onClick={() => onSelect(row.id)}
        >
          <Space wrap>
            <CaseImpact row={row} />
            {row.sku ?? row.orderItemId}
          </Space>
          <span>
            {row.reasonCode
              ? t('orders.case.reasons.' + row.reasonCode, { defaultValue: row.reasonCode })
              : row.title}
          </span>
          <small>{row.vendorName ?? row.shipmentId ?? row.vendorSubmissionId}</small>
        </Button>
      ))}
      <Pagination
        size="small"
        hideOnSinglePage
        pageSize={20}
        total={total}
        current={page}
        onChange={onPage}
        showSizeChanger={false}
      />
    </div>
  )
}
