import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { OrderWorkbenchItem } from '@/features/portal/orders/api/orderApi'
import { OrderItemConfirmationModal } from '@/features/portal/orders/components/OrderItemConfirmationModal'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/shared/ui', () => ({
  CopyableSku: () => null,
  PopupModal: ({
    children,
    onOk,
    okButtonProps,
  }: {
    children: React.ReactNode
    onOk: () => void
    okButtonProps: { disabled: boolean }
  }) => (
    <div>
      {children}
      <button disabled={okButtonProps.disabled} onClick={onOk}>
        Save
      </button>
    </div>
  ),
}))
vi.mock('@/features/portal/finance/api/financeApi', () => ({
  getOrderItemFinanceSnapshot: async () => ({
    actualVendorCost: { totalAmount: 770, currency: 'USD' },
  }),
}))
afterEach(cleanup)

it('prefills the inline quantity while keeping the original concurrency value', () => {
  const onConfirm = vi.fn()
  render(
    <OrderItemConfirmationModal
      confirmation={{
        kind: 'quantity',
        quantity: 2,
        item: { item: { id: 'item', quantity: 1 } } as OrderWorkbenchItem,
      }}
      pending={false}
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  )
  expect(screen.getByRole('spinbutton')).toHaveValue('2')
  fireEvent.change(screen.getByRole('textbox', { name: 'orders.fields.reason' }), {
    target: { value: 'Pack 2' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(onConfirm).toHaveBeenCalledWith(
    expect.objectContaining({ quantity: 2, expectedQuantity: 1 }),
  )
})

it('requires a changed quantity and reason, then submits the original quantity for concurrency protection', () => {
  const onConfirm = vi.fn()
  render(
    <OrderItemConfirmationModal
      confirmation={{
        kind: 'quantity',
        item: { item: { id: 'item', quantity: 1 } } as OrderWorkbenchItem,
      }}
      pending={false}
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  )
  const save = screen.getByRole('button', { name: 'Save' })
  expect(save).toBeDisabled()
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2' } })
  expect(save).toBeDisabled()
  fireEvent.change(screen.getByRole('textbox', { name: 'orders.fields.reason' }), {
    target: { value: ' Pack of two ' },
  })
  expect(save).toBeEnabled()
  fireEvent.click(save)
  expect(onConfirm).toHaveBeenCalledWith({
    kind: 'quantity',
    itemId: 'item',
    quantity: 2,
    expectedQuantity: 1,
    reason: 'Pack of two',
  })
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '' } })
  expect(save).toBeDisabled()
})

it('requires a reviewed refund and vendor confirmation for shipped rematches', async () => {
  const onConfirm = vi.fn()
  const item = {
    item: { id: 'item', status: 'SHIPPED' },
    tracking: { shipmentId: 'shipment', trackingNumber: 'TRACK', status: 'SHIPPED' },
  } as OrderWorkbenchItem
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrderItemConfirmationModal
        confirmation={{ kind: 'vendor-rematch-recovery', item }}
        pending={false}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />
    </QueryClientProvider>,
  )
  await screen.findByText('orders.vendorRematch.partial')
  fireEvent.change(screen.getByRole('textbox', { name: 'orders.fields.reason' }), {
    target: { value: 'Vendor cancelled' },
  })
  const save = screen.getByRole('button', { name: 'Save' })
  expect(save).toBeDisabled()
  fireEvent.click(screen.getByText('orders.vendorRematch.partial'))
  fireEvent.click(screen.getByText('orders.vendorRematch.confirm'))
  const amount = screen.getByRole('textbox', { name: 'orders.vendorRematch.refund' })
  fireEvent.change(amount, { target: { value: '7.71' } })
  expect(save).toBeDisabled()
  fireEvent.change(amount, { target: { value: '2,75' } })
  fireEvent.click(save)
  expect(onConfirm).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: 'vendor-rematch-recovery',
      itemId: 'item',
      shipped: {
        shipmentId: 'shipment',
        trackingNumber: 'TRACK',
        expectedAmount: 770,
        currency: 'USD',
        refundAmount: 275,
        notProducedConfirmed: true,
      },
    }),
  )
})
