import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  getMappingVendorProductOptions,
  selectFulfillmentCandidate,
} from '@/features/portal/mapping/api/mappingApi'
import {
  getOrderSummary,
  listOrderWorkbench,
  listOrderWorkbenchDetails,
  type OrderWorkbenchRow,
} from '@/features/portal/orders/api/orderApi'
import { orderKeys } from '@/features/portal/orders/api/orderKeys'
import { useOrderSummaryQuery } from '@/features/portal/orders/hooks/useOrderSummaryQuery'
import { useOrderWorkbenchQuery } from '@/features/portal/orders/hooks/useOrderWorkbenchQuery'
import { OrderWorkbenchPage } from '@/features/portal/orders/pages/OrderWorkbenchPage'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import i18n from '@/shared/i18n/i18n'

vi.mock('react-router-dom', async (original) => ({
  ...(await original<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => ({ permissions: ['ORDERS:WRITE'], scopes: [], roles: [] }),
}))

vi.mock('@/app/common/CoreDataTable', () => ({
  CoreDataTable: ({
    dataSource,
    expandable,
  }: {
    dataSource: OrderWorkbenchRow[]
    expandable: { expandedRowRender: (row: OrderWorkbenchRow) => React.ReactNode }
  }) => (
    <>
      {dataSource.map((row) => (
        <section key={row.order.id} aria-label={row.order.id}>
          {expandable.expandedRowRender(row)}
        </section>
      ))}
    </>
  ),
}))

vi.mock('@/features/portal/orders/pages/OrderInlinePanel', async () => {
  const { FulfillmentInlineEditor } =
    await import('@/features/portal/orders/pages/FulfillmentInlineEditor')
  return {
    OrderInlinePanel: ({ row, canOperate }: { row: OrderWorkbenchRow; canOperate: boolean }) =>
      row.items[0] ? (
        <FulfillmentInlineEditor item={row.items[0]} order={row.order} canWrite={canOperate} />
      ) : null,
  }
})

vi.mock('@/features/portal/orders/api/orderApi', async (original) => ({
  ...(await original<typeof import('@/features/portal/orders/api/orderApi')>()),
  getOrderSummary: vi.fn(),
  listOrderWorkbench: vi.fn(),
  listOrderWorkbenchDetails: vi.fn(),
}))

vi.mock('@/features/portal/mapping/api/mappingApi', async (original) => ({
  ...(await original<typeof import('@/features/portal/mapping/api/mappingApi')>()),
  getMappingVendorProductOptions: vi.fn(),
  selectFulfillmentCandidate: vi.fn(),
}))

vi.mock('@/features/portal/shops/api/shopApi', () => ({ listShops: vi.fn() }))
vi.mock('@/features/portal/vendors/api/vendorApi', () => ({ listVendors: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function makeOrder(id: string): OrderWorkbenchRow {
  return {
    order: {
      id,
      externalOrderId: id,
      status: 'PROCESSING',
      createdAt: null,
      orderedAt: null,
      buyer: {},
      shop: null,
      shippingAddress: {},
      shippingService: {},
      addressValidationStatus: null,
      pricing: { customerPaidAmount: 0, baseCostAmount: null, currency: null },
      handlingLabel: null,
      caseStatus: null,
      assignedStaffIds: [],
    },
    items: [],
  }
}

function OtherActiveQueries() {
  useOrderWorkbenchQuery({ page: 1, limit: 50, tab: 'ALL', shopId: 'other-shop' })
  useOrderSummaryQuery({ page: 1, limit: 1, shopId: 'other-shop' })
  return null
}

it.each([
  { scenario: 'a cached tab is opened after Apply', switchDuringApply: false },
  { scenario: 'a cold tab is opened while Apply is pending', switchDuringApply: true },
])(
  'refreshes the applied order and affected lists when $scenario',
  async ({ switchDuringApply }) => {
    vi.stubGlobal('IntersectionObserver', undefined)
    await i18n.changeLanguage('en')
    const order = makeOrder('target-order')
    order.order.shopId = 'shop-1'
    order.items = [
      {
        item: { id: 'target-item', status: 'MAPPING_PENDING' },
        mapping: { vendorProduct: { id: 'product', name: 'Existing product' } },
      } as OrderWorkbenchRow['items'][number],
    ]
    const neighbors = Array.from({ length: 36 }, (_, index) => makeOrder('neighbor-' + index))
    const allOrders = [order, ...neighbors]
    const refreshedOrder = {
      ...order,
      items: [
        {
          ...order.items[0],
          mapping: {
            ...order.items[0].mapping,
            vendorCostCenter: { id: 'variant', code: '12x18', size: '12x18' },
          },
        },
      ],
    } as OrderWorkbenchRow
    let applied = false
    let finishApply!: () => void
    const pendingApply = new Promise<void>((resolve) => {
      finishApply = resolve
    })
    let preApplyListSignal: AbortSignal | undefined

    vi.mocked(listOrderWorkbench).mockImplementation(async (params, signal) => {
      if (
        switchDuringApply &&
        !applied &&
        params.tab === 'ALL' &&
        params.view === 'table' &&
        signal
      ) {
        preApplyListSignal = signal
        await new Promise<void>((resolve) => {
          signal.addEventListener('abort', () => resolve(), { once: true })
        })
      }
      const items = params.recordId
        ? [
            applied && params.recordId === order.order.id
              ? refreshedOrder
              : allOrders.find((row) => row.order.id === params.recordId)!,
          ]
        : params.shopId === 'other-shop'
          ? []
          : params.tab === 'NO_COST_CENTER' && applied
            ? neighbors
            : applied
              ? [refreshedOrder, ...neighbors]
              : allOrders
      return { items, pagination: { total: items.length, page: params.page, limit: params.limit } }
    })
    vi.mocked(listOrderWorkbenchDetails).mockImplementation(async (orderIds) => {
      const items = (applied ? [refreshedOrder, ...neighbors] : allOrders).filter((row) =>
        orderIds.includes(row.order.id),
      )
      return { items, pagination: { total: items.length, page: 1, limit: orderIds.length } }
    })
    vi.mocked(getOrderSummary).mockImplementation(async () => ({
      tabCounts: {
        ALL: allOrders.length,
        NO_COST_CENTER: applied ? neighbors.length : allOrders.length,
      },
    }))
    vi.mocked(listShops).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100 },
    })
    vi.mocked(listVendors).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100 },
    })
    vi.mocked(getMappingVendorProductOptions).mockResolvedValue({
      dimensions: { hasSize: true, hasColor: false },
      options: { sizes: ['12x18'], colors: [] },
      candidates: [],
      allCandidates: [{ id: 'variant', size: '12x18', baseCostAmount: 500 }],
    })
    vi.mocked(selectFulfillmentCandidate).mockImplementation(async () => {
      if (switchDuringApply) await pendingApply
      applied = true
      return switchDuringApply
        ? { id: 'plan', backgroundSyncPending: true as const }
        : { id: 'plan' }
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <MemoryRouter initialEntries={['/portal/orders?tab=NO_COST_CENTER&shopId=shop-1']}>
        <AppProviders>
          <QueryClientProvider client={client}>
            <OtherActiveQueries />
            <OrderWorkbenchPage />
          </QueryClientProvider>
        </AppProviders>
      </MemoryRouter>,
    )
    await waitFor(() => expect(listOrderWorkbenchDetails).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(client.isFetching()).toBe(0))
    expect(listOrderWorkbench).toHaveBeenCalledTimes(2)
    expect(vi.mocked(listOrderWorkbenchDetails).mock.calls.map(([ids]) => ids.length)).toEqual([
      20, 17,
    ])
    expect(screen.getByRole('tab', { name: /cost center/i })).toHaveTextContent('37')
    const [currentListParams] = vi
      .mocked(listOrderWorkbench)
      .mock.calls.find(([params]) => params.tab === 'NO_COST_CENTER')!
    const allTabParams = { ...currentListParams, tab: 'ALL' }
    const allTabKey = orderKeys.workbench(allTabParams)
    if (!switchDuringApply) {
      client.setQueryData(allTabKey, {
        items: allOrders,
        pagination: { total: allOrders.length, page: allTabParams.page, limit: allTabParams.limit },
      })
    }
    const otherShopKey = orderKeys.workbench({
      page: 1,
      limit: 50,
      tab: 'ALL',
      shopId: 'other-shop',
    })
    const otherShopCache = client.getQueryState(otherShopKey)
    const neighborKey = orderKeys.workbench({
      recordId: 'neighbor-0',
      page: 1,
      limit: 1,
      tab: 'ALL',
    })
    const neighborCache = client.getQueryState(neighborKey)
    vi.mocked(listOrderWorkbench).mockClear()
    vi.mocked(listOrderWorkbenchDetails).mockClear()
    vi.mocked(getOrderSummary).mockClear()

    const size = screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })
    fireEvent.mouseDown(size)
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('orders.actions.apply') }))

    const allTab = screen.getByRole('tab', { name: /^All(?:\d+)?$/i })
    if (switchDuringApply) {
      fireEvent.click(allTab)
      await waitFor(() => expect(preApplyListSignal).toBeDefined())
      finishApply()
      await waitFor(() => expect(preApplyListSignal?.aborted).toBe(true))
    } else {
      await waitFor(() => expect(screen.queryByRole('region', { name: 'target-order' })).toBeNull())
    }
    await waitFor(() =>
      expect(selectFulfillmentCandidate).toHaveBeenCalledExactlyOnceWith('target-item', {
        vendorProductId: 'product',
        vendorCostCenterId: 'variant',
      }),
    )
    expect(
      await screen.findByText(
        switchDuringApply
          ? 'Vendor saved. Finance and Production are updating.'
          : 'Fulfillment selection saved',
      ),
    ).toBeInTheDocument()
    await waitFor(() => expect(getOrderSummary).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(listOrderWorkbench).toHaveBeenCalledTimes(switchDuringApply ? 3 : 2))
    expect(listOrderWorkbenchDetails).not.toHaveBeenCalled()
    expect(vi.mocked(listOrderWorkbench).mock.calls.map(([params]) => params)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ recordId: 'target-order' }),
        expect.objectContaining({
          tab: switchDuringApply ? 'ALL' : 'NO_COST_CENTER',
          view: 'table',
          shopId: 'shop-1',
        }),
      ]),
    )
    expect(vi.mocked(getOrderSummary).mock.calls[0][0]).toMatchObject({ shopId: 'shop-1' })
    expect(client.getQueryState(neighborKey)).toBe(neighborCache)
    expect(client.getQueryState(otherShopKey)).toBe(otherShopCache)
    expect(
      client.getQueryData(
        orderKeys.workbench({ recordId: 'target-order', page: 1, limit: 1, tab: 'ALL' }),
      ),
    ).toMatchObject({
      items: [refreshedOrder],
    })
    expect(screen.getByRole('tab', { name: /cost center/i })).toHaveTextContent('36')

    if (!switchDuringApply) fireEvent.click(allTab)
    expect(await screen.findByRole('region', { name: 'target-order' })).toBeVisible()
    await waitFor(() =>
      expect(client.getQueryData(allTabKey)).toMatchObject({
        items: [refreshedOrder, ...neighbors],
      }),
    )
    expect(listOrderWorkbench).toHaveBeenCalledWith(allTabParams, expect.anything())
  },
)
