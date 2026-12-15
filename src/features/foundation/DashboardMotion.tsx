import { useTranslation } from 'react-i18next'
import { Button, type TableColumnsType } from 'antd'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import styles from './FoundationPage.module.scss'

import { useDashboardNumber } from './useDashboardMotion'

export function DashboardCount({
  value,
  format,
}: {
  value: number | null
  format: (amount: number) => string
}) {
  const amount = useDashboardNumber(value)
  return amount == null ? '—' : format(amount)
}

export function DashboardRetry({ retry }: { retry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className={styles.panelError}>
      {t('foundation.portalDashboard.sectionError')}
      <Button size="small" onClick={retry}>
        {t('common.retry')}
      </Button>
    </div>
  )
}

export function Placeholder({
  width = '100%',
  height = 12,
  round = false,
}: {
  width?: string | number
  height?: number | string
  round?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={styles.placeholder}
      style={{ width, height, borderRadius: round ? '50%' : undefined }}
    />
  )
}

export function MetricSkeleton() {
  return (
    <div className={styles.metricSkeleton} aria-busy="true">
      <Placeholder width="55%" height={28} />
      <Placeholder width="82%" />
      <Placeholder height={6} />
    </div>
  )
}

export function TableSkeleton<T extends object>({
  columns,
  kind,
}: {
  columns: TableColumnsType<T>
  kind: 'daily' | 'recent'
}) {
  const daily = kind === 'daily'
  return (
    <div aria-busy="true" data-skeleton={kind}>
      <CoreDataTable<{ index: number }>
        size={daily ? 'small' : undefined}
        scroll={{ x: daily ? 'max-content' : 868 }}
        pagination={false}
        rowKey="index"
        dataSource={Array.from({ length: daily ? 6 : DEFAULT_PAGE_SIZE }, (_, index) => ({
          index,
        }))}
        columns={columns.map(({ key, title, width, align }, i) => ({
          key,
          width,
          align,
          title: typeof title === 'function' ? undefined : title,
          render: (_, row) =>
            key === 'product' ? (
              <div className={styles.productCell}>
                <Placeholder width={36} height={36} />
                <div className={styles.productSkeleton}>
                  <Placeholder width="94%" />
                  <Placeholder width="73%" />
                  <Placeholder width="52%" height={10} />
                </div>
              </div>
            ) : (
              <Placeholder
                width={Math.round((Number(width) - 20) * (0.5 + ((row.index + i) % 3) * 0.13))}
                height={key === 'status' ? 20 : 12}
              />
            ),
        }))}
      />
      <div className={styles.pagerSkeleton}>
        <Placeholder width="36%" />
        <Placeholder width="42%" height={26} />
      </div>
    </div>
  )
}
