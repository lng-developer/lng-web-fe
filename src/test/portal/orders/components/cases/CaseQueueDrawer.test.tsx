import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { it, afterEach, beforeEach, vi, expect } from 'vitest'
import i18n from '@/shared/i18n/i18n'

import { CaseQueueDrawer } from '@/features/portal/orders/components/cases/CaseQueueDrawer'
import { queryOrderCases } from '@/features/portal/orders/api/orderApi'
import { caseA, page } from '../../fixtures/autoCase'
vi.mock('@/features/portal/orders/api/orderApi', async (original) => ({
  ...(await original<typeof import('@/features/portal/orders/api/orderApi')>()),
  queryOrderCases: vi.fn(),
}))
afterEach(cleanup)
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('vi')
})
it('uses server totals, scoped pages, false and resets page on impact changes', async () => {
  vi.mocked(queryOrderCases).mockResolvedValue(page([caseA], 63))
  const client = new QueryClient()
  const view = (shopId: string, open = true) => (
    <QueryClientProvider client={client}>
      <App>
        <CaseQueueDrawer open={open} onClose={vi.fn()} shopId={shopId} vendors={[]} />
      </App>
    </QueryClientProvider>
  )
  const { rerender } = render(view('shop-1', false))
  expect(queryOrderCases).not.toHaveBeenCalled()
  rerender(view('shop-1'))
  expect(await screen.findByText('63')).toBeVisible()
  fireEvent.click(screen.getByText('2'))
  await waitFor(() =>
    expect(queryOrderCases).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, shopId: 'shop-1', status: 'OPEN' }),
    ),
  )
  fireEvent.click(screen.getByRole('radio', { name: 'Cảnh báo' }))
  await waitFor(() =>
    expect(queryOrderCases).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, shopId: 'shop-1', blocking: false }),
    ),
  )
  rerender(view('shop-2'))
  await waitFor(() =>
    expect(queryOrderCases).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, shopId: 'shop-2' }),
    ),
  )
  expect(screen.queryByText('EXTERNAL-1')).toBeNull()
})
