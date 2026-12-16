import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { FulfillmentWorkbenchPage } from '@/features/portal/fulfillment/pages/FulfillmentWorkbenchPage'
import { apiClient } from '@/shared/api'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { useReportTimeZone } from '@/shared/theme/useReportTimeZone'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => undefined,
}))
vi.mock('@/shared/api', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const shopId = '507f1f77bcf86cd799439011'
const submission = {
  id: 'sub',
  manual: true,
  provider: 'MANUAL',
  status: 'SUBMITTED',
  vendorName: 'Printer',
  vendorId: 'printer',
  sku: 'TEE',
  orderItemId: 'i1',
}
const shipment = {
  id: 'ship',
  vendorSubmissionId: 'sub',
  shopId,
  orderItemId: 'i1',
  provider: 'MANUAL',
  status: 'TRACKING_PENDING',
  updatedAt: '2026-12-10T09:01:00Z',
  marketplaceConfirmationStatus: 'PENDING',
}
const order = {
  orderId: 'one',
  externalOrderId: 'A1',
  shopId,
  itemCount: 1,
  shipments: [shipment],
  submissions: [submission],
}
const method = 'USPS Ground Advantage'
const label = {
  carrier: 'USPS',
  vendorShipMethod: method,
  trackingNumber: '0012345678901234567890',
}
function renderPage(items: unknown[], write = true) {
  vi.mocked(apiClient.get).mockImplementation(async (url) =>
    url.endsWith('/options')
      ? { data: { services: { [method]: 'USPS' } } }
      : { data: { items, pagination: { total: items.length, page: 1, limit: 10 } } },
  )
  render(
    <MemoryRouter initialEntries={['/portal/fulfillment?provider=MANUAL&shopId=' + shopId]}>
      <AppProviders>
        <FulfillmentWorkbenchPage
          account={{
            account: { id: 'operator', email: 'operator@lng.co', mustChangePassword: false },
            permissions: [
              'VENDOR_SUBMISSIONS:READ',
              'SHIPMENTS:READ',
              ...(write ? ['VENDOR_SUBMISSIONS:WRITE', 'SHIPMENTS:WRITE'] : []),
            ],
            roles: [],
            scopes: [],
            profileSetupRequired: false,
          }}
        />
      </AppProviders>
    </MemoryRouter>,
  )
}
async function button(name: string) {
  return (await screen.findByText(name, { exact: true })).closest('button')!
}
describe('Manual tracking', () => {
  beforeEach(async () => {
    vi.resetAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
  })
  afterEach(cleanup)
  it('records an external handoff only for explicitly selected READY items of one vendor', async () => {
    const ready = { ...submission, status: 'READY', provider: null }
    renderPage([
      {
        ...order,
        shipments: [],
        itemCount: 3,
        submissions: [
          ready,
          { ...ready, id: 's2', sku: 'TEE2', orderItemId: 'i2' },
          { ...ready, id: 's3', sku: 'MUG', vendorId: 'other', orderItemId: 'i3' },
        ],
      },
    ])
    fireEvent.click(await button('Mark submitted'))
    fireEvent.click(await screen.findByRole('checkbox', { name: /TEE .*i1/ }))
    expect(screen.getByRole('checkbox', { name: /MUG/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: /TEE2/ }))
    fireEvent.change(screen.getByLabelText('Vendor order ID'), { target: { value: 'REF-1' } })
    expect(apiClient.post).not.toHaveBeenCalled()
    fireEvent.click(await button('Record handoff'))
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(2))
    for (const id of ['sub', 's2'])
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/vendor-submissions/' + id + '/mark-submitted',
        { manual: true, vendorExternalOrderId: 'REF-1' },
      )
  }, 15000)

  it('saves a pending label with the exact string and timestamp, without triggering recheck or dispatch', async () => {
    renderPage([order])
    fireEvent.click(await button('Add tracking'))
    expect(screen.queryByRole('button', { name: /Recheck/ })).not.toBeInTheDocument()
    fireEvent.change(within(await screen.findByRole('dialog')).getByLabelText('Tracking number'), {
      target: { value: label.trackingNumber },
    })
    fireEvent.mouseDown(screen.getByLabelText('Shipping method'))
    fireEvent.click(
      await screen.findByText(method, { selector: '.ant-select-item-option-content' }),
    )
    fireEvent.click(await button('Save label'))
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship/manual-tracking', {
        ...label,
        expectedUpdatedAt: shipment.updatedAt,
      }),
    )
  }, 15000)

  it('requires confirmation and a Pacific ship date to dispatch an existing label', async () => {
    renderPage([{ ...order, shipments: [{ ...shipment, ...label }] }])
    expect(await screen.findByText('Label only')).toBeVisible()
    fireEvent.click(await button('Confirm shipped'))
    const dialog = within(await screen.findByRole('dialog'))
    const save = dialog.getByRole('button', { name: 'Confirm shipped' })
    expect(save).toBeDisabled()
    fireEvent.change(dialog.getByLabelText('Ship date (Pacific time)'), {
      target: { value: '2026-12-09' },
    })
    fireEvent.click(save)
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship/manual-tracking', {
        ...label,
        expectedUpdatedAt: shipment.updatedAt,
        replace: true,
        shipDate: '2026-12-09',
      }),
    )
  }, 15000)

  it('previews before writing and sends only the unique valid row with its guarded revision', async () => {
    renderPage([order])
    vi.mocked(apiClient.post).mockResolvedValue({
      data: {
        items: [
          { issue: null, candidates: [{ ...shipment, ...submission, id: 'ship' }] },
          { issue: 'ALREADY_TRACKED', candidates: [] },
        ],
      },
    })
    fireEvent.click(await button('Import tracking'))
    const text =
      'A1\t\tUSPS\tUSPS Ground Advantage\t0012345678901234567890\t2026-12-09\nA2\t\tUSPS\tUSPS Ground Advantage\tABC12345678\t'
    fireEvent.change(await screen.findByLabelText('Paste tracking rows'), {
      target: { value: text },
    })
    fireEvent.click(await button('Preview'))
    expect(await screen.findByText('Already tracked')).toBeVisible()
    expect(apiClient.post).toHaveBeenCalledWith('/api/shipments/manual-tracking/preview', {
      shopId,
      rows: expect.any(Array),
    })
    expect(apiClient.patch).not.toHaveBeenCalled()
    fireEvent.click(await button('Apply 1 valid row'))
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship/manual-tracking', {
        ...label,
        expectedUpdatedAt: shipment.updatedAt,
        shipDate: '2026-12-09',
      }),
    )
    expect(apiClient.patch).toHaveBeenCalledTimes(1)
  }, 15000)

  it('requires a fresh preview after choosing an ambiguous item and reports a stale write', async () => {
    renderPage([order])
    const second = {
      ...shipment,
      sku: 'MUG',
      orderItemId: 'i2',
      id: 'ship-2',
      vendorName: 'Printer',
    }
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({
        data: { items: [{ issue: 'AMBIGUOUS', candidates: [shipment, second] }] },
      })
      .mockResolvedValueOnce({ data: { items: [{ issue: null, candidates: [second] }] } })
    vi.mocked(apiClient.patch).mockRejectedValue(new Error('Stale shipment'))
    fireEvent.click(await button('Import tracking'))
    fireEvent.change(await screen.findByLabelText('Paste tracking rows'), {
      target: { value: 'A1,,USPS,USPS Ground Advantage,0012345678901234567890,' },
    })
    fireEvent.click(await button('Preview'))
    fireEvent.mouseDown(await screen.findByLabelText('Select an item 1'))
    fireEvent.click(
      await screen.findByText(/Printer .*MUG .*i2/, {
        selector: '.ant-select-item-option-content',
      }),
    )
    expect(screen.queryByText('Apply 1 valid row')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tracking number 1'), {
      target: { value: '9400123456789012345678' },
    })
    fireEvent.click(await button('Preview'))
    fireEvent.click(await button('Apply 1 valid row'))
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/shipments/manual-tracking/preview', {
      shopId,
      rows: [
        expect.objectContaining({ shipmentId: 'ship-2', trackingNumber: '9400123456789012345678' }),
      ],
    })
    expect(await screen.findByText('Stale shipment')).toBeVisible()
    expect(screen.getByText('0 saved · 1 failed')).toBeVisible()
    expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship-2/manual-tracking', {
      ...label,
      trackingNumber: '9400123456789012345678',
      expectedUpdatedAt: shipment.updatedAt,
    })
  }, 20000)

  it('keeps existing tracking unchanged until replacement is explicitly confirmed', async () => {
    renderPage([{ ...order, shipments: [{ ...shipment, ...label }] }])
    fireEvent.click(await button('Edit tracking'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByLabelText('Tracking number'), {
      target: { value: '9400123456789012345678' },
    })
    const save = dialog.getByRole('button', { name: 'Save label' })
    expect(save).toBeDisabled()
    fireEvent.click(dialog.getByRole('checkbox'))
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship/manual-tracking', {
        ...label,
        trackingNumber: '9400123456789012345678',
        expectedUpdatedAt: shipment.updatedAt,
        replace: true,
      }),
    )
  }, 15000)

  it('keeps the Pacific calendar day in the latest shipment column', async () => {
    const previous = useReportTimeZone.getState().timeZone
    useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' })
    try {
      renderPage([
        {
          ...order,
          lastShippedAt: '2026-12-09T00:00:00.000Z',
          shipments: [{ ...shipment, ...label, status: 'SHIPPED', vendorShipDate: '2026-12-09' }],
        },
      ])
      expect(await screen.findByText('Dec 9, 2026')).toBeVisible()
    } finally {
      cleanup()
      useReportTimeZone.setState({ timeZone: previous })
    }
  }, 15000)

  it('hides writes for read-only operators and locked marketplace shipments', async () => {
    renderPage([
      {
        ...order,
        shipments: [{ ...shipment, ...label, marketplaceConfirmationStatus: 'SUBMITTED' }],
      },
    ])
    expect(await screen.findByText(label.trackingNumber)).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Add tracking|Edit tracking|Confirm shipped/ }),
    ).not.toBeInTheDocument()
    cleanup()
    renderPage([order], false)
    expect(await screen.findByText('A1')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Add tracking|Import tracking/ }),
    ).not.toBeInTheDocument()
  }, 15000)
})
