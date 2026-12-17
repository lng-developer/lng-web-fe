import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { FulfillmentWorkbenchPage } from '@/features/portal/fulfillment/pages/FulfillmentWorkbenchPage'
import { orderKeys } from '@/features/portal/orders/api/orderKeys'
import { apiClient } from '@/shared/api'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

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
const confirmed = {
  ...shipment,
  ...label,
  status: 'SHIPPED',
  vendorShipDate: '2026-12-09',
  marketplaceConfirmationStatus: 'CONFIRMED',
}
function renderPage(items: unknown[], write = true, provider = 'MANUAL') {
  vi.mocked(apiClient.get).mockImplementation(async (url) =>
    url.endsWith('/options')
      ? { data: { services: { [method]: 'USPS' } } }
      : { data: { items, pagination: { total: items.length, page: 1, limit: 10 } } },
  )
  render(
    <MemoryRouter initialEntries={[`/portal/fulfillment?provider=${provider}&shopId=${shopId}`]}>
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
function iconButton(name: string) {
  return screen.findByLabelText(name, { selector: 'button' })
}
function button(name: string) {
  return screen.findByRole('button', { name })
}
describe('Manual tracking', () => {
  beforeEach(async () => {
    vi.resetAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
  })
  afterEach(cleanup)
  it('filters exact pasted IDs and exports pending API orders within the selected shop and vendor', async () => {
    const provider = 'LNG_GROUP'
    renderPage(
      [
        {
          ...order,
          shipments: [{ ...shipment, provider, vendorExternalOrderId: 'A1' }],
          submissions: [
            { ...submission, provider, manual: false, vendorId: 'lng', vendorName: 'LNG Group' },
          ],
        },
      ],
      true,
      provider,
    )
    fireEvent.click(await iconButton('Batch search'))
    const dialog = within(await screen.findByRole('dialog'))
    const input = dialog.getByRole('textbox')
    fireEvent.change(input, {
      target: { value: Array.from({ length: 1001 }, (_, i) => i).join('\n') },
    })
    expect(dialog.getByRole('button', { name: 'Apply' })).toBeDisabled()
    fireEvent.change(input, { target: { value: ' A1\nA2,A1\tA3; A2 ' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Apply' }))
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            batchSearch: { field: 'orderId', values: ['A1', 'A2', 'A3'] },
            provider,
            shopId,
            page: 1,
          }),
        }),
      ),
    )
    fireEvent.click(await iconButton('Export pending tracking'))
    const exportDialog = within(await screen.findByRole('dialog'))
    expect(exportDialog.getByRole('button', { name: 'Download CSV' })).toBeEnabled()
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/fulfillment/orders',
      expect.objectContaining({
        params: expect.objectContaining({
          batchSearch: { field: 'orderId', values: ['A1', 'A2', 'A3'] },
          provider,
          shopId,
          fresh: true,
        }),
      }),
    )
    fireEvent.click(exportDialog.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(await iconButton('Clear batch search'))
    await waitFor(() =>
      expect(vi.mocked(apiClient.get).mock.calls.at(-1)?.[1]?.params).not.toHaveProperty(
        'batchSearch',
      ),
    )
  }, 15000)

  it('defaults to all eligible vendors and lets operators select one for export', async () => {
    const api = {
      ...order,
      orderId: 'two',
      externalOrderId: 'A2',
      shipments: [{ ...shipment, id: 'api', provider: 'LNG_GROUP', vendorExternalOrderId: 'A2' }],
      submissions: [
        {
          ...submission,
          provider: 'LNG_GROUP',
          manual: false,
          vendorName: 'LNG Group',
          vendorId: 'lng',
        },
      ],
    }
    renderPage([order, api], true, '')
    fireEvent.click(await iconButton('Export pending tracking'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByText('All vendors · 2 rows')).toBeVisible()
    fireEvent.mouseDown(dialog.getByRole('combobox'))
    fireEvent.click(await screen.findByText('LNG Group · 1 row'))
    expect(await dialog.findByText('LNG Group · 1 row')).toBeVisible()
    expect(dialog.getByRole('button', { name: 'Download CSV' })).toBeEnabled()
  }, 15000)

  it('adds one provisional tracking number to selected pending LNG Group items only', async () => {
    const provider = 'LNG_GROUP'
    const items = [1, 2, 3]
    renderPage(
      [
        {
          ...order,
          itemCount: items.length,
          submissions: items.map((n) => ({
            ...submission,
            id: 'sub-' + n,
            manual: false,
            provider,
            vendorName: 'LNG Group',
            sku: 'TEE-' + n,
            vendorExternalOrderId: 'LNG-1',
          })),
          shipments: items.map((n) => ({
            ...shipment,
            id: 'ship-' + n,
            vendorSubmissionId: 'sub-' + n,
            provider,
            orderItemId: 'item-' + n,
            vendorExternalOrderId: 'A1',
            trackingNumber: null,
          })),
        },
      ],
      true,
      provider,
    )
    fireEvent.click(await iconButton('Add tracking'))
    expect(screen.getByLabelText(/Recheck tracking/)).toBeEnabled()
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getAllByRole('checkbox')).toHaveLength(3)
    expect(dialog.getAllByText('LNG Group · A1')).toHaveLength(3)
    expect(dialog.queryByText(/TEE-|item-|LNG-1/)).not.toBeInTheDocument()
    const firstItem = dialog.getByRole('checkbox', { name: /TEE-1/ })
    fireEvent.focus(firstItem)
    expect(await screen.findByRole('tooltip', { name: /TEE-1/ })).toHaveTextContent('TEE-1')
    fireEvent.blur(firstItem)
    expect(dialog.getByLabelText('Tracking number')).toBeDisabled()
    fireEvent.click(firstItem)
    fireEvent.click(dialog.getByRole('checkbox', { name: /TEE-3/ }))
    expect(dialog.getByText(/different number from the vendor/i)).toBeVisible()
    fireEvent.change(dialog.getByLabelText('Tracking number'), {
      target: { value: label.trackingNumber },
    })
    fireEvent.mouseDown(dialog.getByLabelText('Shipping method'))
    fireEvent.click(
      await screen.findByText(method, { selector: '.ant-select-item-option-content' }),
    )
    fireEvent.click(dialog.getByRole('button', { name: 'Save label' }))
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(2))
    for (const n of [1, 3]) {
      expect(apiClient.patch).toHaveBeenCalledWith(
        '/api/shipments/ship-' + n + '/manual-tracking',
        {
          ...label,
          expectedUpdatedAt: shipment.updatedAt,
        },
      )
    }
  }, 15000)

  it('does not offer initial tracking for locked, superseded or vendor-tracked API shipments', async () => {
    const provider = 'LNG_GROUP'
    const blocked = [
      { marketplaceConfirmationStatus: 'SUBMITTED' },
      { marketplaceConfirmationStatus: 'CONFIRMED' },
      { isCurrent: false },
      { trackingNumber: 'VENDOR-TRACKING' },
      { updatedAt: undefined },
      { status: 'SHIPPED' },
    ]
    renderPage(
      [
        {
          ...order,
          submissions: [{ ...submission, manual: false, provider, vendorExternalOrderId: 'LNG-1' }],
          shipments: blocked.map((change, i) => ({
            ...shipment,
            id: 'ship-' + i,
            provider,
            vendorExternalOrderId: 'A1',
            ...change,
          })),
        },
      ],
      true,
      provider,
    )
    expect(await screen.findByText('VENDOR-TRACKING')).toBeVisible()
    expect(screen.queryByLabelText(/Add tracking|Edit tracking|Confirm shipped/)).toBeNull()
  }, 15000)

  it('supports early API labels until the vendor replies and locks in-flight uploads', async () => {
    const api = { ...shipment, ...label, provider: 'PRINTWAY', awaitingVendorTracking: true }
    const show = (changes = {}) =>
      renderPage(
        [
          {
            ...order,
            shipments: [{ ...api, ...changes }],
            submissions: [{ ...submission, manual: false, provider: api.provider }],
          },
        ],
        true,
        api.provider,
      )
    show()
    expect(await screen.findByText('Awaiting vendor tracking')).toBeVisible()
    expect(await iconButton('Edit tracking')).toBeEnabled()
    expect(await iconButton('Confirm shipped')).toBeEnabled()
    expect(await iconButton('Import tracking')).toBeEnabled()
    expect(screen.getByLabelText(/Recheck tracking/)).toBeEnabled()
    cleanup()
    queryClient.clear()
    show({ status: 'SHIPPED', marketplaceConfirmationStatus: 'CONFIRMED' })
    expect(await iconButton('Update tracking')).toBeEnabled()
    expect(screen.getByLabelText(/Recheck tracking/)).toBeEnabled()
    cleanup()
    queryClient.clear()
    show({ status: 'SHIPPED', marketplaceConfirmationStatus: 'SUBMITTED' })
    expect(await screen.findByText('Awaiting vendor tracking')).toBeVisible()
    expect(screen.queryByLabelText(/Edit tracking|Update tracking|Recheck tracking/)).toBeNull()
    cleanup()
    queryClient.clear()
    show({ status: 'SHIPPED', awaitingVendorTracking: false, trackingChanged: true })
    expect(await screen.findByText('Tracking changed')).toBeVisible()
    expect(screen.queryByLabelText(/Edit tracking|Update tracking/)).toBeNull()
    expect(screen.queryByText('Awaiting vendor tracking')).toBeNull()
  }, 20000)

  it('keeps toolbar and shipment actions named when only their icons are visible', async () => {
    renderPage([{ ...order, shipments: [{ ...shipment, ...label }] }])
    for (const name of [
      'Edit tracking',
      'Confirm shipped',
      'Import tracking',
      'Export pending tracking',
      'Auto tracking',
      'More actions',
    ]) {
      const action = await iconButton(name)
      expect(action).toHaveTextContent(/^$/)
      expect(action.querySelector('svg')).toBeInTheDocument()
    }
  }, 15000)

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
    fireEvent.click(await iconButton('Mark submitted'))
    fireEvent.click(await screen.findByRole('checkbox', { name: /TEE$/ }))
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
    fireEvent.click(await iconButton('Add tracking'))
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
    fireEvent.click(await iconButton('Confirm shipped'))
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
          {
            issue: null,
            candidates: [
              {
                ...shipment,
                ...submission,
                id: 'ship',
                vendorExternalOrderId: 'PO-06',
                provider: 'PRINTWAY',
              },
            ],
          },
          { issue: 'ALREADY_TRACKED', candidates: [{ ...shipment, ...submission, sku: 'MUG' }] },
        ],
      },
    })
    fireEvent.click(await iconButton('Import tracking'))
    const text =
      'A1\t\tUSPS\tUSPS Ground Advantage\t0012345678901234567890\t2026-12-09\nA2\t\tUSPS\tUSPS Ground Advantage\tABC12345678\t'
    fireEvent.change(await screen.findByLabelText('Paste tracking rows'), {
      target: { value: text },
    })
    fireEvent.click(await button('Preview'))
    expect(await screen.findByText('Already tracked')).toBeVisible()
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('TEE')).toBeVisible()
    expect(dialog.getByText('MUG')).toBeVisible()
    expect(dialog.getByText('Printer · PO-06')).toBeVisible()
    expect(dialog.getByText('Awaiting vendor tracking')).toBeVisible()
    expect(dialog.getByText(/different number from the vendor/i)).toBeVisible()
    expect(dialog.queryByText(/i1/)).not.toBeInTheDocument()
    expect(dialog.queryByText(new RegExp(shopId))).not.toBeInTheDocument()
    expect(dialog.queryByLabelText('Vendor order ID 1')).not.toBeInTheDocument()
    fireEvent.click(dialog.getByRole('checkbox', { name: 'Vendor order ID' }))
    expect(dialog.getByLabelText('Vendor order ID 1')).toBeVisible()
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
    fireEvent.click(await iconButton('Import tracking'))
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
    fireEvent.change(screen.getByLabelText('Ship date (Pacific time) 1'), {
      target: { value: '15/12/2026' },
    })
    fireEvent.click(await button('Preview'))
    fireEvent.click(await button('Apply 1 valid row'))
    expect(apiClient.post).toHaveBeenLastCalledWith('/api/shipments/manual-tracking/preview', {
      shopId,
      rows: [
        expect.objectContaining({
          shipmentId: 'ship-2',
          trackingNumber: '9400123456789012345678',
          shipDate: '2026-12-15',
        }),
      ],
    })
    expect(await screen.findByText('Stale shipment')).toBeVisible()
    expect(screen.getByText('0 saved · 1 failed')).toBeVisible()
    expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship-2/manual-tracking', {
      ...label,
      trackingNumber: '9400123456789012345678',
      shipDate: '2026-12-15',
      expectedUpdatedAt: shipment.updatedAt,
    })
  }, 20000)

  it('keeps existing tracking unchanged until replacement is explicitly confirmed', async () => {
    renderPage([{ ...order, shipments: [{ ...shipment, ...label }] }])
    fireEvent.click(await iconButton('Edit tracking'))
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

  it('requires a different tracking number, date, reason and consent to reopen a confirmed shipment', async () => {
    queryClient.setQueryData(['tracking-orders', shopId], [])
    renderPage([{ ...order, shipments: [{ ...confirmed, trackingNumber: 'US123456789US' }] }])
    fireEvent.click(await iconButton('Update tracking'))
    expect(screen.queryByLabelText('Edit tracking')).not.toBeInTheDocument()
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText(/Current tracking number/)).toHaveTextContent('US123456789US')
    expect(dialog.queryByText(/i1/)).not.toBeInTheDocument()
    expect(await dialog.findByText('Carrier · USPS')).toBeVisible()
    expect(dialog.getByText(method)).toBeVisible()
    const tracking = dialog.getByLabelText('New tracking number')
    const reason = dialog.getByLabelText('Reason for change')
    const date = dialog.getByLabelText('Ship date (Pacific time)')
    const consent = dialog.getByRole('checkbox', { name: /Pending.*resubmit.*Tracking Center/ })
    const save = dialog.getByRole('button', { name: 'Update tracking' })
    expect(tracking).toHaveValue('')
    expect(date).toHaveValue('2026-12-09')
    fireEvent.change(tracking, { target: { value: ' us123456789us ' } })
    fireEvent.change(reason, { target: { value: ' Vendor relabeled ' } })
    fireEvent.click(consent)
    expect(save).toBeDisabled()
    fireEvent.change(tracking, { target: { value: ' 9400123456789012345678 ' } })
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.change(reason, { target: { value: '  ' } })
    expect(save).toBeDisabled()
    fireEvent.change(reason, { target: { value: ' Vendor relabeled ' } })
    fireEvent.change(date, { target: { value: '' } })
    expect(save).toBeDisabled()
    fireEvent.change(date, { target: { value: '2026-12-10' } })
    fireEvent.click(consent)
    expect(save).toBeDisabled()
    fireEvent.click(consent)
    fireEvent.click(save)
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/ship/manual-tracking', {
        ...label,
        trackingNumber: '9400123456789012345678',
        expectedUpdatedAt: shipment.updatedAt,
        shipDate: '2026-12-10',
        note: 'Vendor relabeled',
        replace: true,
        reopenConfirmed: true,
      }),
    )
    expect(queryClient.getQueryState(['tracking-orders', shopId])?.isInvalidated).toBe(true)
    expect(apiClient.post).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.getByText(/back in Pending in Tracking Center/)).toBeVisible(),
    )
  }, 15000)

  it('updates only one confirmed item and clears the draft when switching items', async () => {
    const other = { ...confirmed, id: 'ship-2', orderItemId: 'i2' }
    const timelines = [
      orderKeys.timeline(order.orderId),
      orderKeys.timeline(order.orderId, 'i1'),
      orderKeys.timeline(order.orderId, 'i2'),
    ]
    for (const queryKey of timelines) {
      await queryClient.prefetchQuery({
        queryKey,
        queryFn: vi.fn().mockResolvedValueOnce('original').mockResolvedValue('refreshed'),
      })
    }
    renderPage([{ ...order, itemCount: 2, shipments: [confirmed, other] }])
    fireEvent.click(await iconButton('Update tracking'))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getAllByText('Printer · A1')).toHaveLength(2)
    expect(dialog.queryByText(/0012345678901234567890|TEE|#i[12]/)).not.toBeInTheDocument()
    fireEvent.click(dialog.getByRole('radio', { name: /i1/ }))
    const tracking = dialog.getByLabelText('New tracking number')
    const reason = dialog.getByLabelText('Reason for change')
    const consent = dialog.getByRole('checkbox')
    fireEvent.change(tracking, { target: { value: '9400123456789012345678' } })
    fireEvent.change(reason, { target: { value: 'Vendor relabeled' } })
    fireEvent.click(consent)
    fireEvent.click(dialog.getByRole('radio', { name: /i2/ }))
    expect(tracking).toHaveValue('')
    expect(reason).toHaveValue('')
    expect(consent).not.toBeChecked()
    fireEvent.change(tracking, { target: { value: '9400123456789012345679' } })
    fireEvent.change(reason, { target: { value: 'Vendor corrected' } })
    fireEvent.click(consent)
    fireEvent.click(dialog.getByRole('button', { name: 'Update tracking' }))
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1))
    expect(apiClient.patch).toHaveBeenCalledWith(
      '/api/shipments/ship-2/manual-tracking',
      expect.objectContaining({ reopenConfirmed: true, trackingNumber: '9400123456789012345679' }),
    )
    await waitFor(() =>
      expect(timelines.map((key) => queryClient.getQueryData(key))).toEqual([
        'refreshed',
        'original',
        'refreshed',
      ]),
    )
  }, 15000)

  it('shows a manual vendor code when no external vendor ID is available and omits the shipped column', async () => {
    renderPage([
      {
        ...order,
        submissions: [{ ...submission, vendorOrderCode: 'PRINT-09' }],
        lastShippedAt: '2026-12-09T00:00:00.000Z',
        shipments: [{ ...shipment, ...label, status: 'SHIPPED', vendorShipDate: '2026-12-09' }],
      },
    ])
    expect(await screen.findByRole('button', { name: 'PRINT-09' })).toBeVisible()
    expect(screen.queryByRole('columnheader', { name: /Shipped/ })).not.toBeInTheDocument()
  }, 15000)

  it('hides writes for read-only operators and locked marketplace shipments', async () => {
    renderPage([
      {
        ...order,
        shipments: [{ ...confirmed, marketplaceConfirmationStatus: 'SUBMITTED' }],
      },
    ])
    expect(await screen.findByText(label.trackingNumber)).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: /Add tracking|Edit tracking|Update tracking|Confirm shipped/,
      }),
    ).not.toBeInTheDocument()
    cleanup()
    renderPage([{ ...order, shipments: [confirmed, { ...shipment, id: 'pending' }] }], false)
    expect(await screen.findByText('A1')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: /Add tracking|Import tracking|Update tracking/ }),
    ).not.toBeInTheDocument()
  }, 15000)
})
