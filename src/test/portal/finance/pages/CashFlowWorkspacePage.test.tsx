import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { listCashFlow } from '@/features/portal/finance/api/financeApi'
import { CashFlowWorkspacePage } from '@/features/portal/finance/pages/CashFlowWorkspacePage'
import { listShops } from '@/features/portal/shops/api/shopApi'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/finance/api/financeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/finance/api/financeApi')>()),
  listCashFlow: vi.fn(),
}))
vi.mock('@/features/portal/shops/api/shopApi', () => ({ listShops: vi.fn() }))

afterEach(() => {
  cleanup()
  queryClient.clear()
})

beforeEach(() => {
  vi.mocked(listShops).mockResolvedValue({ items: [], total: 0, page: 1, limit: 100 } as never)
  vi.mocked(listCashFlow).mockResolvedValue({
    summaryByCurrency: [
      {
        currency: 'USD',
        transactionNetAmount: 2312,
        deferredOrderAmount: 2122924,
        deferredRefundAmount: -18964,
        deferredNetAmount: 2103960,
        deferredCount: 450,
        releasedOrderAmount: 554748,
        releasedRefundAmount: -33818,
        releasedAdsAmount: -275993,
        releasedNetAmount: 244937,
        releasedCount: 163,
        feeAmount: -425,
        settlementPayoutAmount: 1907,
        settlementPrincipalAmount: 813322,
        settlementShippingAmount: 81665,
        settlementItemFeesAmount: -69127,
        settlementOrderNetAmount: 825860,
        settlementRefundAmount: -57364,
        settlementChargebackAmount: -2063,
        settlementAdsAmount: -703010,
        unlinkedCount: 2,
        payoutVarianceCount: 0,
      },
    ],
    dailyTransactions: [
      {
        currency: 'USD',
        date: '2026-12-17',
        deferredOrderAmount: 390483,
        deferredRefundAmount: -15298,
        deferredNetAmount: 375185,
        deferredCount: 81,
        releasedOrderAmount: 122107,
        releasedRefundAmount: -8225,
        releasedAdsAmount: 0,
        releasedNetAmount: 113882,
        releasedCount: 29,
      },
    ],
    dailySettlementActivity: [],
    payoutByDepositDate: [],
    releaseScheduleByDate: [
      {
        currency: 'USD',
        date: '2027-01-05',
        deferredOrderAmount: 4553,
        deferredRefundAmount: 0,
        deferredNetAmount: 4553,
        txCount: 1,
      },
    ],
    importErrorCount: 0,
    items: [],
    pagination: { total: 0, page: 1, limit: 10 },
  })
})

it('uses one scope for cards and movements, then filters exceptions server-side', async () => {
  await i18n.changeLanguage('vi')
  render(
    <MemoryRouter>
      <AppProviders>
        <CashFlowWorkspacePage />
      </AppProviders>
    </MemoryRouter>,
  )

  await screen.findByText('Giao dịch ròng')
  fireEvent.click(screen.getByRole('button', { name: 'Xem mục chưa liên kết' }))

  await waitFor(() =>
    expect(listCashFlow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'UNLINKED',
        page: 1,
        timeZone: 'America/Los_Angeles',
        dateFrom: expect.stringMatching(/T0[78]:00:00\.000Z$/),
      }),
      expect.any(AbortSignal),
    ),
  )
  expect(screen.getByText('Danh sách ngoại lệ: Chưa liên kết')).toBeInTheDocument()
})

it('filters deferred transactions and supports daily drill-down', async () => {
  await i18n.changeLanguage('vi')
  render(
    <MemoryRouter>
      <AppProviders>
        <CashFlowWorkspacePage />
      </AppProviders>
    </MemoryRouter>,
  )

  await screen.findByText('Đang bị sàn giam (Deferred)')
  fireEvent.click(screen.getByRole('button', { name: 'Xem tiền bị giam' }))

  await waitFor(() =>
    expect(listCashFlow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        sourceKind: 'TRANSACTION',
        transactionStatus: 'DEFERRED',
        groupBy: 'ORDER',
        page: 1,
      }),
      expect.any(AbortSignal),
    ),
  )

  fireEvent.click(await screen.findByText('2026-12-17'))
  await waitFor(() =>
    expect(listCashFlow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        dateFrom: '2026-12-17T00:00:00.000Z',
        dateTo: '2026-12-17T23:59:59.999Z',
      }),
      expect.any(AbortSignal),
    ),
  )
})
