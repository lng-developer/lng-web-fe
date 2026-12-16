import { MemoryRouter, useLocation } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  getOrderFinanceSummary,
  getOrderItemFinanceSnapshot,
  listFinanceFilterOptions,
  listFinanceSnapshots,
  listSettlements,
  recalculateOrder,
} from '@/features/portal/finance/api/financeApi'
import { financeKeys } from '@/features/portal/finance/api/financeKeys'
import { FinanceCurrencySummary } from '@/features/portal/finance/components/FinanceCurrencySummary'
import { FinanceWorkspacePage } from '@/features/portal/finance/pages/FinanceWorkspacePage'
import { listShops } from '@/features/portal/shops/api/shopApi'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { DEFAULT_REPORT_TIMEZONE, useReportTimeZone } from '@/shared/theme/useReportTimeZone'

const { accountState } = vi.hoisted(() => ({
  accountState: { current: null as unknown as Record<string, unknown> },
}))

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => accountState.current,
}))
vi.mock('@/features/portal/finance/api/financeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/finance/api/financeApi')>()),
  listFinanceFilterOptions: vi.fn(),
  listFinanceSnapshots: vi.fn(),
  listSettlements: vi.fn(),
  getOrderFinanceSummary: vi.fn(),
  getOrderItemFinanceSnapshot: vi.fn(),
  recalculateOrder: vi.fn(),
}))
vi.mock('@/features/portal/shops/api/shopApi', () => ({
  listShops: vi.fn(),
}))

function LocationProbe() {
  const location = useLocation()
  return <output aria-label="Current location">{location.pathname + location.search}</output>
}

function renderPage(initialEntry = '/portal/finance') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AppProviders>
        <FinanceWorkspacePage />
        <LocationProbe />
      </AppProviders>
    </MemoryRouter>,
  )
}

function mockViewport(initialWidth: number) {
  let width = initialWidth
  const originalMatchMedia = window.matchMedia
  const listeners = new Map<EventListenerOrEventListenerObject, string>()
  const matches = (query: string) => {
    const limit = Number(query.match(/\d+/)?.[0])
    return query.includes('max-width') ? width <= limit : width >= limit
  }

  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...originalMatchMedia(query),
    matches: matches(query),
    addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.set(listener, query)
    },
    removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.delete(listener)
    },
  }))

  return (nextWidth: number) => {
    width = nextWidth
    act(() => {
      listeners.forEach((media, listener) => {
        if (typeof listener === 'function') {
          listener({ matches: matches(media), media } as MediaQueryListEvent)
        }
      })
    })
  }
}

