import { expect, it } from 'vitest'
import { buildSalesReportCsv } from '@/features/portal/reports/components/salesReportCsv'

it('exports overall metrics with localized headers, numeric amounts and missing coverage', () => {
  const csv = buildSalesReportCsv(
    'USD',
    [
      { label: 'Đơn hàng', amount: 12, isCount: true, coverage: 'Đầy đủ', detail: '' },
      { label: 'Doanh thu', amount: 2780, coverage: 'Đầy đủ', detail: '' },
      { label: 'Lợi nhuận 2', amount: -8250, coverage: 'Tạm tính', detail: 'Thiếu quảng cáo' },
      { label: 'Lợi nhuận 3', amount: null, coverage: 'Chưa có', detail: '' },
      { label: '=unsafe', amount: 0, coverage: 'Đầy đủ', detail: '' },
    ],
    ['Tiền tệ', 'Chỉ số', 'Tổng', 'Trạng thái', 'Ghi chú'],
  )
  expect(csv.startsWith('\uFEFF')).toBe(true)
  expect(csv).toContain('USD,Đơn hàng,12,Đầy đủ,')
  expect(csv).toContain('USD,Doanh thu,27.8,Đầy đủ,')
  expect(csv).toContain('USD,Lợi nhuận 2,-82.5,Tạm tính,Thiếu quảng cáo')
  expect(csv).toContain('USD,Lợi nhuận 3,,Chưa có,')
  expect(csv).toContain("USD,'=unsafe,0,Đầy đủ,")
})
