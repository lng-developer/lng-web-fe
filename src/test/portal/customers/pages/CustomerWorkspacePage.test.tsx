import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { CustomerWorkspacePage } from '@/features/portal/customers/pages/CustomerWorkspacePage'
import { apiClient } from '@/shared/api'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/shared/api', () => ({ apiClient: { get: vi.fn() } }))

const customer = {
  id: 'customer-1',
  name: 'Linh Nguyen',
  emailMasked: 'l***@example.com',
  lifecycle: 'RETURNING',
  careStatus: 'NONE',
  orderCount: 1,
  totalRevenueAmount: 1200,
  currency: 'USD',
  countries: [],
  shops: [],
}

const summary = {
  total: 1,
  newCount: 0,
  returningCount: 1,
  needsFollowUpCount: 0,
  totalRevenueAmount: 1200,
}
const list = { items: [customer], page: 1, limit: 10, total: 1 }

const get = vi.mocked(apiClient.get)

beforeEach(async () => {
  queryClient.clear()
  get.mockReset()
  await i18n.changeLanguage('en')
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
  queryClient.clear()
})

function renderWorkspace() {
  return render(
    <AppProviders>
      <CustomerWorkspacePage />
    </AppProviders>,
  )
}

it.each(['a', 'b'])('requires list and export in the same shop (export on %s)', (shopId) => {
  useAuthStore.getState().setAuthData({
    account: {
      id: 'viewer',
      email: 'viewer@example.com',
      actionRbac: true,
      scopes: ['a', 'b'].map((scopeId) => ({
        assignmentId: scopeId,
        scopeType: 'shop',
        scopeId,
        resourceId: null,
        roles: [],
        permissions: [
          ...(scopeId === 'a' ? ['CUSTOMERS:LIST'] : []),
          ...(scopeId === shopId ? ['CUSTOMERS:EXPORT'] : []),
        ],
      })),
    },
  })
  get.mockImplementation(() => new Promise(() => undefined))
  renderWorkspace()
  expect(Boolean(screen.queryByText('Export CSV'))).toBe(shopId === 'a')
})

it('cancels the previous customer list and summary requests when search changes', async () => {
  get.mockImplementation((path, config) => {
    if (!config?.params.search) return new Promise(() => undefined)
    return Promise.resolve({ data: path === '/api/customers' ? list : summary })
  })
  renderWorkspace()

  await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  const previousSignals = get.mock.calls.map(([, config]) => config?.signal)
  expect(previousSignals.map((signal) => signal?.aborted)).toEqual([false, false])

  fireEvent.change(screen.getByPlaceholderText('Search customer'), { target: { value: 'Linh' } })
  expect(await screen.findByText('Linh Nguyen')).toBeVisible()

  expect(get).toHaveBeenCalledWith('/api/customers', {
    params: { page: 1, limit: 10, search: 'Linh', sort: 'lastOrderDesc' },
    signal: expect.any(AbortSignal),
  })
  expect(get).toHaveBeenCalledWith('/api/customers/summary', {
    params: { search: 'Linh' },
    signal: expect.any(AbortSignal),
  })
  expect(previousSignals.map((signal) => signal?.aborted)).toEqual([true, true])
})

it('filters both customer rows and summary by exact full names pasted from a spreadsheet', async () => {
  get.mockImplementation(async (path) => ({
    data: path === '/api/customers' ? { ...list, batchMatched: ['Linh Nguyen'] } : summary,
  }))
  renderWorkspace()
  fireEvent.paste(screen.getByPlaceholderText('Search customer'), {
    clipboardData: { getData: () => 'Linh Nguyen\nAnh Tran\tLinh Nguyen' },
  })
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Apply' }))
  const results = await screen.findByRole('button', { name: 'View missing values' })
  expect(results).toHaveTextContent('1/2')
  fireEvent.click(results)
  expect(await screen.findByText('1 matched · 1 missing')).toBeVisible()
  expect(await screen.findByLabelText('Missing values')).toHaveValue('Anh Tran')
  const batchSearch = { field: 'customer', values: ['Linh Nguyen', 'Anh Tran'] }
  for (const path of ['/api/customers', '/api/customers/summary']) {
    expect(get).toHaveBeenCalledWith(
      path,
      expect.objectContaining({ params: expect.objectContaining({ batchSearch }) }),
    )
  }
  expect(screen.queryByText('All time')).not.toBeInTheDocument()
})

it('cancels customer details and timeline requests when the dialog closes', async () => {
  get.mockImplementation((path) => {
    if (path === '/api/customers') return Promise.resolve({ data: list })
    if (path === '/api/customers/summary') return Promise.resolve({ data: summary })
    return new Promise(() => undefined)
  })
  renderWorkspace()
  fireEvent.click(await screen.findByRole('button', { name: /View$/ }))

  await waitFor(() => {
    expect(get).toHaveBeenCalledWith('/api/customers/customer-1', {
      signal: expect.any(AbortSignal),
    })
    expect(get).toHaveBeenCalledWith('/api/customers/customer-1/timeline', {
      params: { limit: 40 },
      signal: expect.any(AbortSignal),
    })
  })
  const detailRequests = get.mock.calls.filter(([path]) =>
    path.startsWith('/api/customers/customer-1'),
  )
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }))

  await waitFor(() =>
    expect(detailRequests.map(([, config]) => config?.signal?.aborted)).toEqual([true, true]),
  )
})

it('offers to retry unavailable summary totals while the customer list stays visible', async () => {
  queryClient.setQueryDefaults(['customers', 'summary'], { retry: false })
  let shouldFail = true
  get.mockImplementation((path) => {
    if (path === '/api/customers') return Promise.resolve({ data: list })
    if (shouldFail) return Promise.reject(new Error('Summary service unavailable'))
    return Promise.resolve({ data: summary })
  })
  renderWorkspace()

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Failed to load customer summary')
  expect(screen.getByText('Linh Nguyen')).toBeVisible()
  const total = within(screen.getByText('Total customers').parentElement!)
  expect(total.queryByText('0')).toBeNull()

  shouldFail = false
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }))
  expect(await total.findByText('1')).toBeVisible()
  expect(screen.queryByText('Failed to load customer summary')).toBeNull()
})
