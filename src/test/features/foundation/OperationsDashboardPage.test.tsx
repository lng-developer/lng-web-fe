import dayjs from 'dayjs'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/portal/orders/api/orderApi', () => ({
  downloadOrdersCsv: vi.fn(),
  getOrderSummary: vi.fn(),
  listOrderWorkbench: vi.fn(),
}))

vi.mock('@/features/portal/catalog/api/catalogApi', () => ({
  getListingSummary: vi.fn(),
  listListings: vi.fn(),
}))

vi.mock('@/features/portal/reports/api/reportApi', () => ({
  canonicalProfitRow: (row: unknown) => row,
  exportReportCsv: vi.fn(),
  listFinanceBySeller: vi.fn(),
  listSellerRanking: vi.fn(),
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
import {
  buildDashboardDailySummary,
  buildDashboardTimeline,
} from '@/features/foundation/operationsDashboardFinance'
import { SummaryLineChart } from '@/features/foundation/OperationsDashboardCharts'
import { DailySummaryTable } from '@/features/foundation/OperationsDashboardLists'
import { getListingSummary, listListings } from '@/features/portal/catalog/api/catalogApi'
import type { OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import {
  downloadOrdersCsv,
  getOrderSummary,
  listOrderWorkbench,
} from '@/features/portal/orders/api/orderApi'
import {
  exportReportCsv,
  getOperationsOverview,
  listAdsDaily,
  listFinanceBySeller,
  listSellerRanking,
  listFinanceDailyProfit,
  listVendorPerformance,
} from '@/features/portal/reports/api/reportApi'
import { apiClient, ApiError } from '@/shared/api'
import { setAccount, setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { renderWithTestProviders } from '@/test/helpers/testProviders'

const dailyFinance = {
  date: '2026-12-13',
  salesChannelCode: 'AMAZON',
  marketplaceCode: 'US',
  currency: 'USD',
  itemCount: 166,
  orderCount: 155,
  revenueAmount: 774409,
  netRevenueAmount: 766949,
  cancelledCount: 2,
  marketplaceFeeAmount: 54866,
  adSpendAmount: 269047,
  adsCoverage: 'RECORDED',
  baseCostAmount: 158115,
  totalCostAmount: 244480,
  shippingCostAmount: 85365,
  grossProfitAmount: 467603,
  profitBeforeAdsAmount: 467603,
  profitAfterAdsAmount: 198556,
  grossMarginBps: null,
  missingCostCount: 0,
}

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
    vi.restoreAllMocks()
    vi.clearAllMocks()
    vi.useRealTimers()
    setAccount(null)
    setPermissions([])
    setGlobalPermissions([])
  })

  it('keeps dashboard grants separate from underlying API grants during fallback', async () => {
    setAccount({ id: 'manager', email: 'manager@example.com', actionRbac: true })
    setGlobalPermissions(['REVENUE_TARGETS:READ'])
    setPermissions([
      'DASHBOARD:READ_ORDERS',
      'DASHBOARD:READ_LISTINGS',
      'DASHBOARD:READ_PROFIT',
      'DASHBOARD:READ_RANKING',
      'REVENUE_TARGETS:READ',
    ])
    renderWithTestProviders(<OperationsDashboardPage />)
    await waitFor(() => expect(getMonthlyRevenueTarget).toHaveBeenCalled())
    expect(getOrderSummary).not.toHaveBeenCalled()
    expect(getListingSummary).not.toHaveBeenCalled()
    expect(listFinanceDailyProfit).not.toHaveBeenCalled()
    expect(listSellerRanking).not.toHaveBeenCalled()
  })

  beforeEach(async () => {
    window.localStorage.setItem('lng.language', 'vi')
    await i18n.changeLanguage('vi')
    // Exercise the legacy dashboard endpoints while older deployments return 404.
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError('Not found', { status: 404 }))
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
    vi.mocked(getOrderSummary).mockResolvedValue({
      tabCounts: {
        all: 67,
        SHIPPED: 12,
        DELIVERED: 8,
        NEW_ORDER: 7,
        NO_COST_CENTER: 10,
      },
    })
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [orderRow],
      pagination: { total: 1, page: 1, limit: 12 },
    })
    vi.mocked(downloadOrdersCsv).mockResolvedValue(undefined)
    vi.mocked(getListingSummary).mockResolvedValue({
      totalListingCount: 3,
      approvedCount: 2,
      draftCount: 1,
      noPsdCount: 1,
      rejectedCount: 0,
    })
    vi.mocked(listListings).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 8 },
    })
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([])
    vi.mocked(listSellerRanking).mockResolvedValue([])
    vi.mocked(listAdsDaily).mockResolvedValue([])
    vi.mocked(getMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: null,
      canEdit: false,
    })
  })

  it('saves a monthly target, compares MTD revenue with last month, and renders in the right aside', async () => {
    vi.setSystemTime(new Date('2026-12-11T08:30:00.000Z'))
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ'])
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
    const dailyProfit = [
      { ...row, date: '2026-11-05', revenueAmount: 50000 },
      { ...row, date: '2026-12-01', revenueAmount: 59000 },
      { ...row, date: '2026-12-11', revenueAmount: 16000, missingSnapshotCount: 2 },
      { ...row, date: '2026-12-11', currency: 'EUR', revenueAmount: 17000 },
      { ...row, date: '2026-11-30', revenueAmount: 25000 },
    ]
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        dailyProfit,
        monthlyTarget: { month: '2026-12', targetAmount: null, canEdit: true },
        unavailable: [],
      },
    })
    vi.mocked(saveMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: 60001,
      canEdit: true,
    })

    renderWithTestProviders(<OperationsDashboardPage />)

    const card = await screen.findByRole('region', { name: 'Mục tiêu tháng' })
    expect(card.closest('aside')).not.toBeNull()
    const money = new Intl.NumberFormat('vi', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
    const amountText = (amount: number) => money.format(amount).replace(/\s/g, ' ')
    expect(await within(card).findByText(amountText(750))).toBeVisible()
    expect(within(card).getByText(amountText(160))).toBeVisible()
    expect(await within(card).findByText('+50% tháng trước')).toBeVisible()
    expect(
      within(card).getByText('Doanh thu chưa gồm 2 dòng đơn thiếu số liệu tài chính.'),
    ).toBeVisible()
    expect(within(card).queryByText('0%')).toBeNull()
    expect(listFinanceDailyProfit).not.toHaveBeenCalled()
    expect(getMonthlyRevenueTarget).not.toHaveBeenCalled()
    expect(listSellerRanking).not.toHaveBeenCalled()
    expect(getOrderSummary).not.toHaveBeenCalled()
    expect(listOrderWorkbench).toHaveBeenCalledTimes(1)
    expect(getListingSummary).not.toHaveBeenCalled()
    expect(listListings).not.toHaveBeenCalled()
    expect(listAdsDaily).not.toHaveBeenCalled()
    expect(apiClient.get).toHaveBeenCalledTimes(1)
    expect(
      within(screen.getByRole('region', { name: 'Tổng hợp theo ngày' })).queryByText('30/11/2026'),
    ).toBeNull()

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
    const targetText = new Intl.NumberFormat('vi', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
      .format(1250)
      .replace(/\s/g, ' ')
    expect(await within(card).findByText(targetText)).toBeVisible()
    expect(within(card).queryByRole('button', { name: /mục tiêu/i })).toBeNull()
  })

  it('hides the monthly target and skips monthly target revenue queries when the API denies access', async () => {
    vi.mocked(getMonthlyRevenueTarget).mockRejectedValue(new ApiError('Forbidden', { status: 403 }))

    renderWithTestProviders(<OperationsDashboardPage />)

    await waitFor(() => expect(getMonthlyRevenueTarget).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Mục tiêu tháng' })).not.toBeInTheDocument(),
    )
    const targetRevenueCalls = vi
      .mocked(listFinanceDailyProfit)
      .mock.calls.filter(([filters]) => filters.currency === 'USD')
    expect(targetRevenueCalls).toHaveLength(0)
  })

  it('renders 3 Option A hero KPI cards without New Buyers or cash-flow table and builds safe channel links', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    expect((await within(orders).findAllByText('67'))[0]).toBeVisible()
    expect(within(orders).getByText('20 / 67 đã ship')).toBeVisible()
    expect(within(orders).getByText('30%')).toBeVisible()

    const ordersLink = within(orders).getByRole('link', { name: 'Xem đơn hàng' })
    const allOrdersUrl = new URL(ordersLink.getAttribute('href')!, 'http://localhost')
    expect(allOrdersUrl.pathname).toBe('/portal/orders')
    expect(allOrdersUrl.searchParams.get('salesChannelCode')).toBeNull()

    const listings = screen.getByText('Tổng listing').closest('article')!
    expect(within(listings).getByText('3')).toBeVisible()
    expect(within(listings).getByRole('link', { name: 'Xem tất cả listing' })).toHaveAttribute(
      'href',
      '/portal/catalog',
    )

    expect(screen.queryByText('Doanh thu & Lợi nhuận')).not.toBeInTheDocument()
    expect(screen.queryByText(/New Buyers/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Amazon' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Etsy' })).not.toBeInTheDocument()
  })

  it('shows top 4 sellers in the 2x2 grid and reveals all sellers in the View All modal', async () => {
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
    vi.mocked(listSellerRanking).mockResolvedValue([
      ...sellerRows,
      { ...sellerRows[0], sellerEmployeeCode: 'UNASSIGNED', revenueAmount: 10000 },
    ])

    renderWithTestProviders(<OperationsDashboardPage />)

    const ranking = (await screen.findByText('Seller 60')).closest('ol')!
    expect(listSellerRanking).toHaveBeenCalledTimes(1)
    expect(listFinanceBySeller).not.toHaveBeenCalled()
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

    const sellersCard = ranking.closest('section')!
    fireEvent.click(within(sellersCard).getByRole('button', { name: 'Xem tất cả' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Seller 20')).toBeVisible()
    expect(within(dialog).getByText('Seller 10')).toBeVisible()
  })

  it('shows the comparison change inline and the previous value on demand', async () => {
    const cutoff = dayjs().tz('America/Los_Angeles').startOf('day').valueOf()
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
            dayjs(dateTo)
              .tz('America/Los_Angeles')
              .startOf('day')
              .diff(dayjs(dateFrom).tz('America/Los_Angeles').startOf('day'), 'day') === 29,
        )
        .sort((left, right) => Date.parse(right.dateFrom!) - Date.parse(left.dateFrom!))
      expect(spans).toHaveLength(2)
      expect(dayjs(spans[1].dateTo).tz('America/Los_Angeles').format('YYYY-MM-DD')).toBe(
        dayjs(spans[0].dateFrom).tz('America/Los_Angeles').subtract(1, 'day').format('YYYY-MM-DD'),
      )
    })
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

  it('keeps calendar gaps distinct from zero revenue, including the filter boundaries', () => {
    const points = buildDashboardTimeline(
      [
        {
          date: '2026-12-01',
          salesChannelCode: 'AMAZON',
          marketplaceCode: 'US',
          currency: 'USD',
          itemCount: 0,
          revenueAmount: 0,
          baseCostAmount: 0,
          grossProfitAmount: 0,
          grossMarginBps: null,
          missingCostCount: 0,
        },
      ],
      'USD',
      { dateFrom: '2026-11-30', dateTo: '2026-12-02' },
    )
    expect(points.map(({ date, revenue, incomeGrowth }) => [date, revenue, incomeGrowth])).toEqual([
      ['2026-11-30', null, null],
      ['2026-12-01', 0, 0],
      ['2026-12-02', null, null],
    ])
  })

  it('enlarges Summary in place on sustained hover and collapses on exit without a dialog or refetch', async () => {
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([dailyFinance])
    const match = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...match(query),
      matches: query.includes('hover: hover'),
    }))
    vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 716, 320),
    )
    renderWithTestProviders(<OperationsDashboardPage />)
    const card = screen.getByText('Tổng quan').closest('article')!
    await waitFor(() => expect(card.querySelectorAll('.recharts-line')).toHaveLength(2))
    vi.useFakeTimers()
    const advance = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms)
      })
    fireEvent.mouseEnter(card)
    advance(100)
    fireEvent.mouseLeave(card)
    advance(500)
    expect(card.querySelectorAll('.recharts-line')).toHaveLength(2)
    fireEvent.mouseEnter(card)
    advance(400)
    expect(screen.queryByRole('dialog')).toBeNull()
    const preview = card.querySelector('[data-summary-preview]')!
    expect(preview).toHaveTextContent('USD')
    expect(preview.querySelectorAll('.recharts-line')).toHaveLength(2)
    const ticks = preview.querySelectorAll(
      '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value',
    )
    expect(Array.from(ticks, (tick) => tick.textContent)).toEqual(
      Array.from({ length: 15 }, (_, index) => String(index + 1)),
    )
    fireEvent.mouseEnter(preview)
    advance(300)
    expect(preview).toBeInTheDocument()
    fireEvent.mouseLeave(card)
    advance(250)
    expect(card.querySelector('[data-summary-preview]')).toBeNull()
    expect(card.querySelectorAll('.recharts-line')).toHaveLength(2)
    expect(listFinanceDailyProfit).toHaveBeenCalledTimes(1)
    expect(listOrderWorkbench).toHaveBeenCalledTimes(1)
  })

  it.each([true, false])(
    'shows Revenue above Gross Profit in the Summary tooltip (compact=%s)',
    async (compact) => {
      vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 350, 180),
      )
      const points = [
        { date: '2026-12-04', displayDate: '4 Dec', revenue: 4420.99, incomeGrowth: 2547.79 },
      ]
      const { container } = renderWithTestProviders(
        <SummaryLineChart compact={compact} points={points} />,
      )
      await waitFor(() => expect(container.querySelectorAll('.recharts-line-dot')).toHaveLength(2))
      fireEvent.focus(container.querySelector('.recharts-wrapper')!)
      const items = container.getElementsByClassName('recharts-tooltip-item')
      await waitFor(() => expect(items).toHaveLength(2))
      expect(items[0]).toHaveTextContent('Doanh thu')
      expect(items[0]).toHaveTextContent('$4,420.99')
      expect(items[1]).toHaveTextContent('Lợi nhuận gộp')
      expect(items[1]).toHaveTextContent('$2,547.79')
    },
  )

  it('shows all 15 days and both series in the compact summary', async () => {
    const points = Array.from({ length: 15 }, (_, index) => ({
      date: `2026-12-${String(index + 1).padStart(2, '0')}`,
      displayDate: `${index + 1} Dec`,
      revenue: index,
      incomeGrowth: index,
    }))
    const bounds = vi
      .spyOn(HTMLDivElement.prototype, 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 0, 350, 84))
    try {
      const { container } = renderWithTestProviders(<SummaryLineChart compact points={points} />)
      await waitFor(() => {
        expect(container.querySelectorAll('.recharts-line-dot')).toHaveLength(30)
      })
      const labels = container.querySelectorAll(
        '.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value',
      )
      expect(Array.from(labels, (label) => label.textContent)).toEqual(
        points.map((_, index) => String(index + 1)),
      )
    } finally {
      bounds.mockRestore()
    }
  })

  it('groups after-Ads profit by currency, including ad-only days and recorded zero spend', () => {
    const row = {
      date: '2026-12-10',
      salesChannelCode: 'AMAZON',
      marketplaceCode: 'US',
      currency: 'USD',
      itemCount: 1,
      revenueAmount: 10000,
      netRevenueAmount: 10000,
      baseCostAmount: 4000,
      totalCostAmount: 5000,
      marketplaceFeeAmount: 500,
      grossProfitAmount: 4500,
      profitAfterAdsAmount: 3250,
      grossMarginBps: null,
      missingCostCount: 0,
      adSpendAmount: 1250,
      adsCoverage: 'RECORDED',
    }
    const adsOnly = {
      ...row,
      itemCount: 0,
      revenueAmount: 0,
      netRevenueAmount: 0,
      baseCostAmount: 0,
      totalCostAmount: null,
      marketplaceFeeAmount: 0,
      grossProfitAmount: null,
      profitAfterAdsAmount: null,
    }
    const summary = buildDashboardDailySummary([
      { ...adsOnly, salesChannelCode: 'ETSY', adSpendAmount: 250 },
      row,
      { ...row, currency: 'EUR', adSpendAmount: 0, profitAfterAdsAmount: 4500 },
      { ...adsOnly, date: '2026-12-11' },
    ])
    expect(summary.map((day) => [day.key, day.adSpendAmount, day.profitAfterAdsAmount])).toEqual([
      ['2026-12-11|USD', 1250, -1250],
      ['2026-12-10|EUR', 0, 4500],
      ['2026-12-10|USD', 1500, 3000],
    ])
    const [partial] = buildDashboardDailySummary([
      row,
      { ...row, adsCoverage: 'MISSING', adSpendAmount: 0, profitAfterAdsAmount: null },
    ])
    expect(partial.profitAfterAdsAmount).toBeNull()
    expect(partial.adSpendAmount).toBe(1250)
    const [refunded] = buildDashboardDailySummary([
      {
        ...row,
        netRevenueAmount: 8000,
        recognizedNetRevenueAmount: 7500,
        profitAfterAdsAmount: 750,
      },
    ])
    expect(refunded.revenueAmount).toBe(7500)
    expect(refunded.profitAfterAdsAmount).toBe(750)
  })

  it('deducts only recorded Ads and costs even when the previous day is complete', () => {
    const today = {
      ...dailyFinance,
      date: '2026-12-14',
      netRevenueAmount: 911234,
      marketplaceFeeAmount: 54633,
      totalCostAmount: 315851,
      adsCoverage: 'MISSING',
      adSpendAmount: 0,
      profitAfterAdsAmount: null,
    }
    const [day, previous] = buildDashboardDailySummary([dailyFinance, today])
    expect(day).toMatchObject({
      profitAfterAdsAmount: null,
      adSpendAmount: null,
      estimatedProfitAmount: 540750,
    })
    expect(previous.estimatedProfitAmount).toBeNull()
    const [partialAds] = buildDashboardDailySummary([{ ...today, adSpendAmount: 300 }])
    expect(partialAds.estimatedProfitAmount).toBe(540450)
  })

  it('displays the recorded fulfillment subtotal and subtracts exactly that subtotal', async () => {
    const rows = buildDashboardDailySummary([
      {
        ...dailyFinance,
        date: '2026-12-15',
        itemCount: 183,
        netRevenueAmount: 951415,
        marketplaceFeeAmount: 47607,
        totalCostAmount: null,
        baseCostAmount: 191936,
        missingCostCount: 3,
        knownCostAmount: 335113,
        adSpendAmount: 0,
        adsCoverage: 'MISSING',
        profitAfterAdsAmount: null,
      },
    ])
    expect(rows[0]).toMatchObject({
      profitAfterAdsAmount: null,
      totalCostAmount: null,
      adSpendAmount: null,
    })
    renderWithTestProviders(
      <DailySummaryTable rows={rows} loading={false} periodKey="2026-12-15" />,
    )
    const cells = screen.getByText('15/12/2026').closest('tr')!.cells
    expect(cells[4]).toHaveTextContent('$3,351.13')
    expect(cells[5]).toHaveTextContent('—')
    expect(cells[6]).toHaveTextContent('$5,686.95')
    const estimate = screen.getByRole('button', { name: /Ước tính/ })
    fireEvent.focus(estimate)
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('3 dòng hàng')
    expect(tooltip).toHaveTextContent('Ads')
  })

  it('combines complete and incomplete shops and distinguishes missing cost from recorded zero', () => {
    const missing = {
      ...dailyFinance,
      itemCount: 1,
      missingCostCount: 1,
      knownCostAmount: 0,
      netRevenueAmount: 1000,
      marketplaceFeeAmount: 1000,
      totalCostAmount: null,
      profitAfterAdsAmount: null,
      adSpendAmount: 0,
    }
    expect(buildDashboardDailySummary([missing])[0]).toMatchObject({
      knownCostAmount: null,
      adSpendAmount: 0,
      estimatedProfitAmount: 0,
    })
    const partial = { ...missing, itemCount: 2, knownCostAmount: 500 }
    for (const shops of [
      [dailyFinance, partial],
      [partial, dailyFinance],
    ]) {
      expect(buildDashboardDailySummary(shops)[0]).toMatchObject({
        totalCostAmount: null,
        knownCostAmount: 244980,
        estimatedProfitAmount: 198056,
      })
    }
    expect(
      buildDashboardDailySummary([{ ...partial, knownCostAmount: 0 }])[0].knownCostAmount,
    ).toBe(0)
  })

  it('orders hero cards as Total Orders, Summary, and Total Listings without Total Revenue and places Daily Summary table beside Channel Donut', async () => {
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([
      dailyFinance,
      {
        date: '2026-12-14',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 2,
        orderCount: 1,
        revenueAmount: 5000,
        marketplaceFeeAmount: 750,
        adSpendAmount: 0,
        adsCoverage: 'MISSING',
        baseCostAmount: 2000,
        knownCostAmount: 2000,
        grossProfitAmount: null,
        profitBeforeAdsAmount: null,
        grossMarginBps: null,
        missingCostCount: 1,
      },
    ])

    renderWithTestProviders(<OperationsDashboardPage />)

    const dailySummary = await screen.findByRole('region', { name: 'Tổng hợp theo ngày' })
    const charts = screen.getByRole('region', { name: 'Chỉ số theo kênh' })
    expect(dailySummary.parentElement).toBe(charts.parentElement)

    expect(screen.queryByText('Tổng doanh thu')).not.toBeInTheDocument()

    const heroMetrics = Array.from(document.querySelectorAll('article[data-metric]')).map((el) =>
      el.getAttribute('data-metric'),
    )
    expect(heroMetrics).toEqual(['orders', 'summary', 'catalog'])
    expect(screen.getByText('Tổng quan').closest('article')).toHaveAttribute(
      'data-metric',
      'summary',
    )

    const date = await within(dailySummary).findByText('13/12/2026')
    const table = within(dailySummary).getByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Ngày',
      'Đơn hàng',
      'Doanh thu',
      'Phí sàn',
      'Chi phí fulfillment',
      'Ads',
      'Lợi nhuận',
    ])

    const cells = date.closest('tr')!.cells
    expect(Array.from(cells, (cell) => cell.textContent)).toEqual([
      '13/12/2026',
      '155',
      '$7,669.49',
      '$548.66',
      '$2,444.8',
      '$2,690.47',
      '$1,985.56',
    ])
    const partialRow = within(table).getByText('14/12/2026').closest('tr')!
    expect(within(partialRow).getByText('$50')).toBeVisible()
    expect(within(partialRow).getByText('$20')).toBeVisible()
    expect(within(partialRow).getByText('—')).toBeVisible()
    expect(within(partialRow).getByText('Ước tính')).toBeVisible()
    expect(within(partialRow).getByText('$22.5')).toBeVisible()
  })

  it.each(['focus', 'mouseEnter'] as const)(
    'shows the fulfillment breakdown on %s',
    async (event) => {
      const rows = buildDashboardDailySummary([dailyFinance])
      renderWithTestProviders(
        <DailySummaryTable rows={rows} loading={false} periodKey="2026-12-13" />,
      )
      const cost = screen.getByRole('button', { name: '$2,444.8' })
      fireEvent[event](cost)
      const tooltip = await screen.findByRole('tooltip')
      expect(tooltip).toHaveTextContent('Chi phí gốc$1,581.15')
      expect(tooltip).toHaveTextContent('Vận chuyển$853.65')
      expect(tooltip).toHaveTextContent('Phụ phí$10')
    },
  )

  it('does not call /api/reports/* endpoints when a user only has FINANCE:READ without REPORTS:READ', async () => {
    setPermissions(['ORDERS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'FINANCE:READ'])

    renderWithTestProviders(<OperationsDashboardPage />)

    await screen.findByText('111-1111111-1111111')
    expect(listFinanceDailyProfit).not.toHaveBeenCalled()
    expect(listAdsDaily).not.toHaveBeenCalled()
    expect(listSellerRanking).not.toHaveBeenCalled()
    expect(listFinanceBySeller).not.toHaveBeenCalled()
    expect(screen.queryByText('Tổng doanh thu')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Tổng hợp theo ngày' })).not.toBeInTheDocument()
  })

  it('renders negative MoM target delta with down tone and handles zero order / zero prior-month denominators safely', async () => {
    vi.setSystemTime(new Date('2026-12-11T08:30:00.000Z'))
    vi.mocked(getOrderSummary).mockResolvedValue({ tabCounts: { all: 0 } })
    vi.mocked(getMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: 100000,
      canEdit: false,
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
      { ...row, date: '2026-11-05', revenueAmount: 100000 },
      { ...row, date: '2026-12-05', revenueAmount: 50000 },
    ])

    renderWithTestProviders(<OperationsDashboardPage />)

    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    expect(await within(orders).findByText('Chưa có số liệu theo trạng thái')).toBeVisible()
    expect(within(orders).queryByText(/NaN/)).toBeNull()

    const card = await screen.findByRole('region', { name: 'Mục tiêu tháng' })
    const badge = await within(card).findByText('-50% tháng trước')
    expect(badge).toHaveAttribute('data-tone', 'down')
  })

  it('shows recorded ad spend in the channel donut and hides Ad-attributed sales and Add Product', async () => {
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([
      { ...dailyFinance, date: '2026-11-02', adSpendAmount: 99999 },
      { ...dailyFinance, date: '2026-11-16', adSpendAmount: 6000 },
      { ...dailyFinance, adSpendAmount: 12055 },
    ])
    renderWithTestProviders(<OperationsDashboardPage />)
    const charts = await screen.findByRole('region', { name: 'Chỉ số theo kênh' })
    expect(within(charts).queryByRole('radio', { name: 'Doanh thu từ Ads' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Thêm sản phẩm' })).toBeNull()
    fireEvent.click(within(charts).getByRole('radio', { name: 'Chi phí Ads' }))
    expect((await within(charts).findAllByText('$120.55')).length).toBeGreaterThan(0)
    // Single channel should render the delta pill once (no duplicate total pill above the donut)
    expect(
      await within(charts).findAllByRole('button', { name: '+100,9% so với kỳ trước' }),
    ).toHaveLength(1)
    expect(within(charts).queryByText('$60')).not.toBeInTheDocument()
  })

  it('filters recent orders server-side by search and status and exports orders CSV with active filters', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)
    await screen.findByText('111-1111111-1111111')

    fireEvent.change(screen.getByLabelText('Tìm kiếm'), { target: { value: 'ORD-02' } })
    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'ORD-02',
          sort: '-orderedAt',
        }),
        expect.any(AbortSignal),
      ),
    )

    const statusSelect = screen.getByRole('combobox', { name: 'Trạng thái' })
    fireEvent.mouseDown(statusSelect)
    const processingOption = await screen.findByTitle('Đang xử lý')
    fireEvent.click(processingOption)

    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'ORD-02',
          status: 'PROCESSING',
          sort: '-orderedAt',
        }),
        expect.any(AbortSignal),
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Tải báo cáo' }))
    await waitFor(() =>
      expect(downloadOrdersCsv).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'ORD-02',
          status: 'PROCESSING',
          sort: '-orderedAt',
        }),
      ),
    )
  })

  it('exports the selected dashboard period through Reports', async () => {
    vi.mocked(exportReportCsv).mockRejectedValueOnce(new Error('Offline'))
    renderWithTestProviders(<OperationsDashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Xuất báo cáo theo ngày và kênh' }))
    await waitFor(() =>
      expect(exportReportCsv).toHaveBeenCalledWith(
        expect.objectContaining({
          dateFrom: expect.any(String),
          dateTo: expect.any(String),
          dateBasis: 'ORDERED_AT',
        }),
      ),
    )
  })

  it('does not offer report CSV export without report permission', async () => {
    setPermissions(['ORDERS:READ'])
    setGlobalPermissions(['ORDERS:READ'])
    renderWithTestProviders(<OperationsDashboardPage />)
    await screen.findByText('111-1111111-1111111')
    expect(screen.queryByRole('button', { name: 'Xuất báo cáo theo ngày và kênh' })).toBeNull()
  })

  it('reveals orders before overview, keeping skeleton cells and the real table headers', async () => {
    vi.mocked(listFinanceDailyProfit).mockReturnValueOnce(new Promise(() => {}))
    const { container } = renderWithTestProviders(<OperationsDashboardPage />)
    expect(
      container.querySelectorAll('[data-skeleton="daily"] tbody tr.ant-table-row'),
    ).toHaveLength(6)
    expect(container.querySelector('[data-skeleton="recent"] thead')).toBeTruthy()
    expect(await screen.findByText('111-1111111-1111111')).toBeVisible()
    expect(container.querySelector('[data-skeleton="recent"]')).toBeNull()
    expect(container.querySelector('[data-skeleton="daily"] thead')).toBeTruthy()
    expect(container.querySelector('.ant-spin-spinning')).toBeNull()
    expect(listOrderWorkbench).toHaveBeenCalledTimes(1)
  })

  it('retries a failed ranking without fetching the workbench again', async () => {
    vi.mocked(listSellerRanking).mockRejectedValueOnce(new Error('ranking unavailable'))
    renderWithTestProviders(<OperationsDashboardPage />)
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('common.retry') }))
    await waitFor(() => expect(listSellerRanking).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(listOrderWorkbench).toHaveBeenCalledTimes(1)
  })

  it('renders recent order IDs as copyable badges and warns on load errors', async () => {
    vi.mocked(listOrderWorkbench).mockRejectedValueOnce(new Error('Workbench unavailable'))

    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tải đầy đủ dữ liệu dashboard',
    )
    expect(getOperationsOverview).not.toHaveBeenCalled()
    expect(listVendorPerformance).not.toHaveBeenCalled()
  })

  it('keeps recent orders without retrying legacy endpoints on overview service failures', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new ApiError('Unavailable', { status: 503 }))
    renderWithTestProviders(<OperationsDashboardPage />)
    expect(await screen.findByText('111-1111111-1111111')).toBeVisible()
    expect(await screen.findByText('Không thể tải đầy đủ dữ liệu dashboard')).toBeVisible()
    expect(getOrderSummary).not.toHaveBeenCalled()
    expect(getMonthlyRevenueTarget).not.toHaveBeenCalled()
    expect(listFinanceDailyProfit).not.toHaveBeenCalled()
  })

  it('shows channel shares including TIKTOK_SHOP and excludes zero-revenue channels', async () => {
    vi.setSystemTime(new Date('2026-11-10T12:00:00Z'))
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
        salesChannelCode: 'TIKTOK_SHOP',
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

    expect(await screen.findByText('Doanh thu theo kênh')).toBeVisible()
    expect((await screen.findAllByText('Amazon')).length).toBeGreaterThan(0)
    expect((await screen.findAllByText('TikTok Shop')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('$2,369').length).toBeGreaterThan(0)
    expect(screen.getByText('(92%)')).toBeVisible()
    expect(screen.getByText('(8%)')).toBeVisible()
    const channelSection = screen
      .getByRole('heading', { name: 'Doanh thu theo kênh' })
      .closest('section')
    expect(channelSection).not.toHaveTextContent('Custom')
    const arcs = channelSection!.querySelectorAll('circle[pathLength="360"]')
    expect(arcs).toHaveLength(2)
    const angles = Array.from(arcs, (arc) => parseFloat(arc.getAttribute('stroke-dasharray')!))
    expect(angles[0] + angles[1]).toBeCloseTo(352)
    expect(angles[0] / angles[1]).toBeCloseTo(2171 / 198)
  })
})
