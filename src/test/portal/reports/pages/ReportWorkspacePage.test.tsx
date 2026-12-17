import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  getBuyerInsights,
  getOperationsOverview,
  getReportFilterOptions,
  listAdsDaily,
  listAdsSellerDaily,
  listChannelPerformance,
  listFinanceBySeller,
  listFinanceByTeam,
  listFinanceCoverage,
  listFinanceDaily,
  listFinanceDailyProfit,
  listFinanceOrderProfitability,
  listFinanceSellerDaily,
  listVendorPerformance,
  type SellerDailyProfit,
} from '@/features/portal/reports/api/reportApi'
import { listFinanceSnapshots } from '@/features/portal/finance/api/financeApi'
import { buildRevenueTrend } from '@/features/portal/reports/pages/reportTrend'
import { ReportWorkspacePage } from '@/features/portal/reports/pages/ReportWorkspacePage'
import { ApiError } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'
import { setAccount } from '@/shared/auth/session'
import { queryClient } from '@/shared/query/queryClient'
import { TimeZoneSwitch } from '@/shared/theme/TimeZoneSwitch'
import { DEFAULT_REPORT_TIMEZONE, useReportTimeZone } from '@/shared/theme/useReportTimeZone'

const { accountState } = vi.hoisted(() => ({
  accountState: { current: null as unknown as Record<string, unknown> },
}))

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: (routeId: string) =>
    routeId === 'workspace' ? accountState.current : undefined,
}))
vi.mock('@/features/portal/reports/api/reportApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/reports/api/reportApi')>()),
  getBuyerInsights: vi.fn(),
  getOperationsOverview: vi.fn(),
  getReportFilterOptions: vi.fn(),
  listAdsDaily: vi.fn(),
  listAdsSellerDaily: vi.fn(),
  listChannelPerformance: vi.fn(),
  listFinanceBySeller: vi.fn(),
  listFinanceCoverage: vi.fn(),
  listFinanceSellerDaily: vi.fn(),
  listFinanceByTeam: vi.fn(),
  listFinanceDaily: vi.fn(),
  listFinanceDailyProfit: vi.fn(),
  listFinanceOrderProfitability: vi.fn(),
  listVendorPerformance: vi.fn(),
}))
vi.mock('@/features/portal/finance/api/financeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/finance/api/financeApi')>()),
  listFinanceFilterOptions: vi.fn().mockResolvedValue({
    channels: ['AMAZON', 'ETSY'],
    marketplaces: ['US'],
    sellers: [],
    teams: [],
    departments: [],
  }),
  listFinanceSnapshots: vi.fn().mockResolvedValue({
    items: [],
    pagination: { total: 0, page: 1, limit: 20 },
    summaryByCurrency: [],
  }),
}))