describe('FinanceWorkspacePage', () => {
  let resizeViewport: ReturnType<typeof mockViewport>

  it('requests order grouping and expands scoped item rows', async () => {
    const data = await listFinanceSnapshots({})
    const item = data.items[0]
    vi.mocked(listFinanceSnapshots).mockResolvedValue({
      ...data,
      items: [
        {
          ...item,
          id: 'group',
          rowType: 'ORDER',
          orderItemId: null,
          productTitle: null,
          children: [
            { ...item, id: 'child-1', productTitle: 'First item' },
            { ...item, id: 'child-2', orderItemId: 'item-2', productTitle: 'Second item' },
          ],
        },
      ],
    })
    renderPage()
    await waitFor(() =>
      expect(listFinanceSnapshots).toHaveBeenCalledWith(
        expect.objectContaining({ groupBy: 'ORDER' }),
        expect.any(AbortSignal),
      ),
    )
    fireEvent.click(await screen.findByRole('button', { name: /expand row/i }))
    expect(await screen.findByText('Second item')).toBeInTheDocument()
  })
  beforeEach(async () => {
    resizeViewport = mockViewport(1440)
    accountState.current = {
      account: { id: 'account-1', email: 'finance@lng.co', mustChangePassword: false },
      roles: [],
      permissions: ['FINANCE:READ'],
      scopes: [],
      profileSetupRequired: false,
    }
    queryClient.clear()
    await i18n.changeLanguage('en')
    vi.mocked(listFinanceSnapshots).mockResolvedValue({
      items: [
        {
          id: 'snapshot-1',
          orderId: 'order-1',
          orderItemId: 'item-1',
          shopId: 'shop-1',
          externalOrderId: 'ORDER-100',
          salesChannelCode: 'AMAZON',
          marketplaceCode: 'AMAZON_US',
          seller: { employeeCode: 'J2508', name: 'Seller One' },
          team: { name: 'Sales A', code: 'SALE_A' },
          department: { name: 'Sales', code: 'SALE' },
          revenue: {
            customerPaidAmount: 10000,
            feeAmount: 900,
            feeSource: 'ESTIMATED_5_PERCENT',
            refundAmount: 200,
            discountAmount: 300,
            currency: 'USD',
          },
          cost: {
            baseCostAmount: 4000,
            totalCostAmount: 4500,
            costLines: [],
            costStatus: 'PRESENT',
            missingCostReason: 'COST_ESTIMATE_NOT_AVAILABLE',
          },
          margin: { grossProfitAmount: 4100, grossMarginBps: 4100 },
          orderPnl: null,
          snapshotStatus: 'ESTIMATED',
          calculatedAt: '2026-08-03T03:00:00.000Z',
          calculationHistory: [],
        },
      ],
      pagination: { total: 120, page: 1, limit: 20 },
      summaryByCurrency: [
        {
          currency: 'USD',
          orderCount: 64,
          revenueAmount: 10000,
          marketplaceFeeAmount: 1000,
          refundAmount: 200,
          discountAmount: 100,
          baseCostAmount: 5000,
          additionalFulfillmentCostAmount: 1000,
          knownCostAmount: 6000,
          totalCostAmount: 6000,
          profitAmount: 4000,
          grossMarginBps: 4000,
          missingCostCount: 0,
        },
        {
          currency: 'VND',
          orderCount: 12,
          revenueAmount: 25000000,
          marketplaceFeeAmount: 2000000,
          refundAmount: 0,
          discountAmount: 0,
          baseCostAmount: 16000000,
          additionalFulfillmentCostAmount: 4000000,
          knownCostAmount: 18000000,
          totalCostAmount: 20000000,
          profitAmount: 5000000,
          grossMarginBps: 2000,
          missingCostCount: 1,
        },
      ],
    })
    vi.mocked(listFinanceFilterOptions).mockResolvedValue({
      channels: ['AMAZON'],
      marketplaces: ['AMAZON_US'],
      sellers: [{ employeeCode: 'J2508', name: 'Nguyễn An' }],
      teams: [{ id: 'team-id', code: 'SALE_A', name: 'Sales A' }],
      departments: [{ id: 'department-id', code: 'SALE', name: 'Sales' }],
    })
    vi.mocked(listSettlements).mockResolvedValue({
      items: [
        {
          id: 'settlement-1',
          settlementId: '55521020702',
          shopId: 'shop-1',
          salesChannelCode: 'AMAZON',
          marketplaceCode: 'US',
          currency: 'USD',
          periodStartAt: '2026-09-05T00:00:00.000Z',
          periodEndAt: '2026-09-06T00:00:00.000Z',
          depositAt: '2026-09-07T00:00:00.000Z',
          totalAmount: 96215,
          ledgerSummary: {
            inflowAmount: 130929,
            outflowAmount: -34714,
            netAmount: 96215,
            payoutAmount: 96215,
            ledgerNetAmount: 96215,
            cashVarianceAmount: 0,
            lineCount: 10,
            linkedCount: 8,
            linkCoverageBps: 8000,
          },
        },
      ],
      summaryByCurrency: [
        { currency: 'USD', settlementCount: 1, totalAmount: 96215, netSettlementAmount: 96215 },
      ],
      pagination: { total: 1, page: 1, limit: 10 },
    })
    vi.mocked(listShops).mockResolvedValue({
      items: [
        {
          id: 'shop-1',
          name: 'Evermore LLC',
          currency: 'USD',
          status: 'ACTIVE',
          createdAt: '',
          updatedAt: '',
        },
      ],
      pagination: { total: 1, page: 1, limit: 100 },
    })
    vi.mocked(getOrderFinanceSummary).mockResolvedValue({
      orderId: 'order-1',
      itemCount: 1,
      currency: 'USD',
      customerPaidAmount: 10000,
      baseCostAmount: 4000,
      totalCostAmount: 4500,
      grossProfitAmount: 4100,
      grossMarginBps: 4100,
      missingCostCount: 0,
      snapshots: [
        {
          ...(await vi.mocked(listFinanceSnapshots)({})).items[0],
          orderPnl: {
            marketplaceFeeAmount: 900,
            refundAmount: 200,
            discountAmount: 300,
            baseCostAmount: 4000,
            additionalFulfillmentCostAmount: 500,
            totalCostAmount: 4500,
            totalDeductionAmount: 5900,
            profitAmount: 4100,
          },
          calculationHistory: [
            {
              calculatedAt: '2026-08-03T03:00:00.000Z',
              snapshotStatus: 'ESTIMATED',
              costStatus: 'PRESENT',
              missingCostReason: null,
            },
          ],
        },
      ],
    })
    vi.mocked(recalculateOrder).mockResolvedValue({})
    vi.mocked(getOrderItemFinanceSnapshot).mockResolvedValue({
      id: 'snapshot-1',
      orderId: 'order-1',
      orderItemId: 'item-1',
      shopId: 'shop-1',
      externalOrderId: 'ORDER-100',
      salesChannelCode: 'AMAZON',
      marketplaceCode: 'AMAZON_US',
      seller: { employeeCode: 'J2508', name: 'Seller One' },
      team: { name: 'Sales A', code: 'SALE_A' },
      department: { name: 'Sales', code: 'SALE' },
      revenue: {
        customerPaidAmount: 10000,
        feeAmount: 900,
        feeSource: 'ESTIMATED_15_PERCENT',
        refundAmount: 200,
        discountAmount: 300,
        currency: 'USD',
      },
      cost: {
        baseCostAmount: 4000,
        totalCostAmount: 4500,
        costLines: [{ code: 'BASE', label: 'Base product', amount: 4000 }],
        costStatus: 'PRESENT',
        missingCostReason: null,
      },
      margin: { grossProfitAmount: 4100, grossMarginBps: 4100 },
      orderPnl: null,
      snapshotStatus: 'ESTIMATED',
      profitStatus: 'ESTIMATED',
      costRate: { version: 2, effectiveFrom: '2026-08-01T00:00:00.000Z' },
      evidence: {
        sourceReferences: [
          {
            sourceKind: 'FEE',
            sourceRef: 'transactions.csv',
            importBatchId: 'batch-1',
          },
        ],
      },
      calculatedAt: '2026-08-03T03:00:00.000Z',
      calculationHistory: [],
    })
  })

  afterEach(() => {
    cleanup()
    useReportTimeZone.getState().setTimeZone(DEFAULT_REPORT_TIMEZONE)
    queryClient.clear()
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('shows every currency summary without exposing option IDs', async () => {
    renderPage()

    expect(await screen.findByText('USD')).toBeVisible()
    expect(screen.getByText('VND')).toBeVisible()
    fireEvent.mouseDown(screen.getByLabelText('Team'))
    const teamOptions = await screen.findAllByText('Sales A')
    expect(teamOptions.some((element) => element.closest('.ant-select-item-option'))).toBe(true)
  })

  it('applies readable team and channel filters to the snapshot query', async () => {
    renderPage()
    await screen.findByText('USD')

    fireEvent.mouseDown(screen.getByLabelText('Sales channel'))
    const channelOptions = await screen.findAllByText('AMAZON')
    fireEvent.click(channelOptions.find((element) => element.closest('.ant-select-item-option'))!)
    fireEvent.mouseDown(screen.getByLabelText('Team'))
    const teamOptions = await screen.findAllByText('Sales A')
    fireEvent.click(teamOptions.find((element) => element.closest('.ant-select-item-option'))!)

    await waitFor(() =>
      expect(listFinanceSnapshots).toHaveBeenLastCalledWith(
        expect.objectContaining({
          salesChannelCode: 'AMAZON',
          teamId: 'team-id',
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('keeps primary filters visible and preserves advanced selections at narrow and wide widths', async () => {
    resizeViewport(390)
    renderPage('/portal/finance?teamId=team-id')

    const toggle = await screen.findByRole('button', { name: 'Advanced filters (1 active)' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('textbox', { name: 'Search Order ID' })).toBeVisible()
    expect(screen.getAllByLabelText('Order date')).toHaveLength(2)
    expect(screen.getByRole('combobox', { name: 'Sales channel' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Shop' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Cost status' })).toBeVisible()
    expect(screen.queryByRole('combobox', { name: 'Team' })).toBeNull()

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const team = screen.getByRole('combobox', { name: 'Team' })
    const panelId = toggle.getAttribute('aria-controls')!
    expect(document.getElementById(panelId)).toContainElement(team)

    fireEvent.click(toggle)
    expect(screen.queryByRole('combobox', { name: 'Team' })).toBeNull()
    expect(screen.getByLabelText('Current location')).toHaveTextContent('teamId=team-id')

    resizeViewport(1440)
    expect(screen.queryByRole('button', { name: /Advanced filters/ })).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Team' })).toBeVisible()

    resizeViewport(768)
    expect(screen.getByRole('button', { name: /Advanced filters/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByRole('combobox', { name: 'Team' })).toBeNull()
    expect(screen.getByLabelText('Current location')).toHaveTextContent('teamId=team-id')
  })

  it('cancels a pending snapshot request when the search changes', async () => {
    const firstResponse = await listFinanceSnapshots({})
    const fetchSnapshots = vi.mocked(listFinanceSnapshots)
    fetchSnapshots.mockClear()
    fetchSnapshots.mockImplementationOnce(() => new Promise(() => undefined))
    const { getByPlaceholderText } = renderPage()

    await waitFor(() => expect(fetchSnapshots).toHaveBeenCalledTimes(1))
    const initialSignal = fetchSnapshots.mock.calls[0][1]
    expect(initialSignal?.aborted).toBe(false)
    fetchSnapshots.mockResolvedValueOnce(firstResponse)
    fireEvent.change(getByPlaceholderText('Search Order ID'), { target: { value: 'ORDER-200' } })

    await waitFor(() =>
      expect(fetchSnapshots).toHaveBeenLastCalledWith(
        expect.objectContaining({ externalOrderId: 'ORDER-200' }),
        expect.any(AbortSignal),
      ),
    )
    expect(initialSignal?.aborted).toBe(true)
  })

  it('returns to the first page with the new search in the same request', async () => {
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
    const fetchSnapshots = vi.mocked(listFinanceSnapshots)
    renderPage()

    const lastPage = await screen.findByRole('button', { name: 'Last page' })
    await waitFor(() => expect(lastPage).toBeEnabled())
    fireEvent.click(lastPage)
    await waitFor(() =>
      expect(fetchSnapshots).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 12, limit: 10 }),
        expect.any(AbortSignal),
      ),
    )
    queryClient.removeQueries({ queryKey: financeKeys.snapshots(), type: 'inactive' })
    fetchSnapshots.mockClear()

    fireEvent.change(screen.getByPlaceholderText('Search Order ID'), {
      target: { value: 'ORDER-200' },
    })
    await waitFor(() =>
      expect(fetchSnapshots).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, externalOrderId: 'ORDER-200' }),
        expect.any(AbortSignal),
      ),
    )
    expect(fetchSnapshots.mock.calls).toHaveLength(1)
    act(() => useReportTimeZone.getState().setTimeZone('America/Los_Angeles'))
    await waitFor(() =>
      expect(fetchSnapshots).toHaveBeenLastCalledWith(
        expect.objectContaining({
          externalOrderId: 'ORDER-200',
          dateFrom: expect.stringMatching(/T0[78]:00:00\.000Z$/),
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('keeps shop, status, and fee source within existing table cells', async () => {
    renderPage()

    expect(await screen.findByText('Evermore LLC')).toBeVisible()
    expect(screen.getAllByText('Missing cost').length).toBeGreaterThan(0)
    expect(screen.getByText('Estimated 5%')).toBeVisible()
  })

  it('renders USD with a single symbol', async () => {
    renderPage()

    await screen.findByText('USD')
    expect(screen.getAllByText('$100.00')).not.toHaveLength(0)
    expect(screen.queryByText(/US\$/)).not.toBeInTheDocument()
  })

  it('uses semantic shared metric cards for the finance summary', async () => {
    renderPage()

    await screen.findByText('USD')
    expect(document.querySelectorAll('[data-icon="dollar-circle"]')).toHaveLength(2)
    expect(document.querySelectorAll('[data-icon="wallet"]')).toHaveLength(4)
    expect(document.querySelectorAll('[data-icon="rise"]')).toHaveLength(2)
    expect(document.querySelectorAll('[data-icon="exclamation-circle"]')).toHaveLength(2)
  })

  it('shows known cost separately from an incomplete total cost', async () => {
    renderPage()

    expect(await screen.findAllByText('Known cost')).toHaveLength(2)
  })

  it('offers a collapsed cost and deductions breakdown for every currency', async () => {
    renderPage()

    expect(await screen.findAllByText('Cost & deductions')).toHaveLength(2)
    fireEvent.click(screen.getAllByText('Cost & deductions')[0])
    expect(await screen.findByText('Additional fulfillment cost')).toBeInTheDocument()
  })

  it('shows only the fulfillment cost above base cost in the summary breakdown', async () => {
    render(
      <AppProviders>
        <FinanceCurrencySummary
          summaries={[
            {
              currency: 'USD',
              orderCount: 1,
              revenueAmount: 15925,
              marketplaceFeeAmount: 2390,
              refundAmount: 0,
              discountAmount: 0,
              baseCostAmount: 4470,
              additionalFulfillmentCostAmount: 500,
              knownCostAmount: 4970,
              totalCostAmount: 4970,
              profitAmount: 8565,
              grossMarginBps: 5378,
              missingCostCount: 0,
            },
          ]}
        />
      </AppProviders>,
    )

    fireEvent.click(screen.getByText('Cost & deductions'))

    expect(await screen.findByText('$5.00')).toBeInTheDocument()
  })

  it('shows the marketplace filter on desktop and puts export in the profitability header', async () => {
    renderPage()

    await screen.findByText('USD')
    expect(screen.getByLabelText('Marketplace')).toBeInTheDocument()
    expect(screen.getByText('Export CSV').closest('.ant-card-head')).not.toBeNull()
  })

  it('opens an order-level breakdown and recalculates every item for writers', async () => {
    accountState.current = {
      ...accountState.current,
      permissions: ['FINANCE:READ', 'FINANCE:WRITE'],
    }
    renderPage()

    fireEvent.click((await screen.findByText('ORDER-100')).closest('tr')!)
    expect((await screen.findAllByText('Gross sales')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Profit before ads').length).toBeGreaterThan(0)
    expect(await screen.findByText('Additional fulfillment cost')).toBeInTheDocument()
    expect(screen.getAllByText('Estimated 5%').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Revenue & deductions')).toBeInTheDocument()
    expect(screen.getByText('Costs & profit')).toBeInTheDocument()
    expect(screen.getByText('Current calculation')).toBeInTheDocument()
    expect(screen.getByText('Total deductions')).toBeInTheDocument()
    expect(screen.getByText('Calculation history')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Recalculate order/ }))

    await waitFor(() => expect(recalculateOrder).toHaveBeenCalledWith('order-1', expect.anything()))
  })

  it('hides write actions for scoped readers', async () => {
    accountState.current = {
      ...accountState.current,
      permissions: [],
      scopes: [
        {
          scopeType: 'team',
          scopeId: 'team-id',
          resourceId: 'team-id',
          roles: [],
          permissions: ['FINANCE:READ'],
        },
      ],
    }
    renderPage()
    fireEvent.click((await screen.findByText('ORDER-100')).closest('tr')!)

    expect(await screen.findByText('Financial breakdown')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Recalculate order/ })).not.toBeInTheDocument()
  })

  it('opens a direct item snapshot returned by the backend', async () => {
    renderPage()
    fireEvent.click((await screen.findByText('ORDER-100')).closest('tr')!)
    fireEvent.click(await screen.findByRole('button', { name: 'Inspect item' }))

    await waitFor(() => expect(getOrderItemFinanceSnapshot).toHaveBeenCalledWith('item-1'))
    expect(await screen.findByText('Item financial snapshot')).toBeInTheDocument()
    expect(screen.getByText('Source references')).toBeVisible()
    expect(screen.getByText(/FEE: transactions.csv/)).toBeVisible()
  })

  it('shows a useful toast when order recalculation fails', async () => {
    accountState.current = {
      ...accountState.current,
      permissions: ['FINANCE:READ', 'FINANCE:WRITE'],
    }
    vi.mocked(recalculateOrder).mockRejectedValueOnce(new Error('Cost service unavailable'))
    renderPage()
    fireEvent.click((await screen.findByText('ORDER-100')).closest('tr')!)
    fireEvent.click(await screen.findByRole('button', { name: /Recalculate order/ }))

    expect(await screen.findByText('Finance action failed')).toBeInTheDocument()
    expect(screen.getByText('Cost service unavailable')).toBeInTheDocument()
  })

  it('keeps Finance focused on profitability and links reconciliation to Integrations', async () => {
    renderPage()

    expect(await screen.findByText('Order profitability')).toBeVisible()
    expect(screen.queryByRole('tab', { name: 'Imports & reconciliation' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage reconciliation' })).toHaveAttribute(
      'href',
      '/portal/integrations?tab=finance',
    )
  })

  it('keeps settlement cash flow separate from order profitability', async () => {
    renderPage()

    expect(await screen.findByText('55521020702')).toBeVisible()
    expect(screen.getAllByText('$962.15').length).toBeGreaterThan(0)
    expect(screen.getByText('80% linked (8 / 10)')).toBeVisible()
    expect(listSettlements).toHaveBeenCalledWith({ page: 1, limit: 50 })
  })

  it('reloads finance snapshots when the shared page-size control changes', async () => {
    renderPage()

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Rows per page' }))
    fireEvent.click((await screen.findAllByText('50')).at(-1)!)

    await waitFor(() =>
      expect(listFinanceSnapshots).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 50, page: 1 }),
        expect.any(AbortSignal),
      ),
    )
  })
})
