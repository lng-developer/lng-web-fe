import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { downloadCsv } from '@/shared/api/downloadCsv'
import { AppProviders } from '@/app/providers/AppProviders'
import { ReportOrderCostPage } from '@/features/portal/reports/pages/ReportOrderCostPage'
import i18n from '@/shared/i18n/i18n'
import { DEFAULT_REPORT_TIMEZONE, useReportTimeZone } from '@/shared/theme/useReportTimeZone'

const { pageState } = vi.hoisted(() => ({
  pageState: { canWrite: false, orderCostError: false, total: 0, filters: {} },
}))

vi.mock('@/shared/api/downloadCsv', () => ({ downloadCsv: vi.fn() }))
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () =>
    pageState.canWrite ? { permissions: ['FINANCE:WRITE'], scopes: [] } : undefined,
}))
vi.mock('@/shared/hooks/useUrlFilters', () => ({
  useUrlFilters: () => [pageState.filters, vi.fn()],
}))
vi.mock('@/features/portal/finance/hooks/useFinanceMutations', () => ({
  useFinanceMutations: () => ({ recalculate: {}, recalculateBulk: {}, recalculateItem: {} }),
}))
vi.mock('@/features/portal/finance/components/FinanceOrderDetailModal', () => ({
  FinanceOrderDetailModal: () => null,
}))
vi.mock('@/features/portal/finance/components/FinanceItemSnapshotModal', () => ({
  FinanceItemSnapshotModal: () => null,
}))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data:
      queryKey[1] === 'order-cost' && pageState.total
        ? {
            items: [],
            pagination: { total: pageState.total, page: 1, limit: 20 },
            summaryByCurrency: [],
          }
        : undefined,
    isError: queryKey[1] === 'order-cost' && pageState.orderCostError,
  }),
}))
vi.mock('@/app/common/CoreDataTable', () => ({
  CoreDataTable: ({
    columns,
    error,
    rowSelection,
  }: {
    columns: {
      title: string
      render: (value: unknown, row: object) => React.ReactNode
      dataIndex?: string
    }[]
    error?: React.ReactNode
    rowSelection: { onChange: (rows: React.Key[]) => void }
  }) =>
    error ?? (
      <div>
        <button
          type="button"
          onClick={() => rowSelection.onChange(['000000000000000000000001|USD'])}
        >
          Select order
        </button>
        <span data-testid="column-count">{columns.length}</span>
        {columns
          .filter((column) => column.dataIndex === 'externalOrderId')
          .map((column) => (
            <div key="product" data-testid="product-cell">
              {column.render(null, {
                externalOrderId: 'ORDER-1',
                orderedAt: '2026-09-15T01:30:00.000Z',
                productImageUrl: 'https://example.invalid/expired.jpg',
                productTitle: 'Long product title',
                itemCount: 1,
                itemThumbnails: [],
              })}
            </div>
          ))}
        {columns
          .filter((column) =>
            ['profitAmount', 'totalCostAmount', 'marketplaceFeeAmount'].includes(
              column.dataIndex || '',
            ),
          )
          .map((column) => (
            <div key={column.dataIndex} data-testid={column.dataIndex}>
              {column.render(null, {
                currency: 'USD',
                profitAmount: null,
                marginBps: null,
                missingCostCount: 1,
              })}
              {column.render(column.dataIndex === 'totalCostAmount' ? 1690 : -150, {
                currency: 'USD',
                profitAmount: -150,
                marginBps: -1500,
                refundedCount: 1,
                costSource: 'ESTIMATED',
                costBreakdown: { productAmount: 1000, shippingAmount: 690 },
                estimatedFulfillmentCostAmount: 1690,
                feeConfidences: ['ACTUAL', 'ESTIMATED', 'ALLOCATED'],
              })}
            </div>
          ))}
      </div>
    ),
}))
afterEach(() => {
  cleanup()
  useReportTimeZone.getState().setTimeZone(DEFAULT_REPORT_TIMEZONE)
  pageState.canWrite = false
  pageState.orderCostError = false
  pageState.total = 0
  pageState.filters = {}
})

