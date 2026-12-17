import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  getVendorSubmission,
  getVendorSubmissionPayloadPreview,
  type VendorSubmission,
  getVendorSubmissionSummary,
  listVendorSubmissions,
  submitVendorSubmission,
} from '@/features/portal/vendor-submissions/api/vendorSubmissionApi'
import { VendorSubmissionWorkbenchPage } from '@/features/portal/vendor-submissions/pages/VendorSubmissionWorkbenchPage'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => undefined,
}))

vi.mock('@/features/portal/vendor-submissions/api/vendorSubmissionApi', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/portal/vendor-submissions/api/vendorSubmissionApi')
  >()),
  getVendorSubmission: vi.fn(),
  getVendorSubmissionPayloadPreview: vi.fn(),
  listVendorSubmissions: vi.fn(),
  submitVendorSubmission: vi.fn(),
  getVendorSubmissionSummary: vi.fn(),
}))

const account: CurrentAccount = {
  account: {
    id: 'vendor-submission-reader',
    email: 'vendor-submission@lng.co',
    mustChangePassword: false,
  },
  roles: [],
  permissions: ['VENDOR_SUBMISSIONS:READ'],
  scopes: [],
  profileSetupRequired: false,
}

function renderPage(url = '/portal/vendor-submissions', currentAccount = account) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AppProviders>
        <VendorSubmissionWorkbenchPage account={currentAccount} />
      </AppProviders>
    </MemoryRouter>,
  )
}

