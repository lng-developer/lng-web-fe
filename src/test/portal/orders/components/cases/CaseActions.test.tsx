import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { it, afterEach, beforeEach, vi, expect } from 'vitest'
import i18n from '@/shared/i18n/i18n'

import { CaseActions } from '@/features/portal/orders/components/cases/CaseActions'
import { retryVendorSubmission } from '@/features/portal/vendor-submissions/api/vendorSubmissionApi'
import { caseA } from '../../fixtures/autoCase'
import type { OrderCase } from '@/features/portal/orders/api/orderApi'
vi.mock('@/features/portal/vendor-submissions/api/vendorSubmissionApi', async (original) => ({
  ...(await original<
    typeof import('@/features/portal/vendor-submissions/api/vendorSubmissionApi')
  >()),
  retryVendorSubmission: vi.fn(),
}))
afterEach(cleanup)
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('vi')
})
function show(patch: Partial<OrderCase>, permissions = ['VENDOR_SUBMISSIONS:WRITE']) {
  const row: OrderCase = {
    ...caseA,
    caseType: 'VENDOR_SUBMISSION',
    reasonCode: 'VENDOR_SUBMIT_FAILED',
    vendorSubmissionId: 'sub-a',
    allowedActions: ['RETRY_VENDOR'],
    ...patch,
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App>
        <CaseActions
          row={row}
          account={{ permissions, roles: [], scopes: [] }}
          pending={false}
          onAction={vi.fn()}
        />
      </App>
    </QueryClientProvider>,
  )
}
it.each([
  { reasonCode: 'VENDOR_NEEDS_REVIEW' },
  { vendorSubmissionId: null },
  { status: 'RESOLVED' as const },
  { allowedActions: undefined },
])('suppresses unsafe retries %o', (patch) => {
  show(patch)
  expect(screen.queryByText('Thử lại với vendor')).toBeNull()
  expect(retryVendorSubmission).not.toHaveBeenCalled()
})
it('requires vendor permission', () => {
  show({}, ['ORDERS:WRITE'])
  expect(screen.queryByText('Thử lại với vendor')).toBeNull()
})
it('requires confirmation and a reason without forcing resend', async () => {
  show({})
  fireEvent.click(screen.getByText('Thử lại với vendor'))
  const confirm = screen.getByRole('button', { name: 'Xác nhận thử lại' })
  fireEvent.click(confirm)
  expect(retryVendorSubmission).not.toHaveBeenCalled()
  fireEvent.change(screen.getByPlaceholderText('Lý do thử lại'), {
    target: { value: 'Verified failed' },
  })
  fireEvent.click(confirm)
  await waitFor(() =>
    expect(retryVendorSubmission).toHaveBeenCalledWith('sub-a', 'Verified failed'),
  )
  expect(retryVendorSubmission).toHaveBeenCalledTimes(1)
})