it('disables bulk recalculation when selected order rows are hidden by a refresh failure', async () => {
  await i18n.changeLanguage('en')
  pageState.canWrite = true
  const view = render(
    <AppProviders>
      <ReportOrderCostPage />
    </AppProviders>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Select order' }))
  const recalculate = screen.getByRole('button', { name: /Recalculate finance \(1\)/ })
  expect(recalculate).toBeEnabled()

  pageState.orderCostError = true
  view.rerender(
    <AppProviders>
      <ReportOrderCostPage />
    </AppProviders>,
  )

  expect(screen.getByRole('alert')).toHaveTextContent('Unable to load order profitability')
  expect(recalculate).toBeDisabled()
})

it('shows order timestamps in the selected timezone', () => {
  useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
  render(
    <AppProviders>
      <ReportOrderCostPage />
    </AppProviders>,
  )
  expect(screen.getByTestId('product-cell')).toHaveTextContent('2026-09-15 08:30')
  act(() => useReportTimeZone.getState().setTimeZone('America/Los_Angeles'))
  expect(screen.getByTestId('product-cell')).toHaveTextContent('2026-09-14 18:30')
})

it('uses eight columns and preserves missing cost and refund evidence without margin', async () => {
  await i18n.changeLanguage('en')
  render(
    <AppProviders>
      <ReportOrderCostPage />
    </AppProviders>,
  )
  expect(screen.getByTestId('column-count')).toHaveTextContent('8')
  expect(screen.queryByText('Seller')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /More filters/ }))
  expect(screen.getByText('Seller')).toBeInTheDocument()
  expect(screen.getAllByText('Missing cost').length).toBeGreaterThan(0)
  expect(screen.queryByText('-15.0%')).not.toBeInTheDocument()
  expect(screen.getByText('Refunded')).toBeInTheDocument()
  expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  fireEvent.focus(within(screen.getByTestId('marketplaceFeeAmount')).getAllByRole('button')[1])
  expect(await screen.findByRole('tooltip')).toHaveTextContent(
    'Actual marketplace fee · Estimated marketplace fee (default 5%) · Order fee allocated to items',
  )
})

it('shows product and shipping charges in the effective cost popover', async () => {
  await i18n.changeLanguage('en')
  render(
    <AppProviders>
      <ReportOrderCostPage />
    </AppProviders>,
  )
  fireEvent.focus(
    within(screen.getByTestId('totalCostAmount')).getByRole('button', { name: /16\.90/ }),
  )
  const breakdown = await screen.findByRole('tooltip')
  expect(breakdown).toHaveTextContent('Product cost: $10.00')
  expect(breakdown).toHaveTextContent('Shipping: $6.90')
  expect(breakdown).toHaveTextContent('Estimated cost: $16.90')
})

it('uses the existing placeholder when an order image fails to load', async () => {
  const probes: HTMLImageElement[] = []
  const createElement = document.createElement.bind(document)
  const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
    const element = createElement(tag)
    if (tag === 'img') probes.push(element as HTMLImageElement)
    return element
  }) as typeof document.createElement)
  render(
    <AppProviders>
      <ReportOrderCostPage />
    </AppProviders>,
  )
  const image = within(screen.getByTestId('product-cell')).getByRole('img', {
    name: 'Long product title',
  })
  const probe = probes.find(
    (candidate) => !candidate.isConnected && candidate.src.includes('example.invalid'),
  )
  expect(probe).toBeDefined()
  fireEvent.error(probe!)
  await waitFor(() => expect(image).toHaveAttribute('src', '/assets/images/favicon.svg'))
  spy.mockRestore()
})

it('exports all matching orders with the locked channel, scope filters and local calendar range', async () => {
  await i18n.changeLanguage('en')
  pageState.total = 158
  pageState.filters = {
    salesChannelCode: 'ETSY',
    dateFrom: '2026-02-10',
    dateTo: '2026-02-11',
    shopId: 'shop',
    sellerEmployeeCode: 'S01',
    costCoverage: 'MISSING',
    externalOrderId: 'ORDER-1',
  }
  useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
  render(
    <AppProviders>
      <ReportOrderCostPage fixedSalesChannelCode="AMAZON" />
    </AppProviders>,
  )
  fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
  await waitFor(() => expect(downloadCsv).toHaveBeenCalledOnce())
  const [path, params, filename] = vi.mocked(downloadCsv).mock.calls[0]
  expect(path).toBe('/api/reports/finance/orders-profitability')
  expect(params).toMatchObject({
    format: 'csv',
    salesChannelCode: 'AMAZON',
    shopId: 'shop',
    sellerEmployeeCode: 'S01',
    externalOrderId: 'ORDER-1',
    costCoverage: 'MISSING',
    dateBasis: 'ORDERED_AT',
    dateFrom: '2026-02-09T17:00:00.000Z',
    dateTo: '2026-02-11T16:59:59.999Z',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  expect(params).not.toHaveProperty('page')
  expect(params).not.toHaveProperty('limit')
  expect(filename).toBe('order-cost.csv')
})
