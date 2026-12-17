import { MemoryRouter } from 'react-router-dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { listImportedFinanceData } from '@/features/portal/finance/api/financeApi'
import { TransactionLedgerPage } from '@/features/portal/finance/pages/TransactionLedgerPage'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { DEFAULT_REPORT_TIMEZONE, useReportTimeZone } from '@/shared/theme/useReportTimeZone'

vi.mock('@/features/portal/finance/api/financeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/finance/api/financeApi')>()),
  listImportedFinanceData: vi.fn(),
}))

describe('TransactionLedgerPage', () => {
  afterEach(() => useReportTimeZone.getState().setTimeZone(DEFAULT_REPORT_TIMEZONE))
  beforeEach(() => {
    queryClient.clear()
    vi.clearAllMocks()
    vi.mocked(listImportedFinanceData).mockResolvedValue({
      items: [
        {
          id: 'transaction-1',
          postedDate: '2026-09-17',
          postedAt: '2026-09-17T00:00:00.000Z',
          transactionType: 'Order Payment',
          transactionStatus: 'Released',
          externalOrderId: '111-6597703-1797039',
          amount: 2312,
          currency: 'USD',
          feeSummary: { totalAmount: 425 },
        },
      ],
      pagination: { total: 1, page: 1, limit: 20 },
    })
  })

  it('keeps the ledger filters together and clears an order search independently', async () => {
    await i18n.changeLanguage('en')
    render(
      <MemoryRouter>
        <AppProviders>
          <TransactionLedgerPage />
        </AppProviders>
      </MemoryRouter>,
    )
    const ledger = within(screen.getByRole('region', { name: 'Transaction Ledger (Audit)' }))
    const filters = within(ledger.getByRole('search', { name: 'Transaction ledger filters' }))
    expect(ledger.queryByRole('heading', { name: 'Transaction Ledger (Audit)' })).toBeNull()
    expect(filters.getByPlaceholderText('Transaction type')).toBeVisible()
    expect(filters.getByRole('combobox', { name: 'Link status' })).toBeVisible()
    const status = filters.getByRole('textbox', { name: 'Transaction status' })
    const order = filters.getByRole('textbox', { name: 'Order ID' })
    fireEvent.change(order, { target: { value: 'order-1' } })
    await waitFor(() =>
      expect(listImportedFinanceData).toHaveBeenLastCalledWith(
        'transactions',
        expect.objectContaining({ search: 'order-1', transactionStatus: undefined }),
        expect.any(AbortSignal),
      ),
    )
    fireEvent.change(status, { target: { value: 'Released' } })
    await waitFor(() =>
      expect(listImportedFinanceData).toHaveBeenLastCalledWith(
        'transactions',
        expect.objectContaining({ search: 'order-1', page: 1, transactionStatus: 'Released' }),
        expect.any(AbortSignal),
      ),
    )
    const active = vi.mocked(listImportedFinanceData).mock.calls.at(-1)?.[1]
    expect(active).not.toHaveProperty('dateFrom')
    expect(active).not.toHaveProperty('dateTo')
    fireEvent.change(order, { target: { value: '' } })
    await waitFor(() =>
      expect(listImportedFinanceData).toHaveBeenLastCalledWith(
        'transactions',
        expect.objectContaining({
          search: undefined,
          transactionStatus: 'Released',
          dateFrom: expect.any(String),
          dateTo: expect.any(String),
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('shows imported transaction net amount and fees', async () => {
    await i18n.changeLanguage('vi')
    useReportTimeZone.getState().setTimeZone('America/Los_Angeles')
    render(
      <MemoryRouter>
        <AppProviders>
          <TransactionLedgerPage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Order Payment')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Trạng thái giao dịch' })).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Số tiền ròng' })).toBeVisible()
    expect(screen.getByText('17/09/2026')).toBeInTheDocument()
    expect(screen.getByText('23.12 USD')).toBeInTheDocument()
    expect(screen.getByText('4.25 USD')).toBeInTheDocument()
    expect(listImportedFinanceData).toHaveBeenCalledWith(
      'transactions',
      {
        page: 1,
        limit: 10,
        timeZone: 'America/Los_Angeles',
        dateFrom: expect.stringMatching(/T0[78]:00:00\.000Z$/),
        dateTo: expect.any(String),
        transactionType: undefined,
        transactionStatus: undefined,
        search: undefined,
        linkStatus: undefined,
      },
      expect.any(AbortSignal),
    )
  })
})
