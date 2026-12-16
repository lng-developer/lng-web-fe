import { ApiError } from '@/shared/api'
import { resolveOrderCase } from '@/features/portal/orders/api/orderApi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { it, beforeEach, afterEach, vi, expect } from 'vitest'
import { OrderCaseModal } from '@/features/portal/orders/components/OrderCaseModal'
import {
  getOrderCase,
  listOrderCases,
  addOrderCaseComment,
} from '@/features/portal/orders/api/orderApi'
import i18n from '@/shared/i18n/i18n'
import { caseA, caseB, page } from '../fixtures/autoCase'
vi.mock('@/features/portal/orders/api/orderApi', async (original) => ({
  ...(await original<typeof import('@/features/portal/orders/api/orderApi')>()),
  resolveOrderCase: vi.fn(),
  getOrderCase: vi.fn(),
  listOrderCases: vi.fn(),
  addOrderCaseComment: vi.fn(),
}))
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  vi.mocked(listOrderCases).mockResolvedValue(page([caseB, caseA], 51))
  vi.mocked(getOrderCase).mockImplementation(async (id) => (id === caseA.id ? caseA : caseB))
})
afterEach(cleanup)
function show(initialCaseId?: string, permissions: string[] = []) {
  const client = new QueryClient()
  return render(
    <QueryClientProvider client={client}>
      <App>
        <OrderCaseModal
          open
          onClose={vi.fn()}
          orderId="order-1"
          shopId="shop-1"
          initialCaseId={initialCaseId}
          account={{ permissions, roles: [], scopes: [] }}
        />
      </App>
    </QueryClientProvider>,
  )
}
it('opens a single case from the flat orders/cases response without an initial selection', async () => {
  vi.mocked(listOrderCases).mockResolvedValueOnce({ items: [caseB], total: 1, page: 1, limit: 20 })
  show()
  expect(await screen.findByText('MUG-11')).toBeVisible()
  expect(getOrderCase).toHaveBeenCalledWith(caseB.id)
})

it('selects blocker first, then keeps the selected item when the first result arrives late', async () => {
  let complete!: () => void
  vi.mocked(getOrderCase).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        complete = () => resolve({ ...caseA, description: 'Late item A' })
      }),
  )
  show()
  await waitFor(() => expect(getOrderCase).toHaveBeenCalledWith(caseA.id))
  fireEvent.click(await screen.findByRole('button', { name: /SKU-B/ }))
  expect(await screen.findByText('MUG-11')).toBeVisible()
  complete()
  await waitFor(() => expect(getOrderCase).toHaveBeenCalledWith(caseB.id))
  expect(screen.queryByText('Late item A')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Create case' })).toBeNull()
})
it('opens the requested case outside page one and comments by id', async () => {
  vi.mocked(listOrderCases).mockResolvedValue(page([caseA], 51))
  vi.mocked(addOrderCaseComment).mockResolvedValue(caseB)
  show(caseB.id, ['ORDERS:WRITE'])
  expect(await screen.findByText('MUG-11')).toBeVisible()
  fireEvent.change(screen.getByPlaceholderText('Write a comment'), {
    target: { value: 'Update B' },
  })
  fireEvent.click(screen.getByRole('button', { name: /Add comment/i }))
  await waitFor(() => expect(addOrderCaseComment).toHaveBeenCalledWith(caseB.id, 'Update B'))
  expect(getOrderCase).not.toHaveBeenCalledWith(caseA.id)
})
it('rejects a detail from another shop', async () => {
  vi.mocked(getOrderCase).mockResolvedValue({ ...caseB, shopId: 'other' })
  show(caseB.id)
  expect(await screen.findByText('Access denied')).toBeVisible()
  expect(screen.queryByText('MUG-11')).toBeNull()
})
it('shows historical cases on later pages', async () => {
  const history = { ...caseB, status: 'RESOLVED' as const, resolutionNote: 'Done' }
  vi.mocked(listOrderCases)
    .mockResolvedValueOnce(page([caseA], 51))
    .mockResolvedValue(page([history], 51, 2))
  vi.mocked(getOrderCase).mockResolvedValueOnce(caseA).mockResolvedValue(history)
  show()
  fireEvent.click(await screen.findByText('2'))
  expect(await screen.findByText('Done')).toBeVisible()
  expect(listOrderCases).toHaveBeenCalledWith('order-1', 2, 20)
})

it('keeps unsaved note and reloads a concurrent resolution without retrying', async () => {
  vi.mocked(getOrderCase)
    .mockResolvedValueOnce({ ...caseA, allowedActions: ['RESOLVE'] })
    .mockResolvedValue({ ...caseA, status: 'RESOLVED', resolutionNote: 'Closed elsewhere' })
  vi.mocked(resolveOrderCase).mockRejectedValue(new ApiError('Conflict', { status: 409 }))
  show(caseA.id, ['ORDERS:CASE_MANAGE', 'ORDERS:WRITE'])
  fireEvent.change(await screen.findByPlaceholderText('Resolution or cancellation note'), {
    target: { value: 'My note' },
  })
  fireEvent.click(screen.getByRole('button', { name: /Resolve case/i }))
  expect(await screen.findByText('Closed elsewhere')).toBeVisible()
  expect(screen.getByDisplayValue('My note')).toBeVisible()
  expect(resolveOrderCase).toHaveBeenCalledTimes(1)
})