describe('VendorSubmissionWorkbenchPage', () => {
  afterEach(cleanup)

  beforeEach(async () => {
    vi.clearAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
    vi.mocked(listVendorSubmissions).mockImplementation(async (params) => ({
      items: [],
      pagination: { total: 40, page: params.page, limit: params.limit },
    }))
    vi.mocked(getVendorSubmissionSummary).mockResolvedValue({
      total: 40,
      ready: 10,
      submitted: 20,
      failed: 5,
      cancelled: 5,
      byStatus: {},
    })
  })

  it.each([
    ['READY', true, true],
    ['SUBMITTED', true, false],
    ['FAILED', false, true],
    ['NEEDS_REVIEW', false, false],
    ['SUBMITTING', false, false],
    ['CANCELLED', false, false],
  ] as const)(
    'matches failure and cancellation transitions for %s',
    async (status, fail, cancel) => {
      vi.mocked(getVendorSubmission).mockResolvedValue({
        id: 'sub-1',
        shopId: 'shop-1',
        status,
        provider: 'MANUAL',
      } as VendorSubmission)
      renderPage('/portal/vendor-submissions?resourceId=sub-1', {
        ...account,
        permissions: ['VENDOR_SUBMISSIONS:READ', 'VENDOR_SUBMISSIONS:WRITE'],
      })
      await screen.findByRole('button', { name: /Preview payload$/ })
      expect(Boolean(screen.queryByRole('button', { name: /Mark failed$/ }))).toBe(fail)
      expect(Boolean(screen.queryByRole('button', { name: /Cancel submission$/ }))).toBe(cancel)
    },
  )

  it('shows awaiting payment without a charge action for read-only operators', async () => {
    const row = {
      id: 'sub-1',
      shopId: 'shop-1',
      externalOrderId: 'order-1',
      provider: 'TWINKLPRINT',
      status: 'SUBMITTED',
      vendorExternalOrderId: 'TEST-1',
      awaitingPaymentAmount: 1100,
      submittedResponse: { placed: false },
    } as VendorSubmission
    vi.mocked(listVendorSubmissions).mockResolvedValue({
      items: [row],
      pagination: { total: 1, page: 1, limit: 10 },
    })
    vi.mocked(getVendorSubmission).mockResolvedValue(row)
    renderPage('/portal/vendor-submissions?resourceId=sub-1')
    await waitFor(() => expect(screen.getAllByText('Awaiting Payment · USD 11.00')).toHaveLength(2))
    expect(screen.queryByRole('button', { name: 'Place' })).not.toBeInTheDocument()
  })

  it('explains when a submitted TwinklPrint order still needs confirmation', async () => {
    vi.mocked(getVendorSubmission).mockResolvedValue({
      id: 'sub-1',
      provider: 'TWINKLPRINT',
      status: 'SUBMITTED',
      submittedResponse: { placed: false },
    } as VendorSubmission)
    renderPage('/portal/vendor-submissions?resourceId=sub-1')
    expect(await screen.findByText(/Check the order in TwinklPrint/)).toBeInTheDocument()
  })

  it('shows separate Merchize code, retry reference and technical receipt ID', async () => {
    vi.mocked(getVendorSubmission).mockResolvedValue({
      id: 'sub-1',
      externalOrderId: 'marketplace-order',
      provider: 'MERCHIZE',
      vendorOrderCode: 'RY-65286-27564',
      vendorOrderReference: 'marketplace-order-R2',
      vendorExternalOrderId: '692839abc123456789abcdef',
      status: 'SUBMITTED',
      submitAttemptCount: 2,
    } as VendorSubmission)
    renderPage('/portal/vendor-submissions?resourceId=sub-1')
    expect(await screen.findByText('RY-65286-27564')).toBeVisible()
    expect(screen.getByText('marketplace-order-R2')).toBeVisible()
    expect(screen.getByText('Vendor technical ID')).toBeVisible()
    expect(screen.getByText('692839abc123456789abcdef')).toBeVisible()
  })

  it('keeps submission columns compact within a stable table width', async () => {
    renderPage()

    await waitFor(() =>
      expect(listVendorSubmissions).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 10 }),
        expect.any(AbortSignal),
      ),
    )

    const table = document.querySelector<HTMLTableElement>('.ant-table-container table')
    expect(table).toHaveStyle({ width: '1100px', tableLayout: 'fixed' })
  })

  it('lets an order search navigate past the first ten results', async () => {
    renderPage()
    fireEvent.change(screen.getByPlaceholderText(/Order ID, SKU/), {
      target: { value: 'order' },
    })
    await waitFor(() =>
      expect(listVendorSubmissions).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, limit: 10, search: 'order' }),
        expect.any(AbortSignal),
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
    await waitFor(() =>
      expect(listVendorSubmissions).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 4, limit: 10, search: 'order' }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('cancels a superseded vendor submission summary when the order filter changes', async () => {
    const loadSummary = vi.mocked(getVendorSubmissionSummary)
    loadSummary.mockImplementationOnce(() => new Promise(() => undefined))
    renderPage()

    await waitFor(() => expect(loadSummary).toHaveBeenCalledTimes(1))
    const previousSignal = loadSummary.mock.calls[0][1]
    expect(previousSignal?.aborted).toBe(false)

    fireEvent.change(screen.getByPlaceholderText(/Order ID, SKU/), {
      target: { value: 'order-123' },
    })
    await waitFor(() =>
      expect(loadSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'order-123' }),
        expect.any(AbortSignal),
      ),
    )
    expect(previousSignal?.aborted).toBe(true)
  })

  it('cancels the payload preview when the dialog closes', async () => {
    vi.mocked(getVendorSubmission).mockResolvedValue({
      id: 'sub-1',
      externalOrderId: 'marketplace-order',
      provider: 'MERCHIZE',
      status: 'SUBMITTED',
      submitAttemptCount: 1,
    } as VendorSubmission)
    vi.mocked(getVendorSubmissionPayloadPreview).mockImplementationOnce(
      () => new Promise(() => undefined),
    )
    renderPage('/portal/vendor-submissions?resourceId=sub-1')

    fireEvent.click(await screen.findByRole('button', { name: /Preview payload$/ }))
    expect(getVendorSubmission).toHaveBeenCalledWith('sub-1', expect.any(AbortSignal))
    await waitFor(() =>
      expect(getVendorSubmissionPayloadPreview).toHaveBeenCalledWith(
        'sub-1',
        expect.any(AbortSignal),
      ),
    )
    const signal = vi.mocked(getVendorSubmissionPayloadPreview).mock.calls[0][1]
    const previewTitle = await screen.findByText('Vendor payload preview')
    const preview = previewTitle.closest<HTMLElement>('[role="dialog"]')!
    fireEvent.click(within(preview).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(signal?.aborted).toBe(true))
  })

  it('loads and displays summary metrics', async () => {
    renderPage()

    await waitFor(() => expect(getVendorSubmissionSummary).toHaveBeenCalled())
    expect(await screen.findByText('Total')).toBeInTheDocument()
    expect(await screen.findByText('Ready')).toBeInTheDocument()
  })

  it('falls back to row items for summary metrics when api summary returns zeros', async () => {
    vi.mocked(getVendorSubmissionSummary).mockResolvedValue({
      total: 0,
      ready: 0,
      submitted: 0,
      failed: 0,
      cancelled: 0,
      byStatus: {},
    })
    vi.mocked(listVendorSubmissions).mockResolvedValue({
      items: [
        {
          id: 'sub-1',
          externalOrderId: '113-4423297-7689028',
          sku: 'J2512-TS25-111126-01',
          status: 'SUBMITTED',
          submitAttemptCount: 1,
        } as unknown as import('@/features/portal/vendor-submissions/api/vendorSubmissionApi').VendorSubmission,
      ],
      pagination: { total: 1, page: 1, limit: 50 },
    })

    renderPage()

    await waitFor(() => expect(screen.getByText('113-4423297-7689028')).toBeInTheDocument())
    expect(screen.getAllByText('1').length).toBeGreaterThanOrEqual(2)
  })

  it('keeps actions and details with their submission when vendors share an order', async () => {
    const items = [
      {
        id: 'sub-1',
        shopId: 'a',
        externalOrderId: 'same',
        vendorName: 'First',
        status: 'SUBMITTED',
      },
      { id: 'sub-2', shopId: 'a', externalOrderId: 'same', vendorName: 'Second', status: 'READY' },
      { id: 'sub-3', shopId: 'b', externalOrderId: 'same', vendorName: 'Third', status: 'READY' },
    ] as VendorSubmission[]
    vi.mocked(listVendorSubmissions).mockResolvedValue({
      items,
      pagination: { total: 3, page: 1, limit: 10 },
    })
    vi.mocked(submitVendorSubmission).mockResolvedValue(items[1])
    vi.mocked(getVendorSubmission).mockResolvedValue(items[1])
    renderPage(undefined, {
      ...account,
      scopes: [
        {
          assignmentId: 'vendor-write',
          scopeType: 'shop',
          scopeId: 'a',
          resourceId: null,
          roles: [],
          permissions: ['VENDOR_SUBMISSIONS:WRITE'],
        },
      ],
    })
    const submit = await screen.findByText('Submit', { selector: 'button span' })
    const row = submit.closest('tr')!
    expect(row).toHaveTextContent('Second')
    fireEvent.click(submit)
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText(/same .* Second .* a/)).toBeInTheDocument()
    fireEvent.click(dialog.getByText('Confirm'))
    await waitFor(() => expect(submitVendorSubmission).toHaveBeenCalledWith('sub-2'))
    fireEvent.click(row)
    await waitFor(() =>
      expect(getVendorSubmission).toHaveBeenCalledWith('sub-2', expect.any(AbortSignal)),
    )
  }, 15000)

  it('counts only fully cancelled orders when summary totals are derived from rows', async () => {
    vi.mocked(getVendorSubmissionSummary).mockResolvedValue({
      total: 0,
      ready: 0,
      submitted: 0,
      failed: 0,
      cancelled: 0,
      byStatus: {},
    })
    vi.mocked(listVendorSubmissions).mockResolvedValue({
      items: [
        { id: 'sub-1', externalOrderId: 'mixed-order', status: 'CANCELLED' },
        { id: 'sub-2', externalOrderId: 'mixed-order', status: 'READY' },
        { id: 'sub-3', externalOrderId: 'cancelled-order', status: 'CANCELLED' },
      ] as VendorSubmission[],
      pagination: { total: 3, page: 1, limit: 50 },
    })
    renderPage()

    expect(await screen.findAllByText('mixed-order')).toHaveLength(2)
    const cancelledMetric = within(
      screen.getByText('Cancelled', { selector: 'span[class*="metricLabel"]' }).parentElement!,
    )
    expect(await cancelledMetric.findByText('1')).toBeVisible()
  })
})
