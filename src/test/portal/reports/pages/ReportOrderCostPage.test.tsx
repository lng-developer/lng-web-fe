import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { ReportOrderCostPage } from '@/features/portal/reports/pages/ReportOrderCostPage'
import i18n from '@/shared/i18n/i18n'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => undefined,
}))
vi.mock('@/shared/hooks/useUrlFilters', () => ({ useUrlFilters: () => [{}, vi.fn()] }))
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
  useQuery: () => ({ data: undefined }),
}))
vi.mock('@/app/common/CoreDataTable', () => ({
  CoreDataTable: ({
    columns,
  }: {
    columns: {
      title: string
      render: (value: unknown, row: object) => React.ReactNode
      dataIndex?: string
    }[]
  }) => (
    <div>
      <span data-testid="column-count">{columns.length}</span>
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
            {column.render(-150, {
              currency: 'USD',
              profitAmount: -150,
              marginBps: -1500,
              refundedCount: 1,
              costSource: 'ACTUAL',
              feeConfidences: ['ACTUAL', 'ESTIMATED', 'ALLOCATED'],
            })}
          </div>
        ))}
    </div>
  ),
}))
afterEach(cleanup)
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
    'Actual marketplace fee · Estimated marketplace fee · Order fee allocated to items',
  )
})
