import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Select, Space, Typography } from 'antd'
import dayjs from 'dayjs'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import {
  dateRangeToCalendarDays,
  resolveCalendarDateRange,
  useReportTimeZone,
} from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, FilterBar, SectionCard, type DateRangeValue } from '@/shared/ui'
import { listProductSales, type ProductSalesRow } from '../api/reportApi'
import { ReportLoadError } from '../components/ReportLoadError'

const dimensions = ['type', 'size', 'color'] as const
type Dimension = (typeof dimensions)[number]
type Filters = Partial<Record<Dimension, string[]>>

export function ProductSalesPage() {
  const can = useActionAccess()
  const { t, i18n } = useTranslation()
  const timeZone = useReportTimeZone((s) => s.timeZone)
  const [selectedRange, setSelectedRange] = useState<DateRangeValue>()
  const [filters, setFilters] = useState<Filters>({})
  const [vendorId, setVendorId] = useState<string>()
  const today = dayjs().tz(timeZone)
  const calendarRange = selectedRange ?? {
    dateFrom: today.startOf('month').format('YYYY-MM-DD'),
    dateTo: today.endOf('month').format('YYYY-MM-DD'),
  }
  const period = resolveCalendarDateRange(calendarRange, timeZone)
  const sales = useQuery({
    queryKey: ['reports', 'product-sales', period, timeZone],
    enabled: can('REPORTS:READ_PRODUCT_SALES', true),
    queryFn: ({ signal }) => listProductSales(period, timeZone, signal),
  })
  const periodRows = sales.data ?? []
  const vendors = new Map<string, string>()
  for (const row of periodRows) {
    for (const vendor of row.vendorBreakdown ?? []) {
      if (vendor.vendorId && (!vendors.has(vendor.vendorId) || vendor.vendorName)) {
        vendors.set(vendor.vendorId, vendor.vendorName || vendor.vendorId)
      }
    }
  }
  const vendorOptions = [...vendors]
    .map(([value, label]) => ({ value, label }))
    .sort((first, second) => first.label.localeCompare(second.label, i18n.language))
  const all = vendorId
    ? periodRows
        .flatMap((row) => {
          const vendor = row.vendorBreakdown?.find((entry) => entry.vendorId === vendorId)
          return vendor
            ? [{ ...row, units: vendor.units, unknownQuantityLines: vendor.unknownQuantityLines }]
            : []
        })
        .sort((first, second) => second.units - first.units)
    : periodRows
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
        <FilterBar label={t('reports.filters.label')}>
          <Space direction="vertical" size={2}>
            <Typography.Text>{label('dateRange')}</Typography.Text>
            <DateRangePicker
              aria-label={label('dateRange')}
              allowClear={false}
              timeZone={timeZone}
              value={calendarRange}
              onChange={(value) => {
                if (!value.dateFrom || !value.dateTo) return
                setSelectedRange(dateRangeToCalendarDays(value, timeZone))
                setFilters({})
                setVendorId(undefined)
              }}
            />
          </Space>
          <Space direction="vertical" size={2}>
            <Typography.Text>{label('vendor')}</Typography.Text>
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              aria-label={label('vendor')}
              placeholder={label('allVendors')}
              style={{ minWidth: 155 }}
              value={vendorId}
              options={vendorOptions}
              onChange={setVendorId}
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
        </FilterBar>
        {sales.isError ? (
          <ReportLoadError onRetry={() => void sales.refetch()} isRetrying={sales.isFetching} />
        ) : (
          <>
            <Typography.Text strong aria-live="polite">
              {label('total')} ·{' '}
              {sales.isLoading ? '…' : format(rows.reduce((sum, row) => sum + row.units, 0))}
            </Typography.Text>
            {unknownQuantities > 0 && (
              <Typography.Text type="warning">
                {t('reports.productSales.unknownQuantities', { count: unknownQuantities })}
              </Typography.Text>
            )}
            <CoreDataTable<ProductSalesRow>
              key={JSON.stringify([period, vendorId, filters])}
              fitContainer
              size="small"
              loading={sales.isLoading}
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
