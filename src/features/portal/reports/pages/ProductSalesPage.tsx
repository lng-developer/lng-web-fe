import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Select, Space, Typography } from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { MonthPicker, SectionCard } from '@/shared/ui'
import { listProductSales, type ProductSalesRow } from '../api/reportApi'
import { ReportLoadError } from '../components/ReportLoadError'

const dimensions = ['type', 'size', 'color'] as const
type Dimension = (typeof dimensions)[number]
type Filters = Partial<Record<Dimension, string[]>>

export function ProductSalesPage() {
  const { t, i18n } = useTranslation()
  const [month, setMonth] = useState(() => dayjs().tz('Asia/Ho_Chi_Minh').startOf('month'))
  const [filters, setFilters] = useState<Filters>({})
  const period = month.format('YYYY-MM')
  const sales = useQuery({
    queryKey: ['reports', 'product-sales', period],
    queryFn: ({ signal }) => listProductSales(period, signal),
  })
  const all = sales.data ?? []
  const matches = (row: ProductSalesRow, except?: Dimension) =>
    dimensions.every(
      (key) => key === except || !filters[key]?.length || filters[key]?.includes(row[key] ?? ''),
    )
  const rows = all.filter((row) => matches(row))
  const unknownQuantities = rows.reduce((sum, row) => sum + row.unknownQuantityLines, 0)
  const label = (key: string) => t(`reports.productSales.${key}`)
  const display = (value: string | null) => value || label('unknown')
  const format = (n: number) => n.toLocaleString(i18n.language)

  return (
    <SectionCard title={label('title')}>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Space wrap align="end">
          <Space direction="vertical" size={2}>
            <Typography.Text>{label('month')}</Typography.Text>
            <MonthPicker
              aria-label={label('month')}
              allowClear={false}
              value={month}
              onChange={(value) => {
                if (value) {
                  setMonth(value)
                  setFilters({})
                }
              }}
            />
          </Space>
          {dimensions.map((key) => {
            const values = new Set(
              all.filter((row) => matches(row, key)).map((row) => row[key] ?? ''),
            )
            for (const selected of filters[key] ?? []) values.add(selected)
            return (
              <Space key={key} direction="vertical" size={2}>
                <Typography.Text>{label(key)}</Typography.Text>
                <Select
                  mode="multiple"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  aria-label={label(key)}
                  style={{ minWidth: 155 }}
                  value={filters[key] ?? []}
                  options={[...values].sort().map((value) => ({ value, label: display(value) }))}
                  onChange={(value) => setFilters((current) => ({ ...current, [key]: value }))}
                />
              </Space>
            )
          })}
        </Space>
        {sales.isError ? (
          <ReportLoadError onRetry={() => void sales.refetch()} isRetrying={sales.isFetching} />
        ) : (
          <>
            <Typography.Text strong aria-live="polite">
              {label('total')} ·{' '}
              {sales.isPending ? '…' : format(rows.reduce((sum, row) => sum + row.units, 0))}
            </Typography.Text>
            {unknownQuantities > 0 && (
              <Typography.Text type="warning">
                {t('reports.productSales.unknownQuantities', { count: unknownQuantities })}
              </Typography.Text>
            )}
            <CoreDataTable<ProductSalesRow>
              key={JSON.stringify([period, filters])}
              fitContainer
              size="small"
              loading={sales.isPending}
              rowKey={(row) => JSON.stringify(dimensions.map((key) => row[key]))}
              dataSource={rows}
              emptyText={t('reports.empty')}
              pagination={{ showSizeChanger: false }}
              columns={[
                ...dimensions.map((key) => ({
                  title: label(key),
                  dataIndex: key,
                  key,
                  render: display,
                })),
                {
                  title: label('units'),
                  dataIndex: 'units',
                  key: 'units',
                  align: 'right',
                  render: format,
                },
              ]}
            />
          </>
        )}
      </Space>
    </SectionCard>
  )
}
