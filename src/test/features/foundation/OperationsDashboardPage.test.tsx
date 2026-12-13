import dayjs from 'dayjs'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/orders/api/orderApi', () => ({
  getOrderSummary: vi.fn(),
  listOrderWorkbench: vi.fn(),
}))

vi.mock('@/features/portal/catalog/api/catalogApi', () => ({
  getListingSummary: vi.fn(),
  listListings: vi.fn(),
}))

vi.mock('@/features/portal/reports/api/reportApi', () => ({
  exportReportCsv: vi.fn(),
  listFinanceBySeller: vi.fn(),
  listFinanceSellerDaily: vi.fn(),
  listAdsDaily: vi.fn(),
  getOperationsOverview: vi.fn(),
  listFinanceDailyProfit: vi.fn(),
  listVendorPerformance: vi.fn(),
}))

vi.mock('@/features/foundation/monthly-target/api/monthlyRevenueTargetApi', () => ({
  getMonthlyRevenueTarget: vi.fn(),
  saveMonthlyRevenueTarget: vi.fn(),
}))

import { OperationsDashboardPage } from '@/features/foundation/OperationsDashboardPage'
import {
  getMonthlyRevenueTarget,
  saveMonthlyRevenueTarget,
} from '@/features/foundation/monthly-target/api/monthlyRevenueTargetApi'
import { buildDashboardTimeline } from '@/features/foundation/operationsDashboardFinance'
import { selectCompactTimelinePoints } from '@/features/foundation/OperationsDashboardCharts'
import { getListingSummary, listListings } from '@/features/portal/catalog/api/catalogApi'
import type { OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { getOrderSummary, listOrderWorkbench } from '@/features/portal/orders/api/orderApi'
import {
  exportReportCsv,
  listFinanceBySeller,
  getOperationsOverview,
  listFinanceDailyProfit,
  listFinanceSellerDaily,
  listAdsDaily,
  listVendorPerformance,
} from '@/features/portal/reports/api/reportApi'
import { ApiError } from '@/shared/api'
import { setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { renderWithTestProviders } from '@/test/helpers/testProviders'

const orderRow: OrderWorkbenchRow = {
  order: {
    id: 'order-1',
    externalOrderId: '111-1111111-1111111',
    createdAt: '2026-08-17T00:00:00.000Z',
    orderedAt: '2026-08-17T00:00:00.000Z',
    status: 'PROCESSING',
    buyer: {},
    shop: null,
    shippingService: {},
    shippingAddress: {},
    addressValidationStatus: null,
    pricing: { customerPaidAmount: 0, baseCostAmount: null, currency: 'USD' },
    handlingLabel: null,
    caseStatus: null,
    assignedStaffIds: [],
  },
  items: [
    {
      item: {
        id: 'item-1',
        sourceSku: 'J2508-TEST',
        sku: 'J2508-TEST',
        asin: 'B0TEST',
        title: 'Test shirt',
        quantity: 1,
        status: 'PROCESSING',
        csNote: null,
      },
      seller: null,
      listing: { title: 'Test shirt', productImageUrl: null },
      customization: null,
      mapping: null,
      pricing: { customerPaidAmount: 0, baseCostAmount: null, currency: 'USD' },
      production: null,
      tracking: null,
      workflow: { stage: 'PROCESSING', owner: 'SYSTEM', blockers: [], nextActions: [] },
    },
  ],
}

describe('OperationsDashboardPage', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.useRealTimers()
    setPermissions([])
    setGlobalPermissions([])
  })

  beforeEach(async () => {
    window.localStorage.setItem('lng.language', 'vi')
    await i18n.changeLanguage('vi')
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
    vi.mocked(getOrderSummary).mockResolvedValue({
      tabCounts: {
        all: 67,
        NEW_ORDER: 7,
        NO_COST_CENTER: 10,
        NO_PSD: 10,
        ADDRESS_ISSUE: 10,
      },
    })
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [orderRow],
      pagination: { total: 1, page: 1, limit: 8 },
    })
    vi.mocked(getListingSummary).mockResolvedValue({
      totalListingCount: 3,
      approvedCount: 0,
      draftCount: 2,
      noPsdCount: 1,
      rejectedCount: 0,
    })
    vi.mocked(listListings).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 8 },
    })
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([])
    vi.mocked(listFinanceBySeller).mockResolvedValue([])
    vi.mocked(listFinanceSellerDaily).mockResolvedValue([])
    vi.mocked(listAdsDaily).mockResolvedValue([])
    vi.mocked(getMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: null,
      canEdit: false,
    })
  })

  it('saves a monthly target and compares it with real USD revenue for the Vietnam calendar month', async () => {
    vi.setSystemTime(new Date('2026-12-10T17:30:00.000Z'))
    setPermissions(['ORDERS:READ', 'REPORTS:READ'])
    setGlobalPermissions(['ORDERS:READ', 'REPORTS:READ'])
    vi.mocked(getMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: null,
      canEdit: true,
    })
    const row = {
      salesChannelCode: 'AMAZON',
      marketplaceCode: 'US',
      currency: 'USD',
      itemCount: 1,
      baseCostAmount: 0,
      grossProfitAmount: 0,
      grossMarginBps: null,
      missingCostCount: 0,
    }
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([
      { ...row, date: '2026-12-01', revenueAmount: 59000 },
      { ...row, date: '2026-12-11', revenueAmount: 16000, missingSnapshotCount: 2 },
      { ...row, date: '2026-12-11', currency: 'EUR', revenueAmount: 17000 },
      { ...row, date: '2026-11-30', revenueAmount: 25000 },
    ])
    vi.mocked(saveMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: 60001,
      canEdit: true,
    })

    renderWithTestProviders(<OperationsDashboardPage />)

    const card = await screen.findByRole('region', { name: 'Mục tiêu tháng' })
    const listings = screen.getByText('Tổng listing').closest('article')
    expect(listings?.nextElementSibling).toBe(card)
    const money = new Intl.NumberFormat('vi', { style: 'currency', currency: 'USD' })
    const amountText = (amount: number) => money.format(amount).replace(/\s/g, ' ')
    expect(await within(card).findByText(amountText(750))).toBeVisible()
    expect(within(card).getByText(amountText(160))).toBeVisible()
    expect(
      within(card).getByText('Doanh thu chưa gồm 2 dòng đơn thiếu số liệu tài chính.'),
    ).toBeVisible()
    expect(within(card).queryByText('0%')).toBeNull()
    expect(listFinanceDailyProfit).toHaveBeenCalledWith(
      {
        dateFrom: '2026-11-30T17:00:00.000Z',
        dateTo: '2026-12-11T16:59:59.999Z',
        dateBasis: 'ORDERED_AT',
        currency: 'USD',
      },
      expect.any(AbortSignal),
    )

    fireEvent.click(within(card).getByRole('button', { name: 'Nhập mục tiêu' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Nhập mục tiêu')
    const amount = within(dialog).getByLabelText('Mục tiêu (USD)')
    fireEvent.change(amount, { target: { value: '600' } })
    for (const value of ['600x', '6e2', '-600', '$600', '600.001']) {
      fireEvent.change(amount, { target: { value } })
      expect(amount).toHaveValue('600')
    }
    fireEvent.change(amount, { target: { value: '0' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(
        within(dialog).getByText('Nhập số tiền lớn hơn 0 trong giới hạn cho phép.'),
      ).toBeVisible(),
    )
    expect(saveMonthlyRevenueTarget).not.toHaveBeenCalled()
    fireEvent.change(amount, { target: { value: '600,01' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(await within(card).findByText('125%')).toBeVisible()
    expect(saveMonthlyRevenueTarget).toHaveBeenCalledWith('2026-12', 60001)
  })

  it('shows the monthly target without edit controls to a non-admin finance user', async () => {
    setPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:WRITE'])
    setGlobalPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:WRITE'])
    vi.mocked(getMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: 125000,
      canEdit: false,
    })

    renderWithTestProviders(<OperationsDashboardPage />)

    const card = await screen.findByRole('region', { name: 'Mục tiêu tháng' })
    const targetText = new Intl.NumberFormat('vi', { style: 'currency', currency: 'USD' })
      .format(1250)
      .replace(/\s/g, ' ')
    expect(await within(card).findByText(targetText)).toBeVisible()
    expect(within(card).queryByRole('button', { name: /mục tiêu/i })).toBeNull()
  })

  it('hides the monthly target when the API denies access', async () => {
    vi.mocked(getMonthlyRevenueTarget).mockRejectedValue(new ApiError('Forbidden', { status: 403 }))

    renderWithTestProviders(<OperationsDashboardPage />)

    await waitFor(() => expect(getMonthlyRevenueTarget).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Mục tiêu tháng' })).not.toBeInTheDocument(),
    )
    expect(listFinanceDailyProfit).not.toHaveBeenCalled()
  })

  it('shows the order total and counts for the busiest statuses', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    expect((await within(orders).findAllByText('67'))[0]).toBeVisible()
    expect(within(orders).getAllByText('10')).toHaveLength(3)
    expect(within(orders).getByRole('link', { name: 'Xem đơn hàng' })).toBeVisible()
  })

  it('shows the four sellers with the highest revenue in rank order', async () => {
    setPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ'])
    const sellerRows = [40, 60, 10, 50, 30, 20].map((revenue) => ({
      sellerEmployeeCode: `S${revenue}`,
      sellerName: `Seller ${revenue}`,
      sellerAvatarUrl: revenue === 60 ? 'https://example.test/seller.png' : null,
      currency: 'USD',
      itemCount: 2,
      revenueAmount: revenue * 100,
      baseCostAmount: 0,
      grossProfitAmount: null,
      grossMarginBps: null,
      missingCostCount: 0,
      operatingCostAmount: 0,
      netProfitAmount: null,
      netMarginBps: null,
    }))
    vi.mocked(listFinanceBySeller).mockResolvedValue([
      ...sellerRows,
      { ...sellerRows[0], sellerEmployeeCode: 'UNASSIGNED', revenueAmount: 10000 },
    ])

    renderWithTestProviders(<OperationsDashboardPage />)

    const ranking = (await screen.findByText('Seller 60')).closest('ol')!
    const rankedSellers = within(ranking).getAllByRole('listitem')
    const names = rankedSellers.map((item) => within(item).getByText(/^Seller \d+$/).textContent)
    expect(names).toEqual(['Seller 60', 'Seller 50', 'Seller 40', 'Seller 30'])
    const trophies = ['Cúp kim cương', 'Cúp vàng', 'Cúp bạc', 'Cúp đồng']
    rankedSellers.forEach((item, index) => {
      expect(within(item).getByRole('img', { name: trophies[index] })).toBeVisible()
    })
    expect(within(ranking).getByRole('img', { name: 'Seller 60' })).toHaveAttribute(
      'src',
      'https://example.test/seller.png',
    )
    expect(within(ranking).getByText('S5')).toBeVisible()
  })

  it('shows the comparison change inline and the previous value on demand', async () => {
    const cutoff = Date.now() - 3 * 86_400_000
    vi.mocked(getOrderSummary).mockImplementation(async ({ dateTo }) => ({
      tabCounts: { all: Date.parse(dateTo ?? '') < cutoff ? 40 : 50 },
    }))
    renderWithTestProviders(<OperationsDashboardPage />)
    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    const trend = await within(orders).findByRole('button', { name: '+25% so với kỳ trước' })
    expect(trend).toHaveTextContent('+25%')
    expect(within(orders).queryByText('40')).not.toBeInTheDocument()
    fireEvent.click(trend)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Kỳ trước 40')
  })

  it('compares the last 30 days against the preceding 30 days when the filter changes', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)
    const [start] = await screen.findAllByRole('textbox', { name: 'Khoảng thời gian' })
    fireEvent.mouseDown(start)
    fireEvent.click(start)
    fireEvent.click(await screen.findByText('30 ngày gần nhất'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))

    await waitFor(() => {
      const spans = vi
        .mocked(getOrderSummary)
        .mock.calls.map(([query]) => query)
        .filter(
          ({ dateFrom, dateTo }) =>
            dayjs(dateTo).startOf('day').diff(dayjs(dateFrom).startOf('day'), 'day') === 29,
        )
        .sort((left, right) => Date.parse(right.dateFrom!) - Date.parse(left.dateFrom!))
      expect(spans).toHaveLength(2)
      expect(
        dayjs(spans[1].dateTo).isSame(dayjs(spans[0].dateFrom).subtract(1, 'day'), 'day'),
      ).toBe(true)
    })
  })

  it('shows the monthly target next to the listing breakdown', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const listings = (await screen.findByText('Tổng listing')).closest('article')!
    expect(within(listings).getByText('Chưa có PSD')).toBeVisible()
    expect(await within(listings).findByText('3')).toBeVisible()
    expect(listings.nextElementSibling).toBe(screen.getByRole('region', { name: 'Mục tiêu tháng' }))
  })

  it('expands the summary chart over adjacent cards on hover', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const summaryChart = await screen.findByRole('group', { name: 'Tổng quan' })
    expect(summaryChart).toHaveAttribute('aria-expanded', 'false')

    fireEvent.mouseEnter(summaryChart)

    expect(summaryChart).toHaveAttribute('aria-expanded', 'true')
  })

  it('groups revenue by date without mixing currencies or assuming incomplete profit', () => {
    const row = {
      date: '2026-12-04',
      salesChannelCode: 'AMAZON',
      marketplaceCode: 'US',
      currency: 'USD',
      itemCount: 1,
      revenueAmount: 9000,
      baseCostAmount: 4000,
      grossProfitAmount: 5000,
      grossMarginBps: null,
      missingCostCount: 0,
    }
    const points = buildDashboardTimeline(
      [row, { ...row, revenueAmount: 1000, grossProfitAmount: null }, { ...row, currency: 'EUR' }],
      'USD',
    )
    expect(points).toEqual([
      expect.objectContaining({
        date: '2026-12-04',
        revenue: 100,
        incomeGrowth: null,
      }),
    ])
  })

  it('reduces the compact summary to evenly spaced representative points', () => {
    const points = Array.from({ length: 30 }, (_, index) => ({
      date: `2026-08-${String(index + 1).padStart(2, '0')}`,
      displayDate: `${index + 1} Aug`,
      revenue: index,
      incomeGrowth: index,
    }))

    const compactPoints = selectCompactTimelinePoints(points, 8)

    expect(compactPoints).toHaveLength(8)
    expect(compactPoints[0]).toBe(points[0])
    expect(compactPoints.at(-1)).toBe(points.at(-1))
  })

  it('groups the channel charts and revenue table in the same row', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const charts = await screen.findByRole('region', { name: 'Chỉ số theo kênh' })
    const profitability = screen.getByRole('region', { name: 'Phân tích đơn hàng' })
    expect(charts.parentElement).toBe(profitability.parentElement)
  })

  it('shows the cash-flow table with localized columns', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByText('Doanh thu & Lợi nhuận')).toBeVisible()
    const cashFlowSection = screen.getByRole('region', { name: 'Phân tích đơn hàng' })
    expect(within(cashFlowSection).getByRole('columnheader', { name: 'Ngày' })).toBeVisible()
    expect(within(cashFlowSection).getByRole('columnheader', { name: 'Kênh' })).toBeVisible()
    expect(within(cashFlowSection).getByRole('columnheader', { name: 'SL' })).toBeVisible()
    expect(within(cashFlowSection).getByRole('columnheader', { name: 'Doanh thu' })).toBeVisible()
    expect(within(cashFlowSection).getByRole('columnheader', { name: 'Chi phí' })).toBeVisible()
    expect(
      within(cashFlowSection).getByRole('columnheader', { name: 'Lợi nhuận gộp' }),
    ).toBeVisible()
    expect(within(cashFlowSection).getByRole('columnheader', { name: 'Phí sàn' })).toBeVisible()
    expect(within(cashFlowSection).queryByRole('columnheader', { name: 'Biên LN' })).toBeNull()
  })

  it('shows recorded cost and provisional profit when other items still have missing costs', async () => {
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([
      {
        date: '2026-10-14',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 3,
        revenueAmount: 9255,
        baseCostAmount: 0,
        totalCostAmount: null,
        grossProfitAmount: null,
        grossMarginBps: null,
        marketplaceFeeAmount: 700,
        missingCostCount: 2,
      },
    ])

    vi.mocked(listFinanceSellerDaily).mockResolvedValue([
      {
        date: '2026-10-14',
        sellerEmployeeCode: 'SELLER',
        sellerName: 'Seller',
        currency: 'USD',
        itemCount: 3,
        orderCount: 3,
        revenueAmount: 9255,
        baseCostAmount: 4000,
        totalCostAmount: null,
        partialCostAmount: 4000,
        costedItemCount: 1,
        additionalFulfillmentCostAmount: null,
        grossProfitAmount: null,
        provisionalProfitBeforeAdsAmount: 5075,
        missingCostCount: 2,
        marketplaceFeeAmount: 700,
        refundAmount: 0,
        discountAmount: 0,
        taxAmount: 0,
        netProfitAmount: null,
        netMarginBps: null,
        operatingCostAmount: 0,
      },
    ])

    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByText('Doanh thu & Lợi nhuận')).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Chi phí' })).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Lợi nhuận gộp' })).toBeVisible()
    expect(screen.queryByText('2 order items thiếu giá vốn')).not.toBeInTheDocument()
    expect(await screen.findByText('≈ $40')).toBeVisible()
    expect(screen.getByText('≈ +$51')).toBeVisible()
    expect(screen.getByText('$7')).toBeVisible()
  })

  it('shows recorded ad spend and ad-attributed sales in separate channel views', async () => {
    setPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ'])
    const cutoff = Date.now() - 3 * 86_400_000
    vi.mocked(listAdsDaily).mockImplementation(async ({ dateTo }) => [
      {
        reportDate: '2026-11-07',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        spendAmount: Date.parse(dateTo ?? '') < cutoff ? 6000 : 12000,
        attributedSalesAmount: Date.parse(dateTo ?? '') < cutoff ? 18500 : 37000,
        impressions: 500,
        clicks: 30,
        attributedOrdersCount: 8,
        ctrBps: null,
        conversionBps: null,
        cpaAmount: null,
      },
    ])
    renderWithTestProviders(<OperationsDashboardPage />)
    const charts = await screen.findByRole('region', { name: 'Chỉ số theo kênh' })
    fireEvent.click(within(charts).getByRole('radio', { name: 'Chi phí Ads' }))
    expect((await within(charts).findAllByText('$120')).length).toBeGreaterThan(0)
    expect(
      (await within(charts).findAllByRole('button', { name: '+100% so với kỳ trước' })).length,
    ).toBeGreaterThan(0)
    expect(within(charts).queryByText('$60')).not.toBeInTheDocument()
    fireEvent.click(within(charts).getByRole('radio', { name: 'Doanh thu từ Ads' }))
    expect(
      within(charts).getByRole('heading', { name: 'Doanh thu từ Ads theo kênh' }),
    ).toBeVisible()
    expect(within(charts).getAllByText('$370').length).toBeGreaterThan(0)
  })

  it('updates the dashboard totals when a sales channel is selected', async () => {
    vi.mocked(getOrderSummary).mockImplementation(async (filters) => ({
      tabCounts: {
        all: filters.salesChannelCode === 'AMAZON' ? 14 : 24,
      },
    }))

    renderWithTestProviders(<OperationsDashboardPage />)

    fireEvent.click(await screen.findByRole('radio', { name: 'Amazon' }))

    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    expect((await within(orders).findAllByText('14'))[0]).toBeVisible()
  })

  it('returns to page one when a search narrows the recent orders', async () => {
    const items = Array.from({ length: 12 }, (_, i) => ({
      ...orderRow,
      order: {
        ...orderRow.order,
        id: String(i),
        externalOrderId: 'ORD-' + String(i).padStart(2, '0'),
      },
    }))
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items,
      pagination: { total: 12, page: 1, limit: 12 },
    })
    renderWithTestProviders(<OperationsDashboardPage />)
    await screen.findByText('ORD-00')
    fireEvent.click(screen.getByRole('button', { name: 'Trang cuối' }))
    expect(await screen.findByText('ORD-11')).toBeVisible()
    fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: 'ORD-02' } })
    expect(await screen.findByText('ORD-02')).toBeVisible()
    expect(screen.queryByText('ORD-11')).toBeNull()
  })

  it('exports the selected dashboard period and channel through Reports', async () => {
    vi.mocked(exportReportCsv).mockRejectedValueOnce(new Error('Offline'))
    renderWithTestProviders(<OperationsDashboardPage />)
    fireEvent.click(await screen.findByRole('radio', { name: 'Amazon' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xuất báo cáo theo ngày và kênh' }))
    await waitFor(() =>
      expect(exportReportCsv).toHaveBeenCalledWith(
        expect.objectContaining({
          dateFrom: expect.any(String),
          dateTo: expect.any(String),
          salesChannelCode: 'AMAZON',
          dateBasis: 'ORDERED_AT',
        }),
      ),
    )
  })

  it('does not offer CSV export without report permission', async () => {
    setPermissions(['ORDERS:READ'])
    setGlobalPermissions(['ORDERS:READ'])
    renderWithTestProviders(<OperationsDashboardPage />)
    await screen.findByText('111-1111111-1111111')
    expect(screen.queryByRole('button', { name: 'Xuất báo cáo theo ngày và kênh' })).toBeNull()
  })

  it('renders recent order IDs as copyable badges', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByRole('button', { name: '111-1111111-1111111' })).toBeVisible()
  })

  it('shows a data warning when the recent orders request fails', async () => {
    vi.mocked(listOrderWorkbench).mockRejectedValueOnce(new Error('Workbench unavailable'))

    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tải đầy đủ dữ liệu dashboard',
    )
  })

  it('shows recent orders without rendering or loading operational health', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByRole('button', { name: '111-1111111-1111111' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Sức khỏe vận hành' })).not.toBeInTheDocument()
    expect(getOperationsOverview).not.toHaveBeenCalled()
    expect(listVendorPerformance).not.toHaveBeenCalled()
  })

  it('shows channel shares and excludes channels with zero revenue in both periods', async () => {
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([
      {
        date: '2026-11-06',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 20,
        revenueAmount: 217100,
        baseCostAmount: 100000,
        totalCostAmount: 110000,
        grossProfitAmount: 107100,
        grossMarginBps: 4930,
        missingCostCount: 0,
      },
      {
        date: '2026-11-07',
        salesChannelCode: 'ETSY',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 2,
        revenueAmount: 19800,
        baseCostAmount: 9000,
        totalCostAmount: 10000,
        grossProfitAmount: 9800,
        grossMarginBps: 4949,
        missingCostCount: 0,
      },
      {
        date: '2026-11-07',
        salesChannelCode: 'CUSTOM',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 1,
        revenueAmount: 0,
        baseCostAmount: 0,
        totalCostAmount: 0,
        grossProfitAmount: 0,
        grossMarginBps: null,
        missingCostCount: 0,
      },
    ])

    renderWithTestProviders(<OperationsDashboardPage />)

    expect(screen.queryByText('Tổng quan doanh thu')).not.toBeInTheDocument()
    expect(await screen.findByText('Doanh thu theo kênh')).toBeVisible()
    expect((await screen.findAllByText('Amazon')).length).toBeGreaterThan(0)
    expect((await screen.findAllByText('Etsy')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('$2,369').length).toBeGreaterThan(0)
    expect(screen.getByText('92%')).toBeVisible()
    expect(screen.getByText('8%')).toBeVisible()
    const channelSection = screen
      .getByRole('heading', { name: 'Doanh thu theo kênh' })
      .closest('section')
    expect(channelSection).not.toHaveTextContent('Custom')
  })
})
