import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  type Shipment,
  getShipment,
  getTrackingSyncConfig,
  listShipments,
  summarizeShipments,
  listWebhookLogs,
  recheckSubmittedShipments,
  updateShipmentStatus,
} from '@/features/portal/shipments/api/shipmentApi'
import { ShipmentWorkbenchPage } from '@/features/portal/shipments/pages/ShipmentWorkbenchPage'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => undefined,
}))

vi.mock('@/features/portal/shipments/api/shipmentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/shipments/api/shipmentApi')>()),
  listShipments: vi.fn(),
  getShipment: vi.fn(),
  summarizeShipments: vi.fn(),
  listWebhookLogs: vi.fn(),
  recheckSubmittedShipments: vi.fn(),
  getTrackingSyncConfig: vi.fn(),
  updateShipmentStatus: vi.fn(),
}))

vi.mock('@/features/portal/shops/api/shopApi', () => ({
  listShops: vi
    .fn()
    .mockResolvedValue({ items: [], pagination: { total: 0, page: 1, limit: 100 } }),
}))

const account: CurrentAccount = {
  account: {
    id: 'shipment-reader',
    email: 'shipment@lng.co',
    mustChangePassword: false,
  },
  roles: [],
  permissions: ['SHIPMENTS:READ'],
  scopes: [],
  profileSetupRequired: false,
}

function renderPage(url = '/portal/shipments', currentAccount = account) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AppProviders>
        <ShipmentWorkbenchPage account={currentAccount} />
      </AppProviders>
    </MemoryRouter>,
  )
}

