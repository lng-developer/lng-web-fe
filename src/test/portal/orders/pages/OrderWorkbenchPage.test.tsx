import { MemoryRouter, useLocation, useNavigate, useRouteLoaderData } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  getOrderSummary,
  listOrderWorkbench,
  type OrderSummary,
  type OrderWorkbenchRow,
} from '@/features/portal/orders/api/orderApi'
import { orderKeys } from '@/features/portal/orders/api/orderKeys'
import { OrderWorkbenchPage } from '@/features/portal/orders/pages/OrderWorkbenchPage'
import styles from '@/features/portal/orders/pages/OrderWorkbenchPage.module.scss'
import orderWorkbenchSource from '@/features/portal/orders/pages/OrderWorkbenchPage.tsx?raw'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import { useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { getDefaultDateRange } from '@/shared/ui'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: vi.fn(),
}))

vi.mock('@/app/common/CoreDataTable', async () => ({
  CoreDataTable: (await import('@/test/mocks/CoreDataTable')).CoreDataTable,
}))

vi.mock('@/features/portal/orders/api/orderApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/orders/api/orderApi')>()),
  getOrderSummary: vi.fn(),
  listOrderWorkbench: vi.fn(),
}))

vi.mock('@/features/portal/shops/api/shopApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/shops/api/shopApi')>()),
  listShops: vi.fn(),
}))

vi.mock('@/features/portal/vendors/api/vendorApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/vendors/api/vendorApi')>()),
  listVendors: vi.fn(),
}))

function LocationProbe() {
  const location = useLocation()
  return <output aria-label="Current location">{location.pathname + location.search}</output>
}

function PreviousLocationButton() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Previous location
    </button>
  )
}

const workbenchRow: OrderWorkbenchRow = {
  order: {
    id: 'order-1',
    externalOrderId: '113-2183249-0763446',
    createdAt: '2026-08-27T00:00:00.000Z',
    orderedAt: '2026-08-13T18:56:50.000Z',
    status: 'PROCESSING',
    buyer: { name: 'BRANT EDRINGTON' },
    shopId: 'shop-1',
    shop: { id: 'shop-1', name: 'Evermoed LLC' },
    shippingService: { name: 'Standard' },
    shippingAddress: {},
    addressValidationStatus: 'VALID',
    pricing: { customerPaidAmount: 0, baseCostAmount: 0, totalCostAmount: 0, currency: 'USD' },
    handlingLabel: null,
    caseStatus: 'NONE',
    assignedStaffIds: [],
  },
  items: [],
}

function renderPage(
  initialEntry: string | string[] = '/portal/orders',
  refreshSlot: HTMLDivElement | null = null,
) {
  return render(
    <MemoryRouter initialEntries={typeof initialEntry === 'string' ? [initialEntry] : initialEntry}>
      <AppProviders>
        <WorkspaceRefreshContext.Provider value={refreshSlot}>
          <OrderWorkbenchPage />
        </WorkspaceRefreshContext.Provider>
        <LocationProbe />
        {Array.isArray(initialEntry) && <PreviousLocationButton />}
      </AppProviders>
    </MemoryRouter>,
  )
}

