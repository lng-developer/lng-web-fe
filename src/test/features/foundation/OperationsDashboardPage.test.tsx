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

vi.mock('@/features/portal/customers/api/customerApi', () => ({
  getCustomerSummary: vi.fn(),
}))

vi.mock('@/features/portal/reports/api/reportApi', () => ({
  getBuyerInsights: vi.fn(),
  listFinanceBySeller: vi.fn(),
  listFinanceSellerDaily: vi.fn(),
  listAdsDaily: vi.fn(),
  getOperationsOverview: vi.fn(),
  listFinanceDailyProfit: vi.fn(),
  listVendorPerformance: vi.fn(),
}))

import { OperationsDashboardPage } from '@/features/foundation/OperationsDashboardPage'
import { buildDashboardTimeline } from '@/features/foundation/operationsDashboardFinance'
import { selectCompactTimelinePoints } from '@/features/foundation/OperationsDashboardCharts'
import { getListingSummary, listListings } from '@/features/portal/catalog/api/catalogApi'
import { getCustomerSummary } from '@/features/portal/customers/api/customerApi'
import type { OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { getOrderSummary, listOrderWorkbench } from '@/features/portal/orders/api/orderApi'
import {
  getBuyerInsights,
  listFinanceBySeller,
  getOperationsOverview,
  listFinanceDailyProfit,
  listFinanceSellerDaily,
  listAdsDaily,
  listVendorPerformance,
} from '@/features/portal/reports/api/reportApi'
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
    vi.mocked(getCustomerSummary).mockResolvedValue({
      total: 0,
      newCount: 0,
      returningCount: 0,
      vipCount: 0,
      atRiskCount: 0,
      issueProneCount: 0,
      needsFollowUpCount: 0,
      totalRevenueAmount: 0,
      averageOrderValue: 0,
    })
    vi.mocked(getBuyerInsights).mockResolvedValue({
      knownBuyerCount: 20,
      newBuyerCount: 4,
      returningBuyerCount: 16,
      repeatBuyerCount: 3,
      unidentifiedOrderCount: 0,
      totalOrderCount: 25,
    })
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([])
    vi.mocked(listFinanceBySeller).mockResolvedValue([])
    vi.mocked(listFinanceSellerDaily).mockResolvedValue([])
    vi.mocked(listAdsDaily).mockResolvedValue([])
    vi.mocked(getOperationsOverview).mockResolvedValue({
      orderItemsByStatus: { MAPPING_PENDING: 6, NEED_PRODUCTION: 4, QC_REJECTED: 2 },
      productionByStatus: {},
      productionBlockers: {},
      vendorSubmissionsByStatus: { FAILED: 3 },
      shipmentsByStatus: { TRACKING_PENDING: 5, EXCEPTION: 1 },
    })
    vi.mocked(listVendorPerformance).mockResolvedValue({
      items: [
        {
          vendorId: 'vendor-1',
          vendorCode: 'ACME',
          vendorName: 'Acme Print',
          readyCount: 0,
          submittedCount: 8,
          failedCount: 2,
          cancelledCount: 0,
          shippedCount: 5,
          successRateBps: 8000,
          avgProcessingHours: 12,
        },
      ],
    })
  })

  it('shows the order total and counts for the busiest statuses', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    expect((await within(orders).findAllByText('67'))[0]).toBeVisible()
    expect(within(orders).getAllByText('10')).toHaveLength(3)
    expect(within(orders).getByRole('link', { name: 'Xem đơn hàng' })).toBeVisible()
  })

  it('keeps comparison details in the trend icon tooltip', async () => {
    const cutoff = Date.now() - 3 * 86_400_000
    vi.mocked(getOrderSummary).mockImplementation(async ({ dateTo }) => ({
      tabCounts: { all: Date.parse(dateTo ?? '') < cutoff ? 40 : 50 },
    }))
    renderWithTestProviders(<OperationsDashboardPage />)
    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    const trend = await within(orders).findByRole('button', { name: '+25% so với kỳ trước' })
    expect(within(orders).queryByText('+25%')).not.toBeInTheDocument()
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

  it('shows the buyer coverage and listing breakdown from the existing summaries', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const buyers = (await screen.findByText('Khách hàng mới')).closest('article')!
    expect(within(buyers).getByText('Khách quay lại')).toBeVisible()
    expect(await within(buyers).findByText('16')).toBeVisible()

    const listings = (await screen.findByText('Tổng listing')).closest('article')!
    expect(within(listings).getByText('Chưa có PSD')).toBeVisible()
    expect(await within(listings).findByText('3')).toBeVisible()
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

  it('loads operational health reports and keeps import health reachable', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByRole('heading', { name: 'Sức khỏe vận hành' })).toBeVisible()
    await waitFor(() => expect(getOperationsOverview).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(listVendorPerformance).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('link', { name: 'Xem tình trạng import' })).toHaveAttribute(
      'href',
      '/portal/integrations',
    )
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
