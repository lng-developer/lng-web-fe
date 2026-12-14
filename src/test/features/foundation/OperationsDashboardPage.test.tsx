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
import { ChannelCharts } from '@/features/foundation/OperationsDashboardFinancePanels'
import { getListingSummary, listListings } from '@/features/portal/catalog/api/catalogApi'
import type { OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { getOrderSummary, listOrderWorkbench } from '@/features/portal/orders/api/orderApi'
import {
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
import { getDefaultDateRange } from '@/shared/ui'
import { renderWithTestProviders } from '@/test/helpers/testProviders'

const formatUsd = (amount: number) =>
  new Intl.NumberFormat('vi', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
    .format(amount)
    .replace(/\s/g, ' ')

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

  it('saves a monthly target and measures progress using USD revenue after fees', async () => {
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
      { ...row, date: '2026-12-01', revenueAmount: 59000, marketplaceFeeAmount: 5000 },
      {
        ...row,
        date: '2026-12-11',
        revenueAmount: 16000,
        marketplaceFeeAmount: 1027,
        missingSnapshotCount: 2,
      },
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
    const revenue = within(within(card).getByText('Doanh thu sau phí sàn').parentElement!)
    expect(await revenue.findByText(formatUsd(689.73))).toBeVisible()
    const today = within(within(card).getByText('Hôm nay').parentElement!)
    expect(today.getByText(formatUsd(149.73))).toBeVisible()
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

    const editTarget = within(card).getByRole('button', { name: 'Nhập mục tiêu' })
    expect(editTarget.querySelector('.anticon-edit')).toBeTruthy()
    expect(editTarget).toHaveTextContent(/^$/)
    fireEvent.click(editTarget)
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
    expect(await within(card).findByText('114,95%')).toBeVisible()
    expect(saveMonthlyRevenueTarget).toHaveBeenCalledWith('2026-12', 60001)
    expect(within(card).getByRole('button', { name: 'Sửa mục tiêu' })).toHaveTextContent(/^$/)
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
    const targetText = formatUsd(1250)
    expect(await within(card).findByText(targetText)).toBeVisible()
    expect(within(card).queryByRole('button', { name: /mục tiêu/i })).toBeNull()
  })

  it('matches monthly and chart revenue after fees for the same period and channel', async () => {
    vi.setSystemTime(new Date('2026-12-07T11:00:00.000Z'))
    const permissions = ['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ']
    setPermissions(permissions)
    setGlobalPermissions(permissions)
    vi.mocked(getMonthlyRevenueTarget).mockResolvedValue({
      month: '2026-12',
      targetAmount: 100000,
      canEdit: false,
    })
    const row = {
      date: '2026-12-07',
      marketplaceCode: 'US',
      currency: 'USD',
      itemCount: 1,
      baseCostAmount: 0,
      grossProfitAmount: 0,
      grossMarginBps: null,
      missingCostCount: 0,
    }
    const rows = [
      { ...row, salesChannelCode: 'AMAZON', revenueAmount: 50000, marketplaceFeeAmount: 4975 },
      { ...row, salesChannelCode: 'ETSY', revenueAmount: 25000, marketplaceFeeAmount: 5000 },
      { ...row, date: '2026-11-20', salesChannelCode: 'AMAZON', revenueAmount: 10000 },
    ]
    vi.mocked(listFinanceDailyProfit).mockImplementation(
      async ({ dateFrom, dateTo, salesChannelCode }) =>
        rows.filter((row) => {
          const orderedAt = Date.parse(`${row.date}T10:00:00.000Z`)
          return (
            (!dateFrom || orderedAt >= Date.parse(dateFrom)) &&
            (!dateTo || orderedAt <= Date.parse(dateTo)) &&
            (!salesChannelCode || row.salesChannelCode === salesChannelCode)
          )
        }),
    )

    renderWithTestProviders(<OperationsDashboardPage />)

    const target = within(await screen.findByRole('region', { name: 'Mục tiêu tháng' }))
    const revenue = within(target.getByText('Doanh thu sau phí sàn').parentElement!)
    const chart = within(screen.getByRole('region', { name: 'Chỉ số theo kênh' }))
    expect(await target.findByText('65,03%')).toBeVisible()
    expect(revenue.getByText(formatUsd(650.25))).toBeVisible()
    expect(await chart.findByText(formatUsd(650.25))).toBeVisible()

    fireEvent.click(screen.getByRole('radio', { name: 'Amazon' }))
    expect(await target.findByText('45,03%')).toBeVisible()
    expect(target.getByText(/· Amazon · USD/)).toBeVisible()
    expect(target.getByText('Mục tiêu chung')).toBeVisible()
    expect(revenue.getByText(formatUsd(450.25))).toBeVisible()
    expect(await chart.findByText(formatUsd(450.25))).toBeVisible()

    fireEvent.click(screen.getByRole('radio', { name: 'Etsy' }))
    expect(await target.findByText('20%')).toBeVisible()
    expect(target.getByText(/· Etsy · USD/)).toBeVisible()
    expect(revenue.getByText(formatUsd(200))).toBeVisible()
    expect(await chart.findByText(formatUsd(200))).toBeVisible()
    expect(
      within(target.getByText('Hôm nay').parentElement!).getByText(formatUsd(200)),
    ).toBeVisible()

    fireEvent.click(screen.getByRole('radio', { name: 'Tất cả' }))
    expect(await target.findByText('65,03%')).toBeVisible()
    expect(target.getByText(/· Toàn hệ thống · USD/)).toBeVisible()

    const [start] = screen.getAllByRole('textbox', { name: 'Khoảng thời gian' })
    fireEvent.mouseDown(start)
    fireEvent.click(start)
    fireEvent.click(await screen.findByText('30 ngày gần nhất'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))

    expect(await chart.findByText(formatUsd(750.25))).toBeVisible()
    expect(revenue.getByText(formatUsd(650.25))).toBeVisible()
    expect(getMonthlyRevenueTarget).toHaveBeenCalledTimes(1)
  })

  it('hides the monthly target when the API denies access', async () => {
    vi.mocked(getMonthlyRevenueTarget).mockRejectedValue(new ApiError('Forbidden', { status: 403 }))

    renderWithTestProviders(<OperationsDashboardPage />)

    await waitFor(() => expect(getMonthlyRevenueTarget).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Mục tiêu tháng' })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('region', { name: 'Xếp hạng seller' })).toBeVisible()
    expect(listFinanceDailyProfit).not.toHaveBeenCalled()
  })

  it('shows the order total and counts for the busiest statuses', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const orders = (await screen.findByText('Tổng đơn hàng')).closest('article')!
    expect((await within(orders).findAllByText('67'))[0]).toBeVisible()
    expect(within(orders).getAllByText('10')).toHaveLength(3)
    expect(within(orders).getByRole('link', { name: 'Xem đơn hàng' })).toBeVisible()
  })

  it.each(['REPORTS:READ', 'FINANCE:READ'])(
    'opens the dashboard home with %s and no orders or catalog access',
    async (permission) => {
      setPermissions([permission])
      setGlobalPermissions([permission])

      renderWithTestProviders(<OperationsDashboardPage />)

      expect(await screen.findByRole('region', { name: 'Chỉ số theo kênh' })).toBeVisible()
      expect(screen.queryByRole('link', { name: 'Xem đơn hàng' })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Xem listing' })).not.toBeInTheDocument()
      expect(getOrderSummary).not.toHaveBeenCalled()
      expect(getListingSummary).not.toHaveBeenCalled()
    },
  )

  it('shows the top four sellers and opens the full list without fetching it again', async () => {
    setPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'REPORTS:READ', 'FINANCE:READ'])
    const sellerRows = [40, 60, 10, 50, 30, 20, 9, 8, 7, 6, 5, 0].map((revenue) => ({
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
      {
        ...sellerRows[0],
        sellerEmployeeCode: 'UNASSIGNED',
        sellerName: 'Unassigned seller',
        revenueAmount: 10000,
      },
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

    await waitFor(() => expect(listFinanceBySeller).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả' }))
    const dialog = await screen.findByRole('dialog')
    const sellerList = within(dialog)
    expect(sellerList.getByText('Tất cả seller')).toBeVisible()
    expect(sellerList.getByText('Seller 20')).toBeVisible()
    expect(sellerList.queryByText('Unassigned seller')).not.toBeInTheDocument()

    fireEvent.click(sellerList.getByRole('button', { name: i18n.t('common.pagination.lastPage') }))
    expect(sellerList.getByText('Seller 5')).toBeVisible()
    expect(sellerList.getByText('Seller 0')).toBeVisible()
    expect(sellerList.queryByText('Seller 60')).not.toBeInTheDocument()
    expect(listFinanceBySeller).toHaveBeenCalledTimes(2)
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

  it.each([
    ['vi', 'Tổng đơn hàng', '+747,47%', '+37.600%', '+21.400%'],
    ['en', 'Total orders', '+747.47%', '+37,600%', '+21,400%'],
  ])(
    'shows order comparisons with localized separators and up to two decimals (%s)',
    async (language, title, shippedChange, processingChange, trackingChange) => {
      await i18n.changeLanguage(language)
      const cutoff = Date.now() - 3 * 86_400_000
      vi.mocked(getOrderSummary).mockImplementation(async ({ dateTo }) => ({
        tabCounts:
          Date.parse(dateTo ?? '') < cutoff
            ? { all: 101, SHIPPED: 99, PROCESSING: 1, TRACKING_PENDING: 1 }
            : { all: 1431, SHIPPED: 839, PROCESSING: 377, TRACKING_PENDING: 215 },
      }))

      renderWithTestProviders(<OperationsDashboardPage />)

      const orders = within((await screen.findByText(title)).closest('article')!)
      expect(await orders.findByText(shippedChange)).toBeVisible()
      expect(orders.getByText(processingChange)).toBeVisible()
      expect(orders.getByText(trackingChange)).toBeVisible()
    },
  )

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

  it('clears both date bounds and loads the dashboard for all dates without a comparison', async () => {
    setPermissions(['ORDERS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'FINANCE:READ'])
    renderWithTestProviders(<OperationsDashboardPage />)

    const [start, end] = screen.getAllByRole('textbox', { name: 'Khoảng thời gian' })
    expect(start).not.toHaveValue('')
    expect(end).not.toHaveValue('')
    fireEvent.click(screen.getByRole('radio', { name: 'Etsy' }))
    fireEvent.click(screen.getByRole('button', { name: /^(clear|xóa)$/i }))

    expect(start).toHaveValue('')
    expect(end).toHaveValue('')
    expect(screen.getByText('Tất cả thời gian')).toBeVisible()
    const allDatesFilters = { dateFrom: undefined, dateTo: undefined, salesChannelCode: 'ETSY' }
    await waitFor(() => {
      expect(getOrderSummary).toHaveBeenLastCalledWith(expect.objectContaining(allDatesFilters))
      expect(listFinanceDailyProfit).toHaveBeenLastCalledWith(
        expect.objectContaining(allDatesFilters),
      )
    })
    const orders = screen.getByText('Tổng đơn hàng').closest('article')!
    expect(await within(orders).findByText('67')).toBeVisible()
    expect(
      within(orders).queryByRole('button', { name: /so với kỳ trước/i }),
    ).not.toBeInTheDocument()

    const href = screen.getByRole('link', { name: 'Xem đơn hàng' }).getAttribute('href')
    const params = new URL(href!, 'http://localhost').searchParams
    expect(params.get('dateFrom')).toBe('')
    expect(params.get('dateTo')).toBe('')
  })

  it('groups the monthly target above the seller ranking and omits the add product action', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const sidebar = within(screen.getByRole('complementary'))
    const target = await sidebar.findByRole('region', { name: 'Mục tiêu tháng' })
    const ranking = sidebar.getByRole('region', { name: 'Xếp hạng seller' })
    expect(target.nextElementSibling).toBe(ranking)
    expect(within(ranking).queryByRole('link')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /thêm sản phẩm|add product/i }),
    ).not.toBeInTheDocument()
  })

  it('expands the summary chart over adjacent cards on hover', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    const summaryChart = await screen.findByRole('group', { name: 'Tổng quan' })
    expect(summaryChart).toHaveAttribute('aria-expanded', 'false')

    fireEvent.mouseEnter(summaryChart)

    expect(summaryChart).toHaveAttribute('aria-expanded', 'true')
  })

  it('opens orders and listings for the selected channel, with the date range on orders', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)
    const [start] = await screen.findAllByRole('textbox', { name: 'Khoảng thời gian' })
    fireEvent.mouseDown(start)
    fireEvent.click(start)
    fireEvent.click(await screen.findByText('30 ngày gần nhất'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))

    const { dateFrom, dateTo } = getDefaultDateRange(30)
    const href = (name: string) =>
      new URL(screen.getByRole('link', { name }).getAttribute('href')!, 'http://localhost')

    for (const [label, workbenchChannel] of [
      ['Tất cả', 'amazon'],
      ['Amazon', 'amazon'],
      ['Etsy', 'etsy'],
    ] as const) {
      fireEvent.click(screen.getByRole('radio', { name: label }))
      const orders = href('Xem đơn hàng')
      const listings = href('Xem listing')

      expect(orders.pathname).toBe('/portal/orders')
      expect(orders.searchParams.get('salesChannelCode')).toBe(workbenchChannel)
      expect(listings.pathname).toBe(`/portal/listing/${workbenchChannel}`)
      expect(orders.searchParams.get('dateFrom')).toBe(dateFrom)
      expect(orders.searchParams.get('dateTo')).toBe(dateTo)
    }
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
        marketplaceFeeAmount: 780,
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
        marketplaceFeeAmount: 780,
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
    const table = within(screen.getByRole('region', { name: 'Phân tích đơn hàng' }))
    expect(await table.findByText(`≈ ${formatUsd(40)}`)).toBeVisible()
    expect(table.getByRole('cell', { name: '3' })).toBeVisible()
    expect(table.getByText(`≈ +${formatUsd(50.75)}`)).toBeVisible()
    expect(table.getByText('7,8 US$')).toBeVisible()
  })

  it('offers only net revenue and ad spend in the channel chart', async () => {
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
    expect(within(charts).getAllByRole('radio')).toHaveLength(2)
    expect(within(charts).getByRole('radio', { name: 'Sau phí sàn' })).toBeChecked()
    fireEvent.click(within(charts).getByRole('radio', { name: 'Chi phí Ads' }))
    expect(await within(charts).findByText(formatUsd(120))).toBeVisible()
    expect(within(charts).getByText('Amazon')).toBeVisible()
    expect(charts.querySelectorAll('.recharts-pie-sector')).toHaveLength(1)
    expect(
      await within(charts).findByRole('button', { name: '+100% so với kỳ trước' }),
    ).toBeVisible()
    expect(within(charts).queryByText(formatUsd(60))).not.toBeInTheDocument()
    expect(within(charts).getByRole('heading', { name: 'Chi phí Ads theo kênh' })).toBeVisible()
  })

  it('keeps a previously active channel visible to explain the change in the total', () => {
    renderWithTestProviders(
      <ChannelCharts
        charts={{
          revenue: [{ currency: 'USD', total: 110, data: [{ name: 'Amazon', value: 110 }] }],
          spend: [],
        }}
        previousCharts={{
          revenue: [
            {
              currency: 'USD',
              total: 125,
              data: [
                { name: 'Amazon', value: 100 },
                { name: 'Etsy', value: 25 },
              ],
            },
          ],
          spend: [],
        }}
        financeLoading={false}
        adsLoading={false}
      />,
    )
    const section = screen.getByRole('region', { name: 'Chỉ số theo kênh' })
    const chart = within(section)
    expect(chart.getByText('Tổng · USD')).toBeVisible()
    expect(chart.getByRole('button', { name: '-12% so với kỳ trước' })).toBeVisible()
    const [amazon, etsy] = chart.getAllByRole('listitem')
    expect(amazon).toHaveTextContent('Amazon')
    expect(within(amazon).getByRole('button', { name: '+10% so với kỳ trước' })).toBeVisible()
    expect(etsy).toHaveTextContent('Etsy')
    expect(within(etsy).getByText(formatUsd(0))).toBeVisible()
    expect(within(etsy).getByRole('button', { name: '-100% so với kỳ trước' })).toBeVisible()
    expect(section.querySelectorAll('.recharts-pie-sector')).toHaveLength(1)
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

  it('shows the dashboard filters without a report export action', async () => {
    renderWithTestProviders(<OperationsDashboardPage />)

    expect(await screen.findByRole('radio', { name: 'Amazon' })).toBeInTheDocument()
    expect(screen.getAllByRole('textbox', { name: 'Khoảng thời gian' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /xuất báo cáo|export report/i })).toBeNull()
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

  it('charts revenue after marketplace fees in the current and previous periods', async () => {
    setPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    setGlobalPermissions(['ORDERS:READ', 'CATALOG:READ', 'REPORTS:READ', 'FINANCE:READ'])
    const cutoff = Date.now() - 3 * 86_400_000
    const rows = [
      {
        date: '2026-11-06',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 20,
        revenueAmount: 217100,
        marketplaceFeeAmount: 37100,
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
    ]
    vi.mocked(listFinanceDailyProfit).mockImplementation(async ({ dateTo }) =>
      Date.parse(dateTo ?? '') < cutoff
        ? [{ ...rows[0], marketplaceFeeAmount: 57100 }, ...rows.slice(1)]
        : rows,
    )

    renderWithTestProviders(<OperationsDashboardPage />)

    expect(screen.queryByText('Tổng quan doanh thu')).not.toBeInTheDocument()
    const channelSection = screen.getByRole('region', { name: 'Chỉ số theo kênh' })
    const chart = within(channelSection)
    expect(await chart.findByText(formatUsd(1998))).toBeVisible()
    expect(chart.getByRole('heading', { name: 'Doanh thu sau phí sàn theo kênh' })).toBeVisible()
    expect(chart.getByText('Amazon')).toBeVisible()
    expect(chart.getByText(formatUsd(1800))).toBeVisible()
    expect(chart.getByText('90,09%')).toBeVisible()
    expect(chart.getByText('Etsy')).toBeVisible()
    expect(chart.getByText(formatUsd(198))).toBeVisible()
    expect(chart.getByText('9,91%')).toBeVisible()
    expect(await chart.findByRole('button', { name: '+11,12% so với kỳ trước' })).toBeVisible()
    const slices = channelSection.querySelectorAll('.recharts-pie-sector')
    expect(slices).toHaveLength(2)
    fireEvent.mouseEnter(slices[1])
    await waitFor(() => {
      const tooltip = channelSection.querySelector('.recharts-tooltip-wrapper')
      expect(tooltip).toBeVisible()
      expect(tooltip).toHaveTextContent('Etsy')
      expect(tooltip).toHaveTextContent(formatUsd(198))
    })
    expect(channelSection).not.toHaveTextContent('Custom')
  })
})