describe('OrderWorkbenchPage', () => {
  afterEach(cleanup)
  afterEach(() => useAuthStore.getState().reset())

  beforeEach(async () => {
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
    vi.mocked(useRouteLoaderData).mockReset()
    useAuthStore.setState({ globalPermissionsHydrated: true, globalPermissions: ['VENDORS:READ'] })
    vi.clearAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
    vi.mocked(listOrderWorkbench).mockImplementation(async (params) => ({
      items: [],
      pagination: { total: 0, page: params.page, limit: params.limit },
    }))
    vi.mocked(getOrderSummary).mockResolvedValue({ tabCounts: {} })
    vi.mocked(listShops).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100 },
    })
    vi.mocked(listVendors).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100 },
    })
  })

  it('limits action RBAC controls and buyer visibility to the granted shop', async () => {
    const account = {
      actionRbac: true,
      roles: [],
      permissions: [],
      scopes: [
        {
          scopeType: 'shop',
          scopeId: 'shop-1',
          permissions: [
            'ORDERS:LIST',
            'ORDERS:READ',
            'ORDERS:READ_PII',
            'ORDERS:UPDATE_ADDRESS',
            'ORDERS:UPDATE_CS_NOTE',
          ],
        },
        {
          scopeType: 'shop',
          scopeId: 'shop-2',
          permissions: ['ORDERS:LIST', 'ORDERS:READ', 'ORDERS:READ_TIMELINE'],
        },
      ],
    } as unknown as NonNullable<ReturnType<typeof useAuthStore.getState>['account']>
    useAuthStore.setState({ account })
    vi.mocked(useRouteLoaderData).mockReturnValue(account)
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        workbenchRow,
        {
          ...workbenchRow,
          order: {
            ...workbenchRow.order,
            id: 'order-2',
            externalOrderId: 'view-only',
            shopId: 'shop-2',
            shop: { id: 'shop-2', name: 'Shop B' },
            buyer: { name: 'Masked B' },
          },
        },
      ],
      pagination: { total: 2, page: 1, limit: 100 },
    })
    renderPage()
    expect(await screen.findByText('BRANT EDRINGTON')).toBeInTheDocument()
    expect(screen.queryByText('Masked B')).not.toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: i18n.t('orders.actions.editAddress') }),
    ).toHaveLength(1)
    expect(
      screen.getAllByRole('button', { name: i18n.t('orders.actions.viewHistory') }),
    ).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: i18n.t('orders.actions.editCustomer') }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /export/i })).not.toBeInTheDocument()
  })

  it('loads orders without requesting vendors for scoped-only access', async () => {
    useAuthStore.setState({ globalPermissions: [], permissions: ['VENDORS:READ'] })
    renderPage()
    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalled())
    expect(listVendors).not.toHaveBeenCalled()
  })

  it('restores the selected order tab from the URL after reload', async () => {
    const firstLoad = renderPage()
    const newOrderTab = await screen.findByRole('tab', { name: /^New/i })

    fireEvent.click(newOrderTab)
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
        '/portal/orders?tab=NEW_ORDER',
      ),
    )

    firstLoad.unmount()
    renderPage('/portal/orders?tab=NEW_ORDER')

    expect(await screen.findByRole('tab', { name: /^New/i })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenCalledWith(
        expect.objectContaining({ tab: 'NEW_ORDER' }),
        expect.any(AbortSignal),
      ),
    )
  })

  it.each([
    ['PAYMENT_PENDING', /^Payment pending\b/i],
    ['DELIVERED', /^Delivered\b/i],
  ])('falls back to All when opening a saved %s tab', async (tab, label) => {
    renderPage(`/portal/orders?tab=${tab}`)

    expect(await screen.findByRole('tab', { name: /^All\b/i })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.queryByRole('tab', { name: label })).not.toBeInTheDocument()
  })

  it('refreshes the Orders list and tab counts using the current filters', async () => {
    const slot = document.createElement('div')
    renderPage('/portal/orders?tab=NEW_ORDER&shopId=shop-1', slot)
    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(getOrderSummary).toHaveBeenCalledTimes(1))

    fireEvent.click(within(slot).getByRole('button', { name: 'Refresh page data' }))

    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(getOrderSummary).toHaveBeenCalledTimes(2))
    expect(vi.mocked(listOrderWorkbench).mock.calls[1]?.[0]).toMatchObject({
      tab: 'NEW_ORDER',
      shopId: 'shop-1',
    })
    expect(vi.mocked(getOrderSummary).mock.calls[1]?.[0]).toMatchObject({ shopId: 'shop-1' })
  })

  it('shows SLA dates on all orders and uses the usual ordering without the tracking filter', async () => {
    const shipByDate = '2020-01-03T12:00:00Z'
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        { ...workbenchRow, order: { ...workbenchRow.order, shipByDate } },
        {
          ...workbenchRow,
          order: {
            ...workbenchRow.order,
            id: 'shipped',
            externalOrderId: 'shipped-order',
            status: 'SHIPPED',
            shipByDate,
          },
        },
        {
          ...workbenchRow,
          order: { ...workbenchRow.order, id: 'missing-date', externalOrderId: 'missing-date' },
        },
      ],
      pagination: { total: 3, page: 1, limit: 20 },
    })

    renderPage()

    expect(await screen.findByText('Overdue')).toBeVisible()
    expect(screen.getAllByText('Jan 3, 2020')).toHaveLength(2)
    expect(screen.getByText('No due date')).toBeVisible()
    expect(listOrderWorkbench).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sort: undefined,
        ...getDefaultDateRange(7, undefined, 'Asia/Ho_Chi_Minh'),
      }),
      expect.any(AbortSignal),
    )
  })

  it.each([
    ['?sort=shipByDate&dateFrom=&dateTo=', 'shipByDate', undefined, undefined],
    ['?stage=TRACKING_PENDING&dateFrom=&dateTo=', 'shipByDate', 'TRACKING_PENDING', undefined],
    [
      '?sort=-shipByDate&stage=SHIPPED&dateFrom=2026-12-01',
      '-shipByDate',
      'SHIPPED',
      '2026-11-30T17:00:00.000Z',
    ],
  ])(
    'restores an SLA sort and any explicit filters from %s',
    async (query, sort, stage, dateFrom) => {
      renderPage(`/portal/orders${query}`)

      await waitFor(() =>
        expect(listOrderWorkbench).toHaveBeenLastCalledWith(
          expect.objectContaining({ tab: 'ALL', stage, sort, dateFrom, dateTo: undefined }),
          expect.any(AbortSignal),
        ),
      )
    },
  )

  it.each([
    ['sort=shipByDate', undefined, 'shipByDate'],
    ['sort=-shipByDate', undefined, '-shipByDate'],
    ['stage=TRACKING_PENDING', 'TRACKING_PENDING', 'shipByDate'],
  ])('keeps the default week on the list and tabs for %s', async (query, stage, sort) => {
    const week = getDefaultDateRange(7, undefined, 'Asia/Ho_Chi_Minh')
    renderPage(`/portal/orders?${query}`)
    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining({ stage, sort, ...week }),
        expect.any(AbortSignal),
      ),
    )
    expect(getOrderSummary).toHaveBeenLastCalledWith(
      expect.objectContaining({ stage, ...week }),
      expect.any(AbortSignal),
    )
  })

  it('preserves the explicit lower bound for Tracking pending', async () => {
    renderPage('/portal/orders?stage=TRACKING_PENDING&sort=-shipByDate&dateFrom=2026-12-01')
    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining({
          stage: 'TRACKING_PENDING',
          sort: '-shipByDate',
          dateFrom: '2026-11-30T17:00:00.000Z',
          dateTo: undefined,
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('hides stale tab counts after a stage change and uses the current pagination total', async () => {
    let resolveSummary: (summary: OrderSummary) => void = () => {}
    const filteredSummary = new Promise<OrderSummary>((resolve) => {
      resolveSummary = resolve
    })
    vi.mocked(getOrderSummary).mockImplementation(async ({ stage }) =>
      stage === 'TRACKING_PENDING' ? filteredSummary : { tabCounts: { ALL: 1151, SHIPPED: 75 } },
    )
    vi.mocked(listOrderWorkbench).mockImplementation(async ({ stage, page, limit }) => ({
      items: [],
      pagination: { total: stage === 'TRACKING_PENDING' ? 224 : 1151, page, limit },
    }))

    renderPage(['/portal/orders?stage=TRACKING_PENDING', '/portal/orders'])

    const shippedTab = screen.getByText('Shipped').closest('[role="tab"]') as HTMLElement
    expect(await within(shippedTab).findByText('75')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Previous location' }))

    const allTab = screen
      .getByText('All', { selector: 'span' })
      .closest('[role="tab"]') as HTMLElement
    expect(await within(allTab).findByText('224')).toBeVisible()
    expect(shippedTab).toHaveTextContent(/^Shipped$/)
    expect(getOrderSummary).toHaveBeenLastCalledWith(
      expect.objectContaining({ stage: 'TRACKING_PENDING' }),
      expect.any(AbortSignal),
    )

    resolveSummary({ tabCounts: { ALL: 223, SHIPPED: 0 } })
    expect(await within(shippedTab).findByText('0')).toBeVisible()
    expect(within(allTab).getByText('224')).toBeVisible()
  })

  it('restores structured filters and bounds from the URL when navigating back', async () => {
    const first =
      '/portal/orders?salesChannelCode=etsy&tab=NEW_ORDER&shopId=shop-2&vendorId=vendor-2&dateFrom=&dateTo='
    const dateFrom = '2026-08-01T07%3A00%3A00.000Z'
    const dateTo = '2026-08-07T06%3A59%3A59.999Z'
    const second = `/portal/orders?salesChannelCode=amazon&shopId=shop-1&vendorId=vendor-1&dateFrom=${dateFrom}&dateTo=${dateTo}`
    renderPage([first, second])

    const activeFilters = {
      shopId: 'shop-1',
      vendorId: 'vendor-1',
      dateFrom: '2026-07-31T17:00:00.000Z',
      dateTo: '2026-08-06T16:59:59.999Z',
      salesChannelCode: 'AMAZON',
    }
    await waitFor(() => {
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining(activeFilters),
        expect.any(AbortSignal),
      )
      expect(getOrderSummary).toHaveBeenLastCalledWith(
        expect.objectContaining(activeFilters),
        expect.any(AbortSignal),
      )
    })
    fireEvent.click(screen.getByRole('button', { name: 'Previous location' }))

    await waitFor(() => {
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining({
          tab: 'NEW_ORDER',
          salesChannelCode: 'ETSY',
          shopId: 'shop-2',
          vendorId: 'vendor-2',
          dateFrom: undefined,
          dateTo: undefined,
        }),
        expect.any(AbortSignal),
      )
    })
    expect(screen.getByPlaceholderText('Start date')).toHaveValue('')
    expect(screen.getByPlaceholderText('End date')).toHaveValue('')
  })

  it.each([
    ['dateFrom=invalid&dateTo=', undefined],
    ['dateFrom=2026%2F08%2F01', undefined],
    ['dateFrom=2026-02-30', undefined],
    [
      'dateFrom=invalid&dateTo=2026-08-07T12%3A45%3A00%2B07%3A00',
      { dateFrom: undefined, dateTo: '2026-08-07T12:45:00+07:00' },
    ],
  ] as const)('validates date bounds in %s before requesting orders', async (query, bounds) => {
    const expected = bounds ?? getDefaultDateRange(7, undefined, 'Asia/Ho_Chi_Minh')
    renderPage(`/portal/orders?${query}`)

    await waitFor(() => {
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining(expected),
        expect.any(AbortSignal),
      )
      expect(getOrderSummary).toHaveBeenLastCalledWith(
        expect.objectContaining(expected),
        expect.any(AbortSignal),
      )
    })
  })

  it('writes shop and vendor selections while retaining a one-sided date bound', async () => {
    vi.mocked(listShops).mockResolvedValueOnce({
      items: [
        {
          id: 'shop-1',
          name: 'Shop One',
          currency: 'USD',
          status: 'ACTIVE',
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      ],
      pagination: { total: 1, page: 1, limit: 100 },
    })
    vi.mocked(listVendors).mockResolvedValueOnce({
      items: [
        {
          id: 'vendor-1',
          name: 'Vendor One',
          code: 'V1',
          fulfillmentType: 'POD',
          providerKey: null,
          status: 'ACTIVE',
        },
      ],
      pagination: { total: 1, page: 1, limit: 100 },
    })
    renderPage('/portal/orders?salesChannelCode=amazon&tab=NEW_ORDER&dateTo=2026-08-07')

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'All shops' }))
    fireEvent.click(await screen.findByText('Shop One'))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'All vendors' }))
    fireEvent.click(await screen.findByText('Vendor One'))

    const location = screen.getByRole('status', { name: 'Current location' }).textContent ?? ''
    const params = new URL(location, 'https://example.test').searchParams
    expect(Object.fromEntries(params)).toEqual({
      salesChannelCode: 'amazon',
      tab: 'NEW_ORDER',
      dateTo: '2026-08-07',
      shopId: 'shop-1',
      vendorId: 'vendor-1',
    })
    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining({
          shopId: 'shop-1',
          vendorId: 'vendor-1',
          dateFrom: undefined,
          dateTo: '2026-08-07T16:59:59.999Z',
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('clears structured filters without removing the channel, tab or linked order', async () => {
    renderPage(
      '/portal/orders?salesChannelCode=etsy&tab=NEW_ORDER&resourceId=order-1&stage=PROCESSING&shopId=shop-1&vendorId=vendor-1&dateFrom=&dateTo=',
    )

    const results = await screen.findByRole('search', { name: 'Order filters' })
    fireEvent.click(within(results).getByRole('button', { name: /Clear filters/i }))

    expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
      /^\/portal\/orders\?salesChannelCode=etsy&tab=NEW_ORDER&resourceId=order-1$/,
    )
    expect(listOrderWorkbench).toHaveBeenLastCalledWith(
      { page: 1, limit: 1, tab: 'ALL', recordId: 'order-1' },
      expect.any(AbortSignal),
    )
    await waitFor(() =>
      expect(getOrderSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({
          shopId: undefined,
          vendorId: undefined,
          dateFrom: expect.any(String),
          dateTo: expect.any(String),
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('uses the same all-time batch for rows and summary, preserving scope and restoring dates on clear', async () => {
    renderPage('/portal/orders?dateFrom=2026-12-01&shopId=shop-1')
    const search = screen.getByPlaceholderText('Search order, customer or SKU')
    fireEvent.paste(search, { clipboardData: { getData: () => 'A1\nA2\tA1' } })
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.click(dialog.getByRole('button', { name: 'Apply' }))
    expect(await screen.findByText('All time')).toBeVisible()
    await waitFor(() => {
      for (const load of [listOrderWorkbench, getOrderSummary]) {
        const params = vi.mocked(load).mock.lastCall?.[0]
        expect(params).toMatchObject({
          page: 1,
          shopId: 'shop-1',
          batchSearch: { field: 'orderId', values: ['A1', 'A2'] },
        })
        expect(params).not.toHaveProperty('dateFrom')
        expect(params).not.toHaveProperty('dateTo')
      }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Clear batch search' }))
    // The initial range may still be fresh in the query cache.
    await act(() => queryClient.refetchQueries({ queryKey: orderKeys.all, type: 'active' }))
    expect(vi.mocked(listOrderWorkbench).mock.lastCall?.[0].dateFrom).toBe(
      '2026-11-30T17:00:00.000Z',
    )
    expect(screen.queryByText('All time')).not.toBeInTheDocument()
  })

  it('keeps buyer search out of the URL', async () => {
    renderPage('/portal/orders?salesChannelCode=etsy&shopId=shop-1')

    fireEvent.change(screen.getByPlaceholderText('Search order, customer or SKU'), {
      target: { value: 'Example customer' },
    })

    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'Example customer' }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
      /^\/portal\/orders\?salesChannelCode=etsy&shopId=shop-1$/,
    )
  })

  it('clears an applied search even with both date bounds cleared', async () => {
    renderPage('/portal/orders?dateFrom=&dateTo=&tab=SHIPPED')
    const input = screen.getByPlaceholderText('Search order, customer or SKU')
    fireEvent.change(input, { target: { value: 'Example customer' } })
    await waitFor(() =>
      expect(vi.mocked(listOrderWorkbench).mock.lastCall?.[0].search).toBe('Example customer'),
    )
    fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }))
    await waitFor(() =>
      expect(vi.mocked(listOrderWorkbench).mock.lastCall?.[0]).toMatchObject({
        page: 1,
        tab: 'SHIPPED',
        search: '',
        ...getDefaultDateRange(7, undefined, 'Asia/Ho_Chi_Minh'),
      }),
    )
    expect(screen.getByPlaceholderText('Search order, customer or SKU')).toHaveValue('')
    expect(vi.mocked(getOrderSummary).mock.lastCall?.[0].search).toBe('')
  })

  it('cancels a pending search when clearing filters before the debounce fires', async () => {
    renderPage()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    vi.useFakeTimers()
    try {
      fireEvent.change(screen.getByPlaceholderText('Search order, customer or SKU'), {
        target: { value: 'Pending search' },
      })
      fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }))
      await act(() => vi.advanceTimersByTimeAsync(500))
      expect(screen.getByPlaceholderText('Search order, customer or SKU')).toHaveValue('')
      expect(vi.mocked(listOrderWorkbench).mock.lastCall?.[0].search).toBe('')
      expect(vi.mocked(getOrderSummary).mock.lastCall?.[0].search).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not revive page two when switching back to Pacific time', async () => {
    useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' })
    vi.mocked(listOrderWorkbench).mockImplementation(async ({ page, limit }) => ({
      items: [
        {
          ...workbenchRow,
          order: { ...workbenchRow.order, externalOrderId: `order-page-${page}` },
        },
      ],
      pagination: { total: 25, page, limit },
    }))
    renderPage('/portal/orders?dateFrom=2026-12-15&dateTo=2026-12-15')
    await screen.findByText('order-page-1')
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    await screen.findByText('order-page-2')
    act(() => useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' }))
    await screen.findByText('order-page-1')
    expect(vi.mocked(listOrderWorkbench).mock.lastCall?.[0]).toMatchObject({
      page: 1,
      dateFrom: '2026-12-14T17:00:00.000Z',
      dateTo: '2026-12-15T16:59:59.999Z',
    })
    act(() => useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' }))
    expect(await screen.findByText('order-page-1')).toBeVisible()
    expect(screen.queryByText('order-page-2')).not.toBeInTheDocument()
    expect(vi.mocked(listOrderWorkbench).mock.calls.map(([params]) => params.page)).toEqual([
      1, 2, 1,
    ])
  })

  it('clears batch selection even when time zones share the same unbounded query', async () => {
    vi.mocked(useRouteLoaderData).mockReturnValue({ permissions: ['PRODUCTION:WRITE'], scopes: [] })
    const row = {
      ...workbenchRow,
      id: workbenchRow.order.id,
      items: [
        { item: { id: 'item-1', status: 'PROCESSING' } } as OrderWorkbenchRow['items'][number],
      ],
    }
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [row],
      pagination: { total: 1, page: 1, limit: 10 },
    })
    renderPage('/portal/orders?dateFrom=&dateTo=')
    const checkbox = await screen.findByRole('checkbox')
    fireEvent.click(checkbox)
    expect(checkbox).toBeChecked()
    act(() => useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' }))
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    act(() => useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' }))
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('requests only the new search when resetting from page two to page one', async () => {
    renderPage()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    const [firstPageParams] = vi.mocked(listOrderWorkbench).mock.calls[0]!

    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(getOrderSummary).toHaveBeenCalledTimes(1)

    const firstPageKey = orderKeys.workbench(firstPageParams)
    queryClient.setQueryData(firstPageKey, queryClient.getQueryData(firstPageKey), {
      updatedAt: Date.now() - 30_000,
    })
    vi.mocked(listOrderWorkbench).mockClear()
    vi.mocked(getOrderSummary).mockClear()

    fireEvent.change(screen.getByPlaceholderText('Search order, customer or SKU'), {
      target: { value: 'Example customer' },
    })

    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, search: 'Example customer' }),
        expect.any(AbortSignal),
      ),
    )
    expect(listOrderWorkbench).toHaveBeenCalledTimes(1)
    expect(getOrderSummary).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ search: 'Example customer' }),
      expect.any(AbortSignal),
    )
  })

  it('clears the stage filter from the URL and preserves the selected channel', async () => {
    renderPage('/portal/orders?salesChannelCode=etsy&stage=PROCESSING')

    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenCalledWith(
        expect.objectContaining({ stage: 'PROCESSING' }),
        expect.any(AbortSignal),
      ),
    )
    fireEvent.click(screen.getByRole('button', { name: /Clear filters/i }))

    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
        /^\/portal\/orders\?salesChannelCode=etsy$/,
      ),
    )
    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenLastCalledWith(
        expect.objectContaining({ stage: undefined, salesChannelCode: 'ETSY' }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('sends the sales channel query on every workbench and summary request', async () => {
    renderPage('/portal/orders?salesChannelCode=etsy')

    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenCalledWith(
        expect.objectContaining({ salesChannelCode: 'ETSY' }),
        expect.any(AbortSignal),
      ),
    )
    expect(getOrderSummary).toHaveBeenCalledWith(
      expect.objectContaining({ salesChannelCode: 'ETSY' }),
      expect.any(AbortSignal),
    )
  })

  it('requests 50 orders for the first workbench page', async () => {
    renderPage('/portal/orders?salesChannelCode=amazon')

    await waitFor(() =>
      expect(listOrderWorkbench).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ page: 1, limit: 10, salesChannelCode: 'AMAZON' }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('activates the selected order queue tab without redundant status badge', async () => {
    renderPage('/portal/orders?tab=NEW_ORDER')

    expect(await screen.findByRole('tab', { selected: true })).toHaveTextContent('New')
    expect(screen.queryByRole('status', { name: 'Current queue' })).not.toBeInTheDocument()
  })

  it('shows Export without a separate refresh button, update time, or totals', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [workbenchRow],
      pagination: { total: 1, page: 1, limit: 20 },
    })

    renderPage()

    await screen.findByText('113-2183249-0763446')
    expect(screen.getByRole('button', { name: /export/i })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /^Refresh/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Updated at /)).not.toBeInTheDocument()
    expect(screen.queryByText('Orders:')).not.toBeInTheDocument()
    expect(screen.queryByText('Items:')).not.toBeInTheDocument()
  })

  it('labels the estimated total and displays the actual total as provided by Orders', async () => {
    const order = workbenchRow.order
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        {
          ...workbenchRow,
          order: {
            ...order,
            pricing: { ...order.pricing, totalCostAmount: 1169, costSource: 'ESTIMATED' },
          },
        },
        {
          ...workbenchRow,
          order: {
            ...order,
            id: 'actual',
            externalOrderId: 'actual',
            pricing: { ...order.pricing, totalCostAmount: 2379, costSource: 'ACTUAL' },
          },
        },
      ],
      pagination: { total: 2, page: 1, limit: 20 },
    })

    renderPage()

    expect(await screen.findByText('$11.69')).toBeInTheDocument()
    expect(screen.getByText('$23.79')).toBeInTheDocument()
    expect(screen.getAllByText('Estimated')).toHaveLength(1)
  })

  it('renders each order ID as a chip without copy icon', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [workbenchRow],
      pagination: { total: 1, page: 1, limit: 20 },
    })

    renderPage()

    const orderId = await screen.findByText('113-2183249-0763446')
    expect(orderId.closest(`.${styles.orderIdChip}`)).not.toBeNull()
    expect(screen.queryByRole('img', { name: 'copy' })).not.toBeInTheDocument()
  })

  it('shows the marketplace order time separately from the import time', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [workbenchRow],
      pagination: { total: 1, page: 1, limit: 20 },
    })

    renderPage()

    expect(await screen.findByText('Aug 14, 2026')).toBeVisible()
    expect(orderWorkbenchSource).toContain("title: t('orders.columns.orderedAt')")
    expect(orderWorkbenchSource).toContain("title: t('orders.columns.importedAt')")
  })

  it('uses the Orders tab rail so status tabs stay on one line', async () => {
    renderPage()

    expect((await screen.findByRole('tablist')).closest(`.${styles.orderTabs}`)).toBeInTheDocument()
  })

  it('places the order queue tabs on a visually distinct rail', async () => {
    renderPage()

    expect((await screen.findByRole('tablist')).closest(`.${styles.queueRail}`)).toBeInTheDocument()
  })

  it('shows an open case as an icon without exposing its title in the table', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        {
          order: {
            id: 'order-with-case',
            externalOrderId: 'ORDER-WITH-CASE',
            createdAt: null,
            orderedAt: null,
            status: 'IMPORTED',
            buyer: { name: 'Customer', emailMasked: 'customer@example.test' },
            shop: null,
            shippingService: {},
            shippingAddress: {
              name: 'Customer',
              addressLine1: '123 Main St',
              city: 'Austin',
              stateOrProvinceCode: 'TX',
              postalCode: '78701',
              countryCode: 'US',
            },
            addressValidationStatus: 'NOT_CHECKED',
            pricing: { customerPaidAmount: 0, baseCostAmount: null, currency: 'USD' },
            handlingLabel: null,
            caseStatus: 'OPEN',
            caseTitle: 'Address validation failed',
            assignedStaffIds: [],
          },
          items: [],
        },
      ],
      pagination: { total: 1, page: 1, limit: 20 },
    })

    renderPage()

    expect(await screen.findByLabelText('Manage case')).toBeVisible()
    expect(screen.queryByText('Address validation failed')).not.toBeInTheDocument()
    expect(
      screen.getByText('ORDER-WITH-CASE').closest(`.${styles.orderIdChip}`),
    ).toBeInTheDocument()
    expect(orderWorkbenchSource).toContain("title: t('orders.columns.totalCost')")
    expect(orderWorkbenchSource).not.toContain("align: 'right'")
  })

  it('keeps the icon-only Case column narrower than Order ID', () => {
    const caseWidth = orderWorkbenchSource.match(
      /title: t\('orders\.columns\.case'\),\s*width: (\d+)/,
    )?.[1]
    const orderWidth = orderWorkbenchSource.match(
      /title: t\('orders\.columns\.order'\),\s*width: (\d+)/,
    )?.[1]

    expect(Number(caseWidth)).toBeLessThan(Number(orderWidth))
  })

  it('allows the order table to scroll horizontally when space is constrained', () => {
    expect(orderWorkbenchSource).toMatch(/const TABLE_SCROLL = \{ x: [1-9]\d* \}/)
    expect(orderWorkbenchSource).toContain('scroll={TABLE_SCROLL}')
  })

  it('does not pin order rows while the table scrolls', () => {
    expect(orderWorkbenchSource).not.toContain('rowClassName={() => styles.stickyOrderRow}')
  })

  it('does not retain an earlier page while the next page is loading', async () => {
    vi.mocked(listOrderWorkbench)
      .mockResolvedValueOnce({
        items: [workbenchRow],
        pagination: { total: 20, page: 1, limit: 10 },
      })
      .mockImplementationOnce(() => new Promise(() => {}))
    renderPage()
    await screen.findByText('113-2183249-0763446')
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('113-2183249-0763446')).not.toBeInTheDocument()
  })

  it('shows the full server total on a partial No cost center page', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [workbenchRow],
      pagination: { total: 21, page: 1, limit: 10 },
    })

    renderPage('/portal/orders?tab=NO_COST_CENTER')

    expect(await screen.findByText('113-2183249-0763446')).toBeVisible()
    expect(screen.getByText('No cost center').closest('[role="tab"]')).toHaveTextContent(
      /No cost center\s*21/i,
    )
  })

  it('keeps stable shop and vendor filters cached longer than order rows', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const first = renderPage()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    first.unmount()
    vi.setSystemTime(Date.now() + 4 * 60_000)
    renderPage()
    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalledTimes(2))
    expect(listShops).toHaveBeenCalledTimes(1)
    expect(listVendors).toHaveBeenCalledTimes(1)
  })

  it('shows the item breakdown when the bottleneck status is focused', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        {
          order: {
            ...workbenchRow.order,
            id: 'order-multi-item',
            externalOrderId: '112-9999999-0000001',
            status: 'PROCESSING',
          },
          items: [
            {
              item: { id: 'it-1', sku: 'SKU-001', quantity: 1, status: 'PROCESSING' },
              workflow: { stage: 'QC_PENDING', owner: 'SCALE', blockers: [], nextActions: [] },
            } as unknown as OrderWorkbenchRow['items'][number],
            {
              item: { id: 'it-2', sku: 'SKU-002', quantity: 1, status: 'PROCESSING' },
              workflow: {
                stage: 'READY_TO_SEND_VENDOR',
                owner: 'VENDOR',
                blockers: [],
                nextActions: [],
              },
            } as unknown as OrderWorkbenchRow['items'][number],
          ],
        },
      ],
      pagination: { total: 1, page: 1, limit: 20 },
    })

    renderPage()

    const status = await screen.findByRole('button', { name: 'QC pending (1/2)' })
    expect(status).toBeVisible()
    expect(screen.queryByText('SKU-001')).not.toBeInTheDocument()

    fireEvent.focus(status)

    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('SKU-001')
    expect(tooltip).toHaveTextContent('SKU-002')
  })

  it('uses the server display status for a delivered shipment', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        {
          ...workbenchRow,
          order: { ...workbenchRow.order, status: 'SHIPPED', displayStatus: 'DELIVERED' },
        },
      ],
      pagination: { total: 1, page: 1, limit: 10 },
    })
    renderPage('/portal/orders?stage=DELIVERED')
    expect(await within(screen.getByRole('table')).findByText('Delivered')).toBeVisible()
  })

  it('preserves macro terminal status for shipped orders even with items', async () => {
    vi.mocked(listOrderWorkbench).mockResolvedValue({
      items: [
        {
          order: {
            ...workbenchRow.order,
            id: 'order-shipped',
            externalOrderId: '112-9999999-0000002',
            status: 'SHIPPED',
          },
          items: [
            {
              item: { id: 'it-1', sku: 'SKU-001', quantity: 1, status: 'SHIPPED' },
              workflow: { stage: 'SHIPPED', owner: 'SYSTEM', blockers: [], nextActions: [] },
            } as unknown as OrderWorkbenchRow['items'][number],
          ],
        },
      ],
      pagination: { total: 1, page: 1, limit: 20 },
    })

    renderPage()

    expect(await screen.findByText('Shipped')).toBeVisible()
  })
})