describe('ShipmentWorkbenchPage', () => {
  it('read-only shipment viewers see tracking without fetching shared webhook logs', async () => {
    vi.mocked(getShipment).mockResolvedValue({
      id: 'shipment-own',
      orderId: 'order-own',
      orderItemId: 'item-own',
      vendorSubmissionId: 'submission-own',
      shopId: 'shop-own',
      status: 'SHIPPED',
      provider: 'MERCHIZE',
      externalOrderId: 'order-own',
      vendorExternalOrderId: null,
      carrier: 'USPS',
      trackingNumber: 'TRACK-OWN',
      trackingUrl: null,
      shippedAt: null,
      vendorShipDate: '2026-12-02T09:27:54.102Z',
      deliveredAt: null,
      note: null,
      createdAt: '',
      updatedAt: '',
    })
    renderPage('/portal/shipments?resourceId=shipment-own')
    expect(await screen.findByText('TRACK-OWN')).toBeVisible()
    expect(screen.getByText('Label creation date (vendor-reported)')).toBeVisible()
    expect(listWebhookLogs).not.toHaveBeenCalled()
    expect(screen.queryByText('Vendor webhook history')).not.toBeInTheDocument()
  })
  it('fetches a notification target outside the current page and handles denied access', async () => {
    vi.mocked(getShipment).mockRejectedValue(new Error('Forbidden'))
    renderPage('/portal/shipments?resourceId=shipment-outside-page')
    await waitFor(() => expect(getShipment).toHaveBeenCalledWith('shipment-outside-page'))
    expect(
      await screen.findByText('This record is unavailable or you no longer have access.'),
    ).toBeVisible()
  })
  afterEach(cleanup)
  afterEach(() => useAuthStore.getState().reset())

  it('avoids the optional shop lookup for a shipment-only account', async () => {
    const tracking = {
      ...account,
      actionRbac: true,
      permissions: ['SHIPMENTS:LIST', 'SHIPMENTS:READ'],
    }
    useAuthStore.setState({ account: { ...tracking.account, ...tracking } })
    renderPage('/portal/shipments', tracking)
    await waitFor(() => expect(listShipments).toHaveBeenCalled())
    expect(listShops).not.toHaveBeenCalled()
    expect(screen.queryByText('Export CSV')).not.toBeInTheDocument()
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
    vi.mocked(listShipments).mockImplementation(async (params) => ({
      items: [],
      pagination: { total: 120, page: params.page, limit: params.limit },
    }))
    vi.mocked(summarizeShipments).mockResolvedValue({
      total: 120,
      trackingPending: 0,
      shipped: 0,
      delivered: 0,
      exception: 0,
      cancelled: 0,
    })
  })

  it.each([1, 2])('reports %i failed tracking checks even on HTTP 200', async (failed) => {
    vi.mocked(recheckSubmittedShipments).mockResolvedValue({ checked: 2, failed })
    const tracking = {
      ...account,
      actionRbac: true,
      permissions: ['SHIPMENTS:LIST', 'SHIPMENTS:BULK_RECHECK', 'SHIPMENTS:RECHECK_VENDOR'],
    }
    useAuthStore.setState({ account: { ...tracking.account, ...tracking } })
    renderPage('/portal/shipments', tracking)
    fireEvent.click(await screen.findByText('Recheck submitted'))
    const message = await screen.findByText(`Tracking checks failed for ${failed} of 2 shipments.`)
    await waitFor(() => expect(message).toBeVisible())
    expect(screen.queryByText('Shipment recheck completed')).not.toBeInTheDocument()
  })

  const currentShipment: Shipment = {
    id: 'current',
    orderId: 'order-one',
    orderItemId: 'item-one',
    shopId: 'shop-one',
    vendorSubmissionId: 'submission-current',
    externalOrderId: '114-4533300-1174625',
    vendorExternalOrderId: 'vendor-current',
    provider: 'MANGOTEE',
    status: 'TRACKING_PENDING',
    trackingNumber: null,
    carrier: null,
    trackingUrl: null,
    shippedAt: null,
    deliveredAt: null,
    note: null,
    createdAt: '2026-11-27T06:32:00Z',
    updatedAt: '2026-11-27T06:32:00Z',
  }
  const cancelledShipment: Shipment = {
    ...currentShipment,
    id: 'cancelled',
    provider: 'LNG_GROUP',
    status: 'CANCELLED',
    vendorExternalOrderId: 'vendor-old',
    createdAt: '2026-11-27T02:48:00Z',
    updatedAt: '2026-11-27T07:00:00Z',
  }

  function loadRows(items: Shipment[]) {
    vi.mocked(listShipments).mockResolvedValue({
      items,
      pagination: { total: items.length, page: 1, limit: 50 },
    })
  }

  it.each([
    { provider: 'MANUAL' },
    {
      provider: 'PRINTWAY',
      awaitingVendorTracking: true,
      marketplaceConfirmationStatus: 'SUBMITTED' as const,
    },
  ])(
    'does not recheck or edit locked $provider shipments through the generic tracking form',
    async (fields) => {
      const locked = { ...currentShipment, ...fields }
      loadRows([locked])
      vi.mocked(getShipment).mockResolvedValue(locked)
      vi.mocked(listWebhookLogs).mockResolvedValue({
        items: [],
        pagination: { page: 1, total: 0, limit: 50 },
      })
      vi.mocked(getTrackingSyncConfig).mockResolvedValue({
        enabled: false,
        intervalMinutes: 30,
        batchSize: 10,
        lastRunAt: null,
        lastRunFinishedAt: null,
        lastRunSummary: null,
        updatedAt: null,
      })
      renderPage('/portal/shipments?resourceId=current', {
        ...account,
        permissions: ['SHIPMENTS:READ', 'SHIPMENTS:WRITE'],
      })
      expect(await screen.findByRole('button', { name: 'Change status' })).toBeVisible()
      expect(screen.queryByText('Recheck')).not.toBeInTheDocument()
      expect(screen.queryByText('Edit tracking')).not.toBeInTheDocument()
    },
    15000,
  )

  it.each(['CANCELLED', 'EXCEPTION'] as const)(
    'locks tracking for %s even with write access',
    async (status) => {
      const locked = { ...cancelledShipment, status }
      loadRows([locked])
      vi.mocked(getShipment).mockResolvedValue(locked)
      renderPage('/portal/shipments?resourceId=cancelled', {
        ...account,
        permissions: ['SHIPMENTS:READ', 'SHIPMENTS:WRITE'],
      })
      expect(await screen.findByText('vendor-old')).toBeVisible()
      expect(screen.queryByText('Edit tracking')).not.toBeInTheDocument()
      expect(Boolean(screen.queryByText('Change status'))).toBe(status === 'EXCEPTION')
    },
  )

  it.each(['UPDATE_TRACKING', 'UPDATE_STATUS'])(
    'shows only the assigned shipment action for %s',
    async (permission) => {
      const tracking = {
        ...account,
        actionRbac: true,
        permissions: ['SHIPMENTS:LIST', 'SHIPMENTS:READ', 'SHIPMENTS:' + permission],
      }
      useAuthStore.setState({ account: { ...tracking.account, ...tracking } })
      vi.mocked(getShipment).mockResolvedValue(currentShipment)
      renderPage('/portal/shipments?resourceId=current', tracking)
      const expected = permission === 'UPDATE_TRACKING' ? 'Edit tracking' : 'Change status'
      expect(await screen.findByText(expected)).toBeInTheDocument()
      expect(
        screen.queryByText(permission === 'UPDATE_STATUS' ? 'Edit tracking' : 'Change status'),
      ).not.toBeInTheDocument()
    },
  )

  it('opens tracking sync settings from the table toolbar', async () => {
    vi.mocked(getTrackingSyncConfig).mockResolvedValue({
      enabled: true,
      intervalMinutes: 15,
      batchSize: 50,
      lastRunAt: null,
      lastRunFinishedAt: null,
      lastRunSummary: null,
      updatedAt: null,
    })
    renderPage('/portal/shipments', {
      ...account,
      permissions: ['SHIPMENTS:READ', 'SHIPMENTS:WRITE'],
    })

    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Tracking sync' }))
    const title = await screen.findByText('Tracking sync', { selector: '.ant-modal-title' })
    const dialog = title.closest<HTMLElement>('[role="dialog"]')!
    await waitFor(() => expect(within(dialog).getByRole('switch')).toBeChecked())
    expect(within(dialog).getByRole('button', { name: 'Run now' })).toBeEnabled()
  })

  it('requires explicit cancellation for pending tracking and offers no delivery transition', async () => {
    vi.mocked(getShipment).mockResolvedValue(currentShipment)
    renderPage('/portal/shipments?resourceId=current', {
      ...account,
      permissions: ['SHIPMENTS:READ', 'SHIPMENTS:WRITE'],
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Change status' }))
    const title = await screen.findByText('Change status', { selector: '.ant-modal-title' })
    const dialog = title.closest<HTMLElement>('[role="dialog"]')!
    expect(within(dialog).getByRole('button', { name: 'OK' })).toBeDisabled()
    fireEvent.mouseDown(within(dialog).getByRole('combobox'))
    await waitFor(() =>
      expect(document.querySelectorAll('.ant-select-item-option')).toHaveLength(1),
    )
    expect(document.querySelector('.ant-select-item-option')).toHaveTextContent('Cancelled')
  })

  it('discards a status draft when reopening the form after cancel', async () => {
    vi.mocked(getShipment).mockResolvedValue({ ...currentShipment, status: 'SHIPPED' })
    vi.mocked(listWebhookLogs).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 50 },
    })
    vi.mocked(getTrackingSyncConfig).mockResolvedValue({
      enabled: false,
      intervalMinutes: 30,
      batchSize: 25,
      lastRunAt: null,
      lastRunFinishedAt: null,
      lastRunSummary: null,
      updatedAt: null,
    })
    renderPage('/portal/shipments?resourceId=current', {
      ...account,
      permissions: ['SHIPMENTS:READ', 'SHIPMENTS:WRITE'],
    })

    const changeStatus = await screen.findByRole('button', { name: 'Change status' })
    fireEvent.click(changeStatus)
    const title = await screen.findByText('Change status', { selector: '.ant-modal-title' })
    const dialog = title.closest<HTMLElement>('[role="dialog"]')!
    fireEvent.mouseDown(within(dialog).getByRole('combobox'))
    const exception = (await screen.findAllByText('Exception', { exact: true })).find((element) =>
      element.closest('.ant-select-item-option'),
    )
    expect(exception).toBeDefined()
    fireEvent.click(exception!)
    expect(within(dialog).getByText('Exception')).toBeVisible()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(updateShipmentStatus).not.toHaveBeenCalled()

    fireEvent.click(changeStatus)
    expect(await within(dialog).findByText('Delivered')).toBeVisible()
  })

  it.each([
    ['RY-65286-27564', '114-4533300-1174625-R2', 'RY-65286-27564'],
    [null, '114-4533300-1174625-R2', '114-4533300-1174625-R2'],
    [null, null, 'Not available'],
  ])(
    'shows Merchize operational identity without leaking technical IDs into the vendor order column (%s)',
    async (vendorOrderCode, vendorOrderReference, expected) => {
      loadRows([
        {
          ...currentShipment,
          provider: 'MERCHIZE',
          vendorOrderCode,
          vendorOrderReference,
          vendorExternalOrderId: '692839abc123456789abcdef',
        },
      ])
      renderPage()
      const order = await screen.findByText(currentShipment.externalOrderId!)
      const row = within(order.closest('tr')!)
      expect(row.getByText(expected)).toBeVisible()
      expect(row.queryByText('692839abc123456789abcdef')).not.toBeInTheDocument()
      if (!vendorOrderCode && vendorOrderReference)
        expect(row.getByText(/Reference:/)).toBeVisible()
    },
  )

  it('separates Merchize code, submitted retry reference and technical ID in details', async () => {
    vi.mocked(getShipment).mockResolvedValue({
      ...currentShipment,
      provider: 'MERCHIZE',
      vendorOrderCode: 'RY-65286-27564',
      vendorOrderReference: '114-4533300-1174625-R2',
      vendorExternalOrderId: '692839abc123456789abcdef',
    })
    renderPage('/portal/shipments?resourceId=current')
    expect(await screen.findByText('RY-65286-27564')).toBeVisible()
    expect(screen.getByText('114-4533300-1174625-R2')).toBeVisible()
    expect(screen.getByText('Vendor technical ID')).toBeVisible()
    expect(screen.getByText('692839abc123456789abcdef')).toBeVisible()
  })

  it('keeps a replaced cancellation in history without inflating items or changing the current provider', async () => {
    loadRows([cancelledShipment, currentShipment])
    vi.mocked(getShipment).mockResolvedValue(cancelledShipment)
    renderPage()
    const order = await screen.findByText(currentShipment.externalOrderId!)
    const row = within(order.closest('tr')!)
    expect(row.getByText('MANGOTEE')).toBeVisible()
    expect(row.queryByText('LNG_GROUP')).not.toBeInTheDocument()
    expect(row.queryByText('Cancelled')).not.toBeInTheDocument()
    expect(row.queryByText('2 items')).not.toBeInTheDocument()
    fireEvent.click(row.getByRole('button', { name: 'History (1)' }))
    fireEvent.click(await screen.findByRole('button', { name: 'LNG_GROUP · Cancelled' }))
    await waitFor(() => expect(getShipment).toHaveBeenCalledWith('cancelled'))
  }, 30000)

  it('keeps cancelled-only items visible and counts distinct items', async () => {
    loadRows([currentShipment, { ...cancelledShipment, orderItemId: 'item-two' }])
    renderPage()
    const order = await screen.findByText(currentShipment.externalOrderId!)
    const row = within(order.closest('tr')!)
    expect(row.getByText('2 items')).toBeVisible()
    expect(row.getByText('Cancelled')).toBeVisible()
    expect(row.queryByRole('button', { name: /History/ })).not.toBeInTheDocument()
  })

  it('does not hide an order that has only cancelled shipments', async () => {
    loadRows([cancelledShipment])
    renderPage()
    const order = await screen.findByText(currentShipment.externalOrderId!)
    expect(within(order.closest('tr')!).getByText('Cancelled')).toBeVisible()
  })

  it('does not bundle different internal orders with the same external identifier', async () => {
    loadRows([
      currentShipment,
      { ...cancelledShipment, orderId: 'other-order', shopId: 'other-shop' },
    ])
    renderPage()
    expect(await screen.findAllByText(currentShipment.externalOrderId!)).toHaveLength(2)
  })

  it('keeps short shipment columns compact within a stable table width', async () => {
    renderPage()

    await waitFor(() => expect(listShipments).toHaveBeenCalled())

    const table = document.querySelector<HTMLTableElement>('.ant-table-container table')
    expect(table).toHaveStyle({ width: '1288px', tableLayout: 'fixed' })
    expect(table?.querySelector('.ant-table-selection-column')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Ship date' })).toBeInTheDocument()
  })

  it('reloads server data when the shared page-size control changes', async () => {
    renderPage()

    await waitFor(() =>
      expect(listShipments).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 10, page: 1 }),
        expect.any(AbortSignal),
      ),
    )

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Rows per page' }))
    fireEvent.click((await screen.findAllByText('100')).at(-1)!)

    await waitFor(() =>
      expect(listShipments).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 100, page: 1 }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('uses the server shipment total when an order search groups visible rows', async () => {
    vi.mocked(listShipments).mockImplementation(async (params) => ({
      items: params.search ? [currentShipment, cancelledShipment] : [],
      pagination: { total: 80, page: params.page, limit: params.limit },
    }))
    renderPage()
    fireEvent.change(screen.getByPlaceholderText(/Order ID, SKU/), { target: { value: '114' } })

    await waitFor(() =>
      expect(listShipments).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '114', page: 1 }),
        expect.any(AbortSignal),
      ),
    )
    expect(summarizeShipments).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: '114' }),
      expect.any(AbortSignal),
    )
    expect(await screen.findByText('Showing 1 to 10 of 80 shipments')).toBeVisible()
    fireEvent.click(within(await screen.findByTitle('2')).getByText('2'))
    await waitFor(() =>
      expect(listShipments).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: '114', page: 2 }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('loads the selected server page from the shared pagination', async () => {
    renderPage()

    fireEvent.click(within(await screen.findByTitle('2')).getByText('2'))

    await waitFor(() =>
      expect(listShipments).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 10, page: 2 }),
        expect.any(AbortSignal),
      ),
    )
  })
})