describe('ReportWorkspacePage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    accountState.current = {
      account: { id: 'account-1', email: 'report@lng.co', mustChangePassword: false },
      roles: [],
      permissions: ['REPORTS:READ'],
      scopes: [],
      profileSetupRequired: false,
    }
    queryClient.clear()
    vi.mocked(listFinanceSnapshots).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 20 },
      summaryByCurrency: [],
    })
    vi.mocked(listFinanceOrderProfitability).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 20 },
      summaryByCurrency: [],
    })
    await i18n.changeLanguage('en')
    vi.mocked(getReportFilterOptions).mockResolvedValue({
      channels: [],
      marketplaces: [],
      sellers: [],
      teams: [],
      departments: [],
      shops: [],
    })
    vi.mocked(listFinanceDaily).mockResolvedValue([])
    vi.mocked(listAdsSellerDaily).mockResolvedValue([])
    vi.mocked(listFinanceDailyProfit).mockResolvedValue([
      {
        date: '2026-08-01',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 2,
        revenueAmount: 10000,
        baseCostAmount: 4000,
        grossProfitAmount: 5000,
        grossMarginBps: 5000,
        missingCostCount: 0,
        adSpendAmount: 1000,
        netProfitAmount: 4000,
      },
      {
        date: '2026-08-01',
        salesChannelCode: 'ETSY',
        marketplaceCode: 'US',
        currency: 'USD',
        itemCount: 1,
        revenueAmount: 5000,
        baseCostAmount: 2000,
        grossProfitAmount: 2500,
        grossMarginBps: 5000,
        missingCostCount: 0,
        adSpendAmount: 500,
        netProfitAmount: 2000,
      },
      {
        date: '2026-08-01',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'CA',
        currency: 'CAD',
        itemCount: 1,
        revenueAmount: 8000,
        baseCostAmount: 3000,
        grossProfitAmount: 3500,
        grossMarginBps: 4375,
        missingCostCount: 0,
        adSpendAmount: 0,
        netProfitAmount: 3500,
      },
    ])
    vi.mocked(getBuyerInsights).mockResolvedValue({
      knownBuyerCount: 8,
      newBuyerCount: 3,
      returningBuyerCount: 5,
      repeatBuyerCount: 2,
      unidentifiedOrderCount: 1,
      totalOrderCount: 10,
    })
    vi.mocked(getOperationsOverview).mockResolvedValue({
      orderItemsByStatus: {},
      productionByStatus: {},
      productionBlockers: {},
      vendorSubmissionsByStatus: {},
      shipmentsByStatus: {},
    })
    vi.mocked(listFinanceBySeller).mockResolvedValue([])
    vi.mocked(listFinanceCoverage).mockResolvedValue([
      {
        currency: 'USD',
        itemCount: 10,
        actualCount: 3,
        estimatedCount: 5,
        incompleteCostCount: 2,
        missingDateCount: 1,
        latestCalculatedAt: '2026-09-08T00:00:00.000Z',
      },
    ])
    vi.mocked(listFinanceSellerDaily).mockResolvedValue([])
    vi.mocked(listFinanceByTeam).mockResolvedValue([])
    vi.mocked(listAdsDaily).mockResolvedValue([])
    vi.mocked(listChannelPerformance).mockResolvedValue([])
    vi.mocked(listVendorPerformance).mockResolvedValue({ items: [] })
  })

  afterEach(() => {
    cleanup()
    setAccount(null)
    useReportTimeZone.getState().setTimeZone(DEFAULT_REPORT_TIMEZONE)
  })

  const renderReport = (path = '/portal/reports') =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppProviders>
          <Routes>
            <Route
              path="/portal/reports/:salesChannelCode?/:reportView?"
              element={<ReportWorkspacePage />}
            />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )

  it('opens daily finance with only READ_DAILY and skips seller and filter requests', async () => {
    setAccount({
      id: 'daily',
      email: 'daily@example.test',
      actionRbac: true,
      permissions: ['REPORTS:READ_DAILY'],
    })
    renderReport()
    expect(await screen.findByRole('tab', { name: 'Daily finance' })).toBeVisible()
    await waitFor(() => expect(listFinanceDaily).toHaveBeenCalledTimes(1))
    expect(listFinanceBySeller).not.toHaveBeenCalled()
    expect(getReportFilterOptions).not.toHaveBeenCalled()
  })

  it('preserves report filters and calendar days when switching time zones', async () => {
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
    render(
      <MemoryRouter
        initialEntries={[
          '/portal/reports?dateFrom=2026-11-21&dateTo=2026-11-27&shopId=shop-1&sellerEmployeeCode=J2503&currency=USD',
        ]}
      >
        <AppProviders>
          <TimeZoneSwitch />
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )
    await waitFor(() =>
      expect(listFinanceBySeller).toHaveBeenCalledWith(
        expect.objectContaining({
          dateFrom: '2026-11-20T17:00:00.000Z',
          dateTo: '2026-11-27T16:59:59.999Z',
          timeZone: 'Asia/Ho_Chi_Minh',
          shopId: 'shop-1',
          sellerEmployeeCode: 'J2503',
          currency: 'USD',
        }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.queryByRole('link', { name: 'Order P&L' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /switch to US Pacific/ }))
    await waitFor(() =>
      expect(listFinanceBySeller).toHaveBeenLastCalledWith(
        expect.objectContaining({
          dateFrom: '2026-11-21T08:00:00.000Z',
          dateTo: '2026-11-28T07:59:59.999Z',
          timeZone: 'America/Los_Angeles',
        }),
        expect.any(AbortSignal),
      ),
    )
    expect(listFinanceBySeller).toHaveBeenCalledTimes(2)
  })

  it('reinterprets saved full-day Vietnam links in Pacific time', async () => {
    useReportTimeZone.getState().setTimeZone('America/Los_Angeles')
    renderReport(
      '/portal/reports?dateFrom=2026-11-20T17:00:00.000Z&dateTo=2026-11-27T16:59:59.999Z',
    )
    await waitFor(() =>
      expect(listFinanceBySeller).toHaveBeenCalledWith(
        expect.objectContaining({
          dateFrom: '2026-11-21T08:00:00.000Z',
          dateTo: '2026-11-28T07:59:59.999Z',
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('loads seller profitability immediately with the default seven-day period', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() => expect(listFinanceBySeller).toHaveBeenCalledTimes(1))
    const initialFilters = vi.mocked(listFinanceBySeller).mock.calls[0][0]
    expect(dayjs(initialFilters.dateTo).diff(dayjs(initialFilters.dateFrom), 'day')).toBe(6)
  })

  it('retries a failed seller summary and shows zero totals only after a successful response', async () => {
    vi.mocked(listFinanceBySeller).mockRejectedValueOnce(
      new ApiError('Unavailable', { status: 403 }),
    )
    renderReport()

    expect(await screen.findByText('Report data could not be loaded.')).toBeVisible()
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()
    expect(screen.queryByText('Sellers')).not.toBeInTheDocument()
    expect(await screen.findByText('Actual · USD')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('$0.00')).toBeVisible()
    expect(screen.getByText('Sellers')).toBeVisible()
    expect(screen.queryByText('Report data could not be loaded.')).not.toBeInTheDocument()
    expect(listFinanceCoverage).toHaveBeenCalledTimes(1)
  })

  it('aborts an unfinished report request when leaving the workspace', async () => {
    vi.mocked(listFinanceBySeller).mockImplementationOnce(() => new Promise(() => {}))
    const view = renderReport()

    await waitFor(() => expect(listFinanceBySeller).toHaveBeenCalledOnce())
    const [, signal] = vi.mocked(listFinanceBySeller).mock.calls[0]
    view.unmount()

    expect(signal?.aborted).toBe(true)
  })

  it('retries a failed daily seller report independently of the summary', async () => {
    vi.mocked(listFinanceSellerDaily).mockRejectedValueOnce(
      new ApiError('Unavailable', { status: 403 }),
    )
    renderReport()

    expect(await screen.findByText('$0.00')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Daily detail' }))
    expect(await screen.findByText('Report data could not be loaded.')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('No data', { ignore: 'title' })).toBeVisible()
    expect(listFinanceBySeller).toHaveBeenCalledTimes(1)
  })

  it('shows the coverage failure alongside the available seller summary', async () => {
    vi.mocked(listFinanceCoverage).mockRejectedValueOnce(
      new ApiError('Unavailable', { status: 403 }),
    )
    renderReport()

    const coverage = (await screen.findByRole('heading', { name: 'Data coverage' })).closest(
      '.ant-card',
    ) as HTMLElement
    expect(await within(coverage).findByText('Report data could not be loaded.')).toBeVisible()
    expect(await screen.findByText('$0.00')).toBeVisible()

    fireEvent.click(within(coverage).getByRole('button', { name: 'Retry' }))

    expect(await within(coverage).findByText('Actual · USD')).toBeVisible()
    expect(listFinanceBySeller).toHaveBeenCalledTimes(1)
  })

  it('keeps successful channel data visible when daily ads fail', async () => {
    vi.mocked(listAdsDaily).mockRejectedValueOnce(new ApiError('Unavailable', { status: 403 }))
    vi.mocked(listChannelPerformance).mockResolvedValueOnce([
      {
        salesChannelCode: 'ETSY',
        marketplaceCode: 'US',
        currency: 'USD',
        spendAmount: 1000,
        attributedSalesAmount: 3000,
        impressions: 100,
        clicks: 10,
        attributedOrdersCount: 1,
        newBuyerCount: 1,
        ctrBps: 1000,
        conversionBps: 1000,
        cpaAmount: 1000,
      },
    ])
    renderReport()

    fireEvent.click(screen.getByRole('tab', { name: 'Ads & attribution' }))
    const adsTab = within(await screen.findByRole('tabpanel', { name: 'Ads & attribution' }))
    const dailyAds = (await adsTab.findByRole('heading', { name: 'Daily ad performance' })).closest(
      '.ant-card',
    ) as HTMLElement
    expect(await within(dailyAds).findByText('Report data could not be loaded.')).toBeVisible()
    expect(adsTab.queryByText('$0.00')).not.toBeInTheDocument()
    expect(await adsTab.findByText('ETSY · US')).toBeVisible()

    fireEvent.click(within(dailyAds).getByRole('button', { name: 'Retry' }))

    expect(await adsTab.findAllByText('$0.00')).toHaveLength(2)
    expect(listChannelPerformance).toHaveBeenCalledTimes(1)
  })

  it('shows a retry instead of a zero order count when order profitability fails', async () => {
    vi.mocked(listFinanceOrderProfitability).mockRejectedValueOnce(
      new ApiError('Unavailable', { status: 403 }),
    )
    renderReport('/portal/reports/amazon/order-cost')

    expect(await screen.findByText('Unable to load order profitability')).toBeVisible()
    expect(screen.queryByText('0 orders')).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('0 orders')).toBeVisible()
    expect(screen.getByRole('table')).toBeVisible()
  })

  it('aborts an outdated order profitability request when the order search changes', async () => {
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
    vi.mocked(listFinanceOrderProfitability).mockImplementationOnce(() => new Promise(() => {}))
    renderReport('/portal/reports/amazon/order-cost')

    await waitFor(() => expect(listFinanceOrderProfitability).toHaveBeenCalledOnce())
    const [, signal] = vi.mocked(listFinanceOrderProfitability).mock.calls[0]
    fireEvent.change(screen.getByPlaceholderText('Search order ID'), { target: { value: 'A-123' } })

    await waitFor(() => expect(listFinanceOrderProfitability).toHaveBeenCalledTimes(2))
    expect(signal?.aborted).toBe(true)
    act(() => useReportTimeZone.getState().setTimeZone('America/Los_Angeles'))
    await waitFor(() => expect(listFinanceOrderProfitability).toHaveBeenCalledTimes(3))
    expect(listFinanceOrderProfitability).toHaveBeenLastCalledWith(
      expect.objectContaining({
        salesChannelCode: 'AMAZON',
        search: 'A-123',
        page: 1,
        timeZone: 'America/Los_Angeles',
      }),
      expect.any(AbortSignal),
    )
    const active = vi.mocked(listFinanceOrderProfitability).mock.calls.at(-1)?.[0]
    expect(active).not.toHaveProperty('dateFrom')
    expect(active).not.toHaveProperty('dateTo')
    fireEvent.change(screen.getByPlaceholderText('Search order ID'), { target: { value: '' } })
    await waitFor(() =>
      expect(listFinanceOrderProfitability).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: undefined,
          dateFrom: expect.stringMatching(/T0[78]:00:00\.000Z$/),
          dateTo: expect.any(String),
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('retries failed order filter options without reloading order profitability', async () => {
    vi.mocked(getReportFilterOptions).mockRejectedValueOnce(
      new ApiError('Unavailable', { status: 403 }),
    )
    renderReport('/portal/reports/amazon/order-cost')

    const filterError = await screen.findByRole('alert')
    expect(filterError).toHaveTextContent('Report filter options could not be loaded.')
    expect(await screen.findByText('0 orders')).toBeVisible()
    expect(screen.getByRole('table')).toBeVisible()

    fireEvent.click(within(filterError).getByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(getReportFilterOptions).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(filterError).not.toBeInTheDocument())
    expect(listFinanceOrderProfitability).toHaveBeenCalledOnce()
  })

  it('distinguishes a failed team comparison from an empty result', async () => {
    vi.mocked(listFinanceByTeam).mockRejectedValueOnce(new ApiError('Unavailable', { status: 403 }))
    renderReport()

    fireEvent.click(screen.getByRole('tab', { name: 'Team comparison' }))
    expect(await screen.findByText('Report data could not be loaded.')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('No data', { ignore: 'title' })).toBeVisible()
  })

  it('keeps employee ads filters available when the report fails', async () => {
    vi.mocked(listAdsSellerDaily).mockRejectedValueOnce(
      new ApiError('Unavailable', { status: 403 }),
    )
    renderReport('/portal/reports/amazon/ads')

    expect(await screen.findByText('Report data could not be loaded.')).toBeVisible()
    expect(screen.getByLabelText('Campaign status')).toBeVisible()
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findAllByText('$0.00')).toHaveLength(2)
  })

  it('loads Amazon order cost per order with the channel filter locked by its route', async () => {
    render(
      <MemoryRouter initialEntries={['/portal/reports/amazon/order-cost']}>
        <AppProviders>
          <Routes>
            <Route
              path="/portal/reports/:salesChannelCode/:reportView"
              element={<ReportWorkspacePage />}
            />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(listFinanceOrderProfitability).toHaveBeenCalledWith(
        expect.objectContaining({ salesChannelCode: 'AMAZON' }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.queryByText('Sales channel')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Ads & attribution' })).not.toBeInTheDocument()
  })

  it('loads Amazon daily employee ads with the channel filter locked by its route', async () => {
    render(
      <MemoryRouter initialEntries={['/portal/reports/amazon/ads']}>
        <AppProviders>
          <Routes>
            <Route
              path="/portal/reports/:salesChannelCode/:reportView"
              element={<ReportWorkspacePage />}
            />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(listAdsSellerDaily).toHaveBeenCalledWith(
        expect.objectContaining({ salesChannelCode: 'AMAZON' }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.queryByText('Sales channel')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Campaign status')).toBeVisible()
    expect(screen.getByLabelText('Ads attribution')).toBeVisible()
    expect(screen.queryByRole('tab', { name: 'Seller profitability' })).not.toBeInTheDocument()
  })

  it('loads Amazon net P&L with the channel filter locked by its route', async () => {
    const today = dayjs().tz(DEFAULT_REPORT_TIMEZONE)
    const sellerRows = Array.from(
      { length: 9 },
      (_, index): SellerDailyProfit => ({
        date: today.format('YYYY-MM-DD'),
        sellerEmployeeCode: `seller-${index + 1}`,
        sellerName: index === 0 ? 'Đặng Thành Trung' : `Seller ${index + 1}`,
        currency: 'USD',
        itemCount: 2,
        orderCount: 2,
        revenueAmount: 10000,
        baseCostAmount: 4000,
        totalCostAmount: index === 8 ? null : 4800,
        additionalFulfillmentCostAmount: 800,
        marketplaceFeeAmount: 500,
        refundAmount: 1200,
        discountAmount: 800,
        taxAmount: 0,
        grossProfitAmount: 3500,
        operatingCostAmount: 500,
        adSpendAmount: 1000,
        netProfitAmount: index === 8 ? null : 2000,
        partialNetProfitAmount: index === 8 ? 1500 : 2000,
        netMarginBps: index === 8 ? null : 2000,
        missingCostCount: index === 8 ? 1 : 0,
      }),
    )
    vi.mocked(listFinanceSellerDaily).mockResolvedValueOnce(sellerRows)

    render(
      <MemoryRouter initialEntries={['/portal/reports/amazon/sales']}>
        <AppProviders>
          <Routes>
            <Route
              path="/portal/reports/:salesChannelCode/:reportView"
              element={<ReportWorkspacePage />}
            />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(listFinanceSellerDaily).toHaveBeenCalledWith(
        expect.objectContaining({ salesChannelCode: 'AMAZON' }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.queryByText('Sales channel')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Campaign status')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Ads attribution')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Seller profitability' })).not.toBeInTheDocument()
    const adjustments = (await screen.findAllByText('R&C')).find((element) =>
      element.closest('[class*="metricCard"]'),
    )!
    expect(screen.queryByLabelText('Department')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /More filters/ }))
    expect(screen.getByLabelText('Department')).toBeInTheDocument()
    const discount = screen
      .getAllByText('Discount')
      .find((element) => element.closest('[class*="metricCard"]'))
    expect(adjustments).toBeInTheDocument()
    expect(discount).toBeUndefined()
    expect(screen.queryByText('Adjustments')).not.toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Profit comparison' })).toBeInTheDocument()
    expect(screen.getAllByText('Đặng Thành Trung')).toHaveLength(2)
    expect(screen.getAllByText('Seller 9').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('$15.00')).not.toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { name: 'Daily seller P&L · USD' }),
    ).toBeInTheDocument()
    const detail = within(screen.getByRole('region', { name: 'Daily seller P&L · USD' }))
    expect(detail.getByRole('columnheader', { name: 'Type' })).toBeInTheDocument()
    expect(detail.getByRole('columnheader', { name: 'Total' })).toBeInTheDocument()
    expect(
      detail.getByRole('columnheader', {
        name: new RegExp(today.subtract(6, 'day').format('DD/MM')),
      }),
    ).toBeInTheDocument()
    expect(
      detail.getByRole('columnheader', { name: new RegExp(today.format('DD/MM')) }),
    ).toBeInTheDocument()
  }, 15_000)

  it('does not show a scrollbar for a short seller comparison', async () => {
    vi.mocked(listFinanceSellerDaily).mockResolvedValueOnce(
      (
        [
          ['seller-1', 'Alex', 740195],
          ['seller-2', 'Mai', 500705],
        ] as Array<[string, string, number]>
      ).map(([sellerEmployeeCode, sellerName, revenueAmount]) => ({
        date: '2026-09-01',
        sellerEmployeeCode,
        sellerName,
        currency: 'USD',
        itemCount: 2,
        orderCount: 2,
        revenueAmount,
        baseCostAmount: 400000,
        totalCostAmount: 480000,
        additionalFulfillmentCostAmount: 80000,
        marketplaceFeeAmount: 50000,
        refundAmount: 0,
        discountAmount: 0,
        taxAmount: 0,
        grossProfitAmount: 200000,
        operatingCostAmount: 50000,
        adSpendAmount: 100000,
        netProfitAmount: 50000,
        partialNetProfitAmount: 50000,
        netMarginBps: 1000,
        missingCostCount: 0,
      })),
    )

    render(
      <MemoryRouter initialEntries={['/portal/reports/amazon/sales']}>
        <AppProviders>
          <Routes>
            <Route
              path="/portal/reports/:salesChannelCode/:reportView"
              element={<ReportWorkspacePage />}
            />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )

    const chart = await screen.findByRole('group', { name: 'Profit comparison' })
    fireEvent.click(within(chart).getByRole('button', { name: 'Revenue' }))
    expect(chart.querySelector('[class*="profitComparisonRowsScrollable"]')).toBeNull()
  })

  it('shows finance coverage beside seller profitability without mixing it into profit totals', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Data coverage' })).toBeInTheDocument()
    await waitFor(() => expect(listFinanceCoverage).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Actual · USD')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('loads daily ads performance after opening the sales tab', async () => {
    useReportTimeZone.getState().setTimeZone('America/Los_Angeles')
    vi.mocked(listAdsDaily).mockResolvedValueOnce([
      {
        reportDate: '2026-08-01T00:00:00.000Z',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        spendAmount: 1200,
        attributedSalesAmount: 4800,
        impressions: 1000,
        clicks: 50,
        attributedOrdersCount: 4,
        ctrBps: 500,
        conversionBps: 800,
        cpaAmount: 300,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('tab', { name: 'Ads & attribution' }))

    expect(await screen.findByRole('heading', { name: 'Daily ad performance' })).toBeInTheDocument()
    expect(listAdsDaily).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Aug 1, 2026')).toBeInTheDocument()
  })

  it('keeps spend, sales, ROAS and CPA separate for each Ads currency', async () => {
    vi.mocked(listAdsDaily).mockResolvedValueOnce(
      (
        [
          ['USD', 'US', 1000, 4000, 2],
          ['USD', 'GB', 500, 2000, 3],
          ['CAD', 'CA', 900, 2000, 3],
          [null, 'AU', 90000, 90000, 1],
        ] as const
      ).map(
        ([
          currency,
          marketplaceCode,
          spendAmount,
          attributedSalesAmount,
          attributedOrdersCount,
        ]) => ({
          reportDate: '2026-08-01',
          salesChannelCode: 'AMAZON',
          marketplaceCode,
          currency,
          spendAmount,
          attributedSalesAmount,
          attributedOrdersCount,
          impressions: 100,
          clicks: 10,
          ctrBps: 1000,
          conversionBps: 1000,
          cpaAmount: spendAmount / attributedOrdersCount,
        }),
      ),
    )
    renderReport()

    fireEvent.click(screen.getByRole('tab', { name: 'Ads & attribution' }))
    const ads = within(await screen.findByRole('tabpanel', { name: 'Ads & attribution' }))
    const usd = within(await ads.findByRole('region', { name: 'USD' }))
    const cad = within(ads.getByRole('region', { name: 'CAD' }))

    for (const amount of ['$15.00', '$60.00', '4.00x', '$3.00']) {
      expect(usd.getByText(amount)).toBeVisible()
    }
    for (const amount of ['CA$9.00', 'CA$20.00', '2.22x', 'CA$3.00']) {
      expect(cad.getByText(amount)).toBeVisible()
    }
    expect(
      ads.getByText('Some ad amounts are unavailable because their currency is missing.'),
    ).toBeVisible()
    expect(ads.queryByText('$900.00')).not.toBeInTheDocument()
  })

  it('lets both ads tables use the full report width', async () => {
    vi.mocked(listAdsDaily).mockResolvedValueOnce([
      {
        reportDate: '2026-08-01',
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        currency: 'USD',
        spendAmount: 1200,
        attributedSalesAmount: 4800,
        impressions: 1000,
        clicks: 50,
        attributedOrdersCount: 4,
        ctrBps: 500,
        conversionBps: 800,
        cpaAmount: 300,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('tab', { name: 'Ads & attribution' }))

    const dailyCard = (
      await screen.findByRole('heading', { name: 'Daily ad performance' })
    ).closest('.ant-card') as HTMLElement
    const acquisitionCard = screen
      .getByRole('heading', { name: 'Channel acquisition' })
      .closest('.ant-card') as HTMLElement

    expect(dailyCard.querySelector('table')).not.toHaveStyle({ width: '880px' })
    expect(acquisitionCard.querySelector('table')).not.toHaveStyle({ width: '640px' })
  })

  it('loads the seller-day P&L matrix only after selecting daily detail', async () => {
    vi.mocked(listFinanceSellerDaily).mockResolvedValueOnce([
      {
        date: dayjs().tz(DEFAULT_REPORT_TIMEZONE).format('YYYY-MM-DD'),
        sellerEmployeeCode: 'seller-1',
        sellerName: 'Alex',
        currency: 'USD',
        itemCount: 1,
        orderCount: 3,
        revenueAmount: 10000,
        baseCostAmount: 4000,
        totalCostAmount: 4500,
        additionalFulfillmentCostAmount: 500,
        marketplaceFeeAmount: 1500,
        refundAmount: 0,
        discountAmount: 0,
        taxAmount: 0,
        grossProfitAmount: 4500,
        operatingCostAmount: 3000,
        adSpendAmount: 800,
        adsCoverage: 'RECORDED',
        netProfitAmount: 700,
        netMarginBps: 700,
        missingCostCount: 0,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(
      screen.queryByRole('heading', { name: 'How profit is calculated' }),
    ).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Daily detail' }))
    expect(await screen.findByRole('heading', { name: 'Daily seller P&L' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How profit is calculated' })).toBeInTheDocument()
    expect(
      screen.getAllByRole('table').some((table) => table.closest('[class*="dailyTable"]')),
    ).toBe(true)
    expect(screen.getByText('Product cost')).toBeInTheDocument()
    expect(screen.getAllByText('Profit before ads').length).toBeGreaterThanOrEqual(1)
    expect(await screen.findByText('Additional fulfillment')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Recognized revenue minus marketplace fees and effective fulfillment cost. Refunds and discounts are already deducted.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Tax')).not.toBeInTheDocument()
    expect(screen.getByText('Tax is excluded from revenue and P&L.')).toBeInTheDocument()
    const dailyTable = screen.getByText('Product cost').closest('table')
    expect(dailyTable).not.toBeNull()
    expect(within(dailyTable as HTMLTableElement).getByText('Orders')).toBeInTheDocument()
    expect(within(dailyTable as HTMLTableElement).getAllByText('3', { exact: true })).toHaveLength(
      2,
    )
    expect(
      screen.getByText(
        'Profit before ads minus advertising and operating costs. Missing coverage remains unavailable.',
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByText('Alex')).toHaveLength(1)
    expect(listFinanceSellerDaily).toHaveBeenCalledTimes(1)
  })

  it('places export in the filter bar', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const filters = await screen.findByRole('group', { name: 'Report filters' })
    expect(within(filters).getByTestId('reports-tab-actions')).toHaveTextContent('Export CSV')
  })

  it('opens on seller profitability with a profit comparison chart', async () => {
    vi.mocked(listFinanceBySeller).mockResolvedValueOnce([
      {
        sellerEmployeeCode: 'seller-1',
        sellerName: 'Alex',
        currency: 'USD',
        itemCount: 3,
        revenueAmount: 10000,
        baseCostAmount: 4000,
        grossProfitAmount: 5000,
        operatingCostAmount: 1000,
        netProfitAmount: 4000,
        netMarginBps: 4000,
        missingCostCount: 0,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('tab', { name: 'Seller profitability' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(await screen.findByRole('heading', { name: 'Profit comparison' })).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'How profit is calculated' }),
    ).not.toBeInTheDocument()
    expect((await screen.findAllByText('Alex')).length).toBeGreaterThan(1)
  })

  it('keeps the chart incomplete when only a known-cost subtotal exists', async () => {
    vi.mocked(listFinanceBySeller).mockResolvedValueOnce([
      {
        sellerEmployeeCode: 'seller-1',
        sellerName: 'Alex',
        currency: 'USD',
        itemCount: 3,
        revenueAmount: 10000,
        baseCostAmount: 4000,
        grossProfitAmount: null,
        partialGrossProfitAmount: 3200,
        costedItemCount: 2,
        operatingCostAmount: 0,
        netProfitAmount: null,
        netMarginBps: null,
        grossMarginBps: null,
        missingCostCount: 1,
      } as unknown as Awaited<ReturnType<typeof listFinanceBySeller>>[number],
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect((await screen.findAllByText('Alex')).length).toBeGreaterThan(0)
    const chart = screen.getByRole('img', { name: 'Profit comparison' })
    expect(within(chart).queryByText('$32.00')).not.toBeInTheDocument()
    expect(within(chart).queryByText('$0.00')).not.toBeInTheDocument()
  })

  it('groups long date ranges into weekly revenue points', () => {
    const rows = Array.from({ length: 61 }, (_, index) => ({
      date: dayjs('2026-01-01').add(index, 'day').format('YYYY-MM-DD'),
      salesChannelCode: 'AMAZON',
      marketplaceCode: 'US',
      currency: 'USD',
      itemCount: 1,
      revenueAmount: 100,
      baseCostAmount: 40,
      grossProfitAmount: 50,
      grossMarginBps: 5000,
      missingCostCount: 0,
    }))

    const trend = buildRevenueTrend(rows, '2026-01-01', '2026-03-02')

    expect(trend).toHaveLength(10)
    expect(trend.reduce((total, point) => total + point.value, 0)).toBe(6100)
  })

  it('sorts seller metrics from their column headers', async () => {
    vi.mocked(listFinanceBySeller).mockResolvedValue([
      {
        sellerEmployeeCode: 'J2501',
        sellerName: 'Higher revenue',
        currency: 'USD',
        itemCount: 5,
        revenueAmount: 20000,
        baseCostAmount: 9000,
        grossProfitAmount: 10000,
        operatingCostAmount: 1000,
        netProfitAmount: 9000,
        netMarginBps: 4500,
        missingCostCount: 0,
      },
      {
        sellerEmployeeCode: 'J2502',
        sellerName: 'Lower revenue',
        currency: 'USD',
        itemCount: 2,
        revenueAmount: 10000,
        baseCostAmount: 4000,
        grossProfitAmount: 5000,
        operatingCostAmount: 1000,
        netProfitAmount: 4000,
        netMarginBps: 4000,
        missingCostCount: 0,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )
    const sellerCard = (await screen.findByRole('heading', { name: 'Seller P&L' })).closest(
      '.ant-card',
    ) as HTMLElement | null
    expect(sellerCard).not.toBeNull()
    fireEvent.click(within(sellerCard!).getByRole('columnheader', { name: 'Revenue' }))

    await waitFor(() => {
      const rows = within(sellerCard!).getAllByRole('row')
      expect(rows[1]).toHaveTextContent('Lower revenue')
      expect(rows[2]).toHaveTextContent('Higher revenue')
    })
  })

  it('shows attributed Ads spend beside seller net profit', async () => {
    vi.mocked(listFinanceBySeller).mockResolvedValueOnce([
      {
        sellerEmployeeCode: 'J2508',
        sellerName: 'Ads seller',
        currency: 'USD',
        itemCount: 1,
        revenueAmount: 12000,
        baseCostAmount: 5000,
        grossProfitAmount: 6000,
        operatingCostAmount: 3000,
        adSpendAmount: 800,
        adsCoverage: 'RECORDED',
        netProfitAmount: 2200,
        netMarginBps: 1833,
        missingCostCount: 0,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )
    const sellerCard = (await screen.findByRole('heading', { name: 'Seller P&L' })).closest(
      '.ant-card',
    ) as HTMLElement
    expect(within(sellerCard).getByRole('columnheader', { name: 'Ad spend' })).toBeVisible()
    expect(await within(sellerCard).findByText('$8.00')).toBeVisible()
  })

  it('shows ads spend in team performance', async () => {
    vi.mocked(listFinanceByTeam).mockResolvedValueOnce([
      {
        teamId: 'team-sales',
        teamCode: 'SALES',
        teamName: 'Sales',
        departmentName: 'Commercial',
        sellerEmployeeCode: null,
        sellerName: null,
        currency: 'USD',
        itemCount: 0,
        revenueAmount: 0,
        baseCostAmount: 0,
        grossProfitAmount: 0,
        operatingCostAmount: 0,
        adSpendAmount: 291,
        adsCoverage: 'RECORDED',
        netProfitAmount: -291,
        netMarginBps: null,
        missingCostCount: 0,
        activeSellerCount: 1,
      },
    ])

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'Team comparison' }))

    const teamCard = (await screen.findByRole('heading', { name: 'Team performance' })).closest(
      '.ant-card',
    ) as HTMLElement
    expect(within(teamCard).getByRole('columnheader', { name: 'Ad spend' })).toBeVisible()
    expect(await within(teamCard).findByText('$2.91')).toBeVisible()
  })

  it('does not request unsupported operational aggregates for a team-only reader', async () => {
    accountState.current = {
      ...accountState.current,
      permissions: [],
      scopes: [
        {
          assignmentId: 'a1',
          scopeType: 'team',
          scopeId: 'team-1',
          resourceId: 'team-1',
          roles: [],
          permissions: ['REPORTS:READ'],
        },
      ],
    }

    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() => expect(listFinanceBySeller).toHaveBeenCalledTimes(1))
    expect(listFinanceDaily).not.toHaveBeenCalled()
    expect(getOperationsOverview).not.toHaveBeenCalled()
  })

  it('allows navigating to the order profitability tab directly from the main reports page', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <ReportWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const orderProfitabilityTab = screen.getByRole('tab', { name: 'Order profitability' })
    expect(orderProfitabilityTab).toBeInTheDocument()
    fireEvent.click(orderProfitabilityTab)

    await waitFor(() =>
      expect(listFinanceOrderProfitability).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(AbortSignal),
      ),
    )
  })
})
