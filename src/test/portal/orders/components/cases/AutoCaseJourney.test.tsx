import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { it, afterEach, vi, expect } from 'vitest'
import { OrderCaseModal } from '@/features/portal/orders/components/OrderCaseModal'
import { getOrderCase, listOrderCases } from '@/features/portal/orders/api/orderApi'
import i18n from '@/shared/i18n/i18n'
import { caseA, caseB, page } from '../../fixtures/autoCase'
vi.mock('@/features/portal/orders/api/orderApi', async (original) => ({
  ...(await original<typeof import('@/features/portal/orders/api/orderApi')>()),
  getOrderCase: vi.fn(),
  listOrderCases: vi.fn(),
}))
afterEach(cleanup)
it.each(['vi', 'en'])('keeps the warning and resolved address history in %s', async (lng) => {
  vi.resetAllMocks()
  await i18n.changeLanguage(lng)
  const resolved = {
    ...caseA,
    status: 'RESOLVED' as const,
    resolutionNote: 'Verified',
    evidenceAt: '2026-12-15T01:00:00Z',
  }
  vi.mocked(listOrderCases)
    .mockResolvedValueOnce(page([caseA, caseB]))
    .mockResolvedValue(page([resolved, caseB]))
  vi.mocked(getOrderCase).mockResolvedValueOnce(caseA).mockResolvedValue(resolved)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App>
        <OrderCaseModal open onClose={vi.fn()} orderId="order-1" shopId="shop-1" />
      </App>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(getOrderCase).toHaveBeenCalledWith(caseA.id))
  fireEvent.click(screen.getByRole('button', { name: lng === 'vi' ? 'Làm mới' : 'Refresh' }))
  expect(await screen.findByText('Verified')).toBeVisible()
  expect(screen.getByText(lng === 'vi' ? 'Bằng chứng' : 'Evidence')).toBeVisible()
  expect(
    screen.getByText(
      lng === 'vi' ? 'Chờ tracking quá 48 giờ' : 'Waiting for tracking over 48 hours',
    ),
  ).toBeVisible()
  expect(screen.queryByText('ADDRESS_INVALID')).toBeNull()
})
