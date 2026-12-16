import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { it, afterEach, beforeEach, vi, expect } from 'vitest'
import i18n from '@/shared/i18n/i18n'

import { CaseActions } from '@/features/portal/orders/components/cases/CaseActions'
import { apiClient } from '@/shared/api'
import { orderKeys, orderWorkbenchDetailParams } from '@/features/portal/orders/api/orderKeys'
import { caseA } from '../../fixtures/autoCase'
import type { OrderCase } from '@/features/portal/orders/api/orderApi'
vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn() },
}))
afterEach(cleanup)
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('vi')
})
function show(
  patch: Partial<OrderCase>,
  permissions = ['VENDOR_SUBMISSIONS:WRITE'],
  client = new QueryClient(),
) {
  const row: OrderCase = {
    ...caseA,
    caseType: 'VENDOR_SUBMISSION',
    reasonCode: 'VENDOR_SUBMIT_FAILED',
    vendorSubmissionId: 'sub-a',
    scopeType: 'SUBMISSION',
    scopeId: 'sub-a',
    allowedActions: ['RETRY_VENDOR'],
    ...patch,
  }
  render(
    <QueryClientProvider client={client}>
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
  { orderItemId: null },
  { scopeId: 'sub-b' },
  { reasonCode: 'VENDOR_SELECTION_CHANGED' },
  { status: 'RESOLVED' as const },
  { allowedActions: undefined },
])('suppresses unsafe retries %o', (patch) => {
  show(patch)
  expect(screen.queryByText('Thử lại với vendor')).toBeNull()
  expect(apiClient.post).not.toHaveBeenCalled()
})
it('requires vendor permission', () => {
  show({}, ['ORDERS:WRITE'])
  expect(screen.queryByText('Thử lại với vendor')).toBeNull()
})
it.each(['VENDOR_SUBMIT_FAILED', 'VENDOR_OUT_OF_STOCK'])(
  'resends %s once after an explicit check and a reason',
  async (reasonCode) => {
    show({ reasonCode })
    fireEvent.click(screen.getByText('Thử lại với vendor'))
    const confirm = screen.getByRole('button', { name: 'Xác nhận gửi lại' })
    const reason = screen.getByPlaceholderText('Lý do thử lại')
    const verified = screen.getByRole('checkbox')
    expect(screen.getByText(/EXTERNAL-1.*item-a.*sub-a/)).toBeVisible()
    expect(verified).not.toBeChecked()
    expect(confirm).toBeDisabled()
    fireEvent.change(reason, { target: { value: 'Verified failed' } })
    fireEvent.keyDown(reason, { key: 'Enter', code: 'Enter', ctrlKey: true })
    expect(apiClient.post).not.toHaveBeenCalled()
    fireEvent.click(verified)
    fireEvent.change(reason, { target: { value: '   ' } })
    fireEvent.click(confirm)
    expect(apiClient.post).not.toHaveBeenCalled()
    fireEvent.change(reason, {
      target: { value: 'Verified failed' },
    })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith('/api/vendor-submissions/sub-a/retry', {
        reason: 'Verified failed',
        resend: true,
      }),
    )
    expect(apiClient.post).toHaveBeenCalledTimes(1)
  },
)

const remap = {
  reasonCode: 'VENDOR_OUT_OF_STOCK',
  allowedActions: ['REMAP'],
} satisfies Partial<OrderCase>
function orderWithItems(shopId = 'shop-1') {
  const client = new QueryClient()
  client.setQueryData(orderKeys.workbench(orderWorkbenchDetailParams(caseA.orderId)), {
    items: [
      {
        order: { id: caseA.orderId, shopId },
        items: ['item-b', 'item-a'].map((id) => ({
          item: { id, status: 'READY_TO_SEND_VENDOR' },
          mapping: { vendorProduct: { id: 'old-' + id, name: id } },
        })),
      },
    ],
  })
  return client
}
it.each(['VENDOR_OUT_OF_STOCK', 'VENDOR_SELECTION_CHANGED'])(
  'selects a new vendor for the exact %s item',
  async (reasonCode) => {
    const client = orderWithItems()
    client.setQueryData(orderKeys.caseDetail(caseA.id), caseA)
    vi.mocked(apiClient.get).mockImplementation(async (url) => {
      if (url === '/api/mapping/vendor-products')
        return {
          data: {
            items: [{ id: 'new', name: 'T-shirt', vendor: { name: 'Printway' } }],
            pagination: { total: 1 },
          },
        }
      if (
        url === '/api/mapping/vendor-products/old-item-a/options' ||
        url === '/api/mapping/vendor-products/new/options'
      )
        return {
          data: {
            dimensions: { hasSize: false, hasColor: false },
            options: { sizes: [], colors: [] },
            candidates: url.includes('/new/') ? [{ id: 'new-variant' }] : [],
          },
        }
      return { data: { items: [] } }
    })
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: 'plan' } })
    show({ ...remap, reasonCode }, ['MAPPING:WRITE'], client)
    fireEvent.click(screen.getByText('Đổi vendor'))
    const product = await screen.findByRole('combobox', { name: i18n.t('orders.fields.product') })
    expect(screen.getByText('item-a · —')).toBeVisible()
    fireEvent.mouseDown(product)
    fireEvent.click(await screen.findByText('T-shirt · Printway'))
    expect(apiClient.post).not.toHaveBeenCalled()
    const apply = await screen.findByRole('button', { name: i18n.t('orders.actions.apply') })
    expect(screen.getByText(/EXTERNAL-1.*item-a.*sub-a/)).toBeVisible()
    expect(apply).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: /tự động gửi/ }))
    expect(apply).toBeEnabled()
    fireEvent.click(apply)
    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/mapping/order-items/item-a/select',
        { vendorProductId: 'new', vendorCostCenterId: 'new-variant' },
        expect.anything(),
      ),
    )
    await waitFor(() =>
      expect(client.getQueryState(orderKeys.caseDetail(caseA.id))?.isInvalidated).toBe(true),
    )
    expect(apiClient.post).toHaveBeenCalledTimes(1)
  },
)
it('rejects a vendor editor from a different shop', async () => {
  show(remap, ['MAPPING:WRITE'], orderWithItems('another-shop'))
  fireEvent.click(screen.getByText('Đổi vendor'))
  expect(await screen.findByText(i18n.t('orders.case.denied'))).toBeVisible()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(apiClient.post).not.toHaveBeenCalled()
})
it('requires mapping permission even when REMAP is allowed', () => {
  show(remap)
  expect(screen.queryByText('Đổi vendor')).toBeNull()
})
