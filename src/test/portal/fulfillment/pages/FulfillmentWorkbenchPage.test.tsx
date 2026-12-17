import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { FulfillmentBackLink } from '@/features/portal/fulfillment/components/FulfillmentBackLink'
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

const account: CurrentAccount = {
  account: { id: 'operator', email: 'operator@lng.co', mustChangePassword: false },
  permissions: ['VENDOR_SUBMISSIONS:READ', 'SHIPMENTS:READ'],
  roles: [],
  scopes: [],
  profileSetupRequired: false,
}

const shopId = '507f1f77bcf86cd799439011'
const order = {
  orderId: 'order-one',
  shopId,
  externalOrderId: '111-0000001-0000001',
  shopName: 'North Studio',
  itemCount: 3,
  lastSubmittedAt: '2026-12-03T12:00:00Z',
  lastShippedAt: '2026-12-04T12:00:00Z',
  lastTrackingCheckedAt: '2026-12-06T08:00:00Z',
  updatedAt: '2026-12-07T10:00:00Z',
  submissions: [
    {
      id: 'sub-one',
      status: 'SUBMITTED',
      provider: 'LNG_GROUP',
      vendorName: 'LNG Group',
      vendorExternalOrderId: 'VENDOR-ONE',
      submittedAt: '2026-12-05T09:00:00Z',
    },
    {
      id: 'sub-two',
      status: 'FAILED',
      provider: 'BURGERPRINTS',
      vendorName: 'BurgerPrints',
      failureReason: 'Front artwork is missing',
    },
    { id: 'sub-old', status: 'CANCELLED', provider: 'LNG_GROUP', vendorName: null },
  ],
  shipments: [
    {
      id: 'ship-one',
      vendorSubmissionId: 'sub-one',
      vendorExternalOrderId: 'VENDOR-ONE',
      shopId,
      provider: 'LNG_GROUP',
      status: 'SHIPPED',
      trackingNumber: 'TRACK-ONE',
      carrier: 'USPS',
      shippedAt: '2026-12-05T09:00:00Z',
    },
    {
      id: 'ship-one-sibling',
      vendorSubmissionId: 'sub-two',
      vendorExternalOrderId: 'VENDOR-TWO',
      shopId,
      provider: 'LNG_GROUP',
      status: 'SHIPPED',
      trackingNumber: 'TRACK-ONE',
      carrier: 'USPS',
    },
    { id: 'ship-two', provider: 'LNG_GROUP', status: 'TRACKING_PENDING' },
    {
      id: 'ship-old',
      provider: 'LNG_GROUP',
      status: 'CANCELLED',
      trackingNumber: 'TRACK-OLD',
    },
  ],
}

function renderPage(currentAccount = account, url = '/portal/fulfillment') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AppProviders>
        <FulfillmentWorkbenchPage account={currentAccount} />
      </AppProviders>
    </MemoryRouter>,
  )
}

describe('FulfillmentWorkbenchPage', () => {
  beforeEach(async () => {
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
    vi.resetAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
  })

  afterEach(() => {
    cleanup()
  })

  it('refetches the same calendar days from page one in Pacific time', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { items: [], pagination: { total: 30, page: 2, limit: 10 } },
    })
    renderPage(account, '/portal/fulfillment?page=2&dateFrom=2026-12-01&dateTo=2026-12-06')
    await waitFor(() => expect(apiClient.get).toHaveBeenCalled())
    act(() => useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' }))
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenLastCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            dateFrom: '2026-12-01',
            dateTo: '2026-12-06',
            timeZone: 'America/Los_Angeles',
            page: 1,
          }),
        }),
      ),
    )
    const start = screen.getByPlaceholderText('Start date')
    fireEvent.mouseDown(start)
    fireEvent.click(start)
    fireEvent.click(await screen.findByLabelText('04/12/2026'))
    fireEvent.click(screen.getByLabelText('08/12/2026'))
    fireEvent.click(screen.getByText('Apply'))
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenLastCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            dateFrom: '2026-12-04',
            dateTo: '2026-12-08',
            timeZone: 'America/Los_Angeles',
          }),
        }),
      ),
    )
  })

  it('confirms one Place for a TwinklPrint bundle, with the displayed amount and scoped access', async () => {
    const line = {
      id: 'sub-1',
      status: 'SUBMITTED',
      provider: 'TWINKLPRINT',
      vendorName: 'TwinklPrint',
      vendorExternalOrderId: 'TEST-1',
      awaitingPaymentAmount: 1100,
    }
    const waiting = {
      ...order,
      itemCount: 2,
      shipments: [],
      submissions: [line, { ...line, id: 'sub-2' }],
    }
    const other = {
      ...waiting,
      orderId: 'other',
      externalOrderId: 'other-order',
      shopId: 'other-shop',
    }
    const page = (items: unknown[]) => ({
      data: { items, pagination: { total: items.length, page: 1, limit: 20 } },
    })
    vi.mocked(apiClient.get).mockResolvedValue(page([waiting, other]))
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { ...line, awaitingPaymentAmount: undefined },
    })
    renderPage({
      ...account,
      scopes: [
        {
          assignmentId: 'writer',
          scopeType: 'shop',
          scopeId: shopId,
          resourceId: null,
          roles: [],
          permissions: ['VENDOR_SUBMISSIONS:WRITE'],
        },
      ],
    })
    expect(await screen.findAllByText('Awaiting Payment')).toHaveLength(2)
    const place = screen.getByRole('button', { name: 'Place' })
    fireEvent.click(place)
    expect(await screen.findByText(/11\.00.*TEST-1/)).toBeVisible()
    expect(apiClient.post).not.toHaveBeenCalled()
    vi.mocked(apiClient.get).mockResolvedValue(
      page([{ ...waiting, submissions: [{ ...line, awaitingPaymentAmount: undefined }] }]),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }))
    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith('/api/vendor-submissions/sub-1/place', {
        vendorExternalOrderId: 'TEST-1',
        expectedTotalAmount: 1100,
      }),
    )
    await waitFor(() => expect(screen.queryByText('Awaiting Payment')).not.toBeInTheDocument())
    expect(apiClient.post).toHaveBeenCalledTimes(1)
  }, 12000)

  it('returns from Shipment tools to the current Fulfillment filters', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        items: [order],
        pagination: { total: 1, page: 1, limit: 20 },
        access: { submissions: true, shipments: true },
      },
    })
    const search = '?externalOrderId=111-0000001-0000001&progress=TRACKING_PENDING'
    render(
      <MemoryRouter initialEntries={['/portal/fulfillment' + search]}>
        <AppProviders>
          <Routes>
            <Route
              path="/portal/fulfillment"
              element={<FulfillmentWorkbenchPage account={account} />}
            />
            <Route path="/portal/shipments" element={<FulfillmentBackLink />} />
          </Routes>
        </AppProviders>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Shipment tools' }))
    const backLink = screen.getByRole('link', { name: 'Back to Fulfillment' })
    expect(backLink).toHaveAttribute('href', '/portal/fulfillment' + search)
    fireEvent.click(backLink)
    expect(await screen.findByRole('textbox', { name: 'Search orders' })).toHaveValue(
      order.externalOrderId,
    )
  })

  it('shows unique active tracking codes and dates in one order row with viewport pagination', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        items: [
          {
            ...order,
            lastTrackingCheckedAt: new Date(Date.now() - 1297 * 60_000).toISOString(),
            shipments: order.shipments.map((shipment) =>
              shipment.trackingNumber === 'TRACK-ONE'
                ? {
                    ...shipment,
                    carrier: 'legacy service',
                    amazonPreview: {
                      trackingNumber: '9400111899223856922069',
                      carrierCode: 'USPS',
                      shipMethod: 'USPS Ground Advantage',
                      shipDate: '2026-12-05',
                    },
                  }
                : shipment,
            ),
          },
        ],
        pagination: { total: 1, page: 1, limit: 10 },
        access: { submissions: true, shipments: true },
      },
    })
    renderPage()

    expect(await screen.findByText(order.externalOrderId)).toBeVisible()
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/fulfillment/orders',
      expect.objectContaining({
        params: expect.objectContaining({
          page: 1,
          limit: 10,
          view: 'table',
          sort: '-lastTrackingCheckedAt',
        }),
      }),
    )
    expect(screen.getAllByRole('row')).toHaveLength(2)
    expect(screen.getByText('Showing 1–1 of 1 orders')).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Order' })).toBeVisible()
    const orderCell = screen.getByText(order.externalOrderId).closest('td')!
    expect(orderCell).toHaveTextContent('3 items')
    expect(orderCell).not.toHaveTextContent('LNG Group')
    expect(orderCell).not.toHaveTextContent(order.shopName)
    const vendorCell = orderCell.nextElementSibling as HTMLElement
    for (const [id, name] of [
      ['VENDOR-ONE', 'LNG Group'],
      ['VENDOR-TWO', 'BurgerPrints'],
    ]) {
      const vendorId = within(vendorCell).getByRole('button', { name: id })
      expect(vendorId.closest('li')).toHaveTextContent(name)
    }
    expect(screen.getByText('1 handoff issue')).toBeVisible()
    expect(screen.getByText('Front artwork is missing')).toBeVisible()
    expect(screen.getByText('1/2 submissions sent')).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Tracking' })).toBeVisible()
    expect(screen.queryByRole('columnheader', { name: 'Submitted' })).not.toBeInTheDocument()
    const tracking = screen.getByText('9400111899223856922069').closest('li')!
    expect(tracking).toHaveTextContent('USPS · USPS Ground Advantage')
    const shipDate = within(tracking).getByText('2026-12-05')
    expect(shipDate).toHaveAttribute('title', 'Ship date (PT)')
    expect(shipDate.parentElement).toHaveTextContent('9400111899223856922069')
    expect(shipDate.parentElement).not.toHaveTextContent('USPS')
    expect(tracking).not.toHaveTextContent('legacy service')
    expect(screen.queryByText('TRACK-ONE')).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /Shipped/ })).not.toBeInTheDocument()
    const lastCheck = screen.getByRole('columnheader', { name: /Last tracking check/ })
    expect(lastCheck).toHaveAttribute('aria-sort', 'descending')
    expect(screen.getByText(/21 hr\. ago/)).toBeVisible()
    expect(screen.queryByText(/\d{2}:\d{2}/)).not.toBeInTheDocument()
    expect(screen.queryByText('TRACK-OLD')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show details' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Recheck tracking/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry handoff' })).not.toBeInTheDocument()
    fireEvent.click(lastCheck)
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({ sort: 'lastTrackingCheckedAt' }),
        }),
      ),
    )
    expect(
      (await screen.findByText('9400111899223856922069')).closest('.ant-table-body'),
    ).not.toBeNull()
    expect(screen.getByRole('columnheader', { name: /Last tracking check/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    )
  })

  it('switches from minutes to hours at 60 minutes', async () => {
    const now = Date.now()
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        items: [
          {
            ...order,
            lastTrackingCheckedAt: new Date(now - 59 * 60_000).toISOString(),
          },
          {
            ...order,
            orderId: 'order-two',
            externalOrderId: '111-0000001-0000002',
            lastTrackingCheckedAt: new Date(now - 60 * 60_000).toISOString(),
          },
        ],
        pagination: { total: 2, page: 1, limit: 10 },
        access: { submissions: true, shipments: true },
      },
    })
    renderPage()
    expect(await screen.findByText(/59 min\. ago/)).toBeVisible()
    expect(screen.getByText(/1 hr\. ago/)).toBeVisible()
  })

  it(
    'lets an operator retry a failed BurgerPrints handoff and then send it from Fulfillment',
    { timeout: 12_000 },
    async () => {
      const failed = {
        ...order.submissions[1],
        failureDetails: [{ sku: 'USAEG18500-Black-L', message: 'Out of stock' }],
      }
      const ready = { ...failed, status: 'READY' }
      let status = 'FAILED'
      vi.mocked(apiClient.get).mockImplementation(async () => ({
        data: {
          items: [{ ...order, submissions: [status === 'FAILED' ? failed : ready], shipments: [] }],
          pagination: { total: 1, page: 1, limit: 20 },
          access: { submissions: true, shipments: false },
        },
      }))
      vi.mocked(apiClient.post).mockImplementation(async (url) => {
        if (url.endsWith('/retry')) {
          status = 'READY'
          return { data: ready }
        }
        return { data: { ...ready, status: 'SUBMITTED' } }
      })
      renderPage(
        { ...account, permissions: ['VENDOR_SUBMISSIONS:READ', 'VENDOR_SUBMISSIONS:WRITE'] },
        '/portal/fulfillment?progress=SUBMISSION_FAILED',
      )

      fireEvent.click(await screen.findByLabelText('Retry handoff', { selector: 'button' }))
      expect(await screen.findByText(/SKU is back in stock/)).toBeVisible()
      expect(apiClient.post).not.toHaveBeenCalled()
      fireEvent.click(screen.getByText('Return to ready', { exact: true }))
      await waitFor(() =>
        expect(apiClient.post).toHaveBeenCalledWith(
          '/api/vendor-submissions/sub-two/retry',
          expect.objectContaining({ reason: expect.any(String) }),
        ),
      )
      expect(apiClient.post).toHaveBeenCalledTimes(1)
      await waitFor(() =>
        expect(apiClient.get).toHaveBeenCalledWith(
          '/api/fulfillment/orders',
          expect.objectContaining({
            params: expect.objectContaining({
              progress: 'READY',
              externalOrderId: order.externalOrderId,
            }),
          }),
        ),
      )
      const sendButton = await screen.findByLabelText('Send to vendor', { selector: 'button' })
      await waitFor(() => expect(sendButton).not.toHaveClass('ant-btn-loading'))
      fireEvent.click(sendButton)
      fireEvent.click(await screen.findByText('Confirm send', { exact: true }))
      await waitFor(() =>
        expect(apiClient.post).toHaveBeenLastCalledWith(
          '/api/vendor-submissions/sub-two/submit-to-vendor',
          {
            dryRun: false,
          },
        ),
      )
    },
  )

  it('shows the vendor rejection and SKU, with other reasons available on demand', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        items: [
          {
            ...order,
            submissions: [
              {
                ...order.submissions[1],
                failureReason: 'BurgerPrints rejected order',
                failureDetails: [
                  { sku: 'USAEG18500-Black-L', message: 'Out of stock' },
                  { sku: null, message: 'Invalid shipping address' },
                ],
              },
            ],
          },
        ],
        pagination: { total: 1, page: 1, limit: 20 },
      },
    })
    renderPage()

    expect(await screen.findByText('Out of stock · USAEG18500-Black-L')).toBeVisible()
    expect(screen.queryByText('BurgerPrints rejected order')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View handoff errors' }))
    expect(await screen.findByText('Invalid shipping address')).toBeVisible()
  })

  it('shows the MangoTee field and lets the operator expand the full Printway rejection', async () => {
    const printwayError =
      'Sku or variant not found or not activated. Sku/Variant: PW-3DEHP-LARGE-PURPLE'
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        items: [
          {
            ...order,
            submissions: [
              {
                ...order.submissions[1],
                provider: 'MANGOTEE',
                failureReason: 'MangoTee rejected order',
                failureDetails: [
                  {
                    sku: null,
                    field: 'production_line_id',
                    message: 'Extra inputs are not permitted',
                  },
                ],
              },
            ],
          },
          {
            ...order,
            orderId: 'order-printway',
            externalOrderId: '113-0266812-4321835',
            submissions: [
              {
                ...order.submissions[1],
                id: 'sub-printway',
                provider: 'PRINTWAY',
                failureReason: 'Printway rejected order',
                failureDetails: [{ sku: null, message: printwayError }],
              },
            ],
          },
        ],
        pagination: { total: 2, page: 1, limit: 20 },
      },
    })
    renderPage()

    expect(
      await screen.findByText('production_line_id: Extra inputs are not permitted'),
    ).toBeVisible()
    expect(screen.queryByText('MangoTee rejected order')).not.toBeInTheDocument()
    expect(screen.queryByText('Printway rejected order')).not.toBeInTheDocument()
    const printwayRow = screen.getByText('113-0266812-4321835').closest('tr')!
    fireEvent.click(within(printwayRow).getByRole('button', { name: 'View handoff errors' }))
    expect(await screen.findByText('Vendor handoff errors')).toBeVisible()
    expect(screen.getAllByText(printwayError)).toHaveLength(2)
  })

  it(
    'resends only definite single-item failures in shops writable by the operator',
    { timeout: 12_000 },
    async () => {
      const failedOrder = (suffix: number, provider: string, status = 'FAILED') => ({
        ...order,
        orderId: `order-${suffix}`,
        externalOrderId: `113-0000000-000000${suffix}`,
        itemCount: 1,
        submissions: [
          {
            id: `sub-${suffix}`,
            provider,
            status,
            vendorExternalOrderId: null,
            vendorName: provider === 'MANGOTEE' ? 'MangoTee' : 'Printway',
            failureReason: 'Vendor rejected order',
          },
        ],
        shipments: [],
      })
      const mango = failedOrder(1, 'MANGOTEE')
      const printway = failedOrder(2, 'PRINTWAY')
      const unresolved = failedOrder(3, 'MANGOTEE', 'NEEDS_REVIEW')
      const bundle = { ...failedOrder(4, 'MANGOTEE'), itemCount: 2 }
      const otherShop = { ...failedOrder(5, 'PRINTWAY'), shopId: '507f1f77bcf86cd799439019' }
      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          items: [mango, printway, unresolved, bundle, otherShop],
          pagination: { total: 5, page: 1, limit: 20 },
        },
      })
      vi.mocked(apiClient.post).mockResolvedValue({
        data: { ...mango.submissions[0], status: 'SUBMITTED' },
      })
      renderPage({
        ...account,
        scopes: [
          {
            assignmentId: 'writer',
            scopeType: 'shop',
            scopeId: shopId,
            resourceId: null,
            roles: [],
            permissions: ['VENDOR_SUBMISSIONS:WRITE'],
          },
        ],
      })

      const actions = await screen.findAllByRole('button', { name: 'Resend to vendor' })
      expect(actions).toHaveLength(2)
      for (const blocked of [unresolved, bundle, otherShop]) {
        const row = screen.getByText(blocked.externalOrderId).closest('tr')!
        expect(
          within(row).queryByRole('button', { name: 'Resend to vendor' }),
        ).not.toBeInTheDocument()
      }
      fireEvent.click(actions[0])
      expect(apiClient.post).not.toHaveBeenCalled()
      await waitFor(() =>
        expect(screen.getByText('Resend this handoff to MangoTee?')).toBeVisible(),
      )
      fireEvent.click(screen.getByRole('button', { name: 'Confirm resend' }))
      await waitFor(() =>
        expect(apiClient.post).toHaveBeenCalledWith('/api/vendor-submissions/sub-1/retry', {
          reason: expect.any(String),
          resend: true,
        }),
      )
      await waitFor(() => expect(screen.getByText('Order sent to MangoTee')).toBeVisible())
      expect(apiClient.post).toHaveBeenCalledTimes(1)
    },
  )

  it(
    'shows the active vendor and keeps cancelled submissions in vendor history',
    { timeout: 12_000 },
    async () => {
      const rematchedOrder = {
        ...order,
        submissions: [
          { ...order.submissions[0], vendorExternalOrderId: 'VENDOR-ACTIVE' },
          {
            ...order.submissions[2],
            provider: 'MANGOTEE',
            vendorName: 'MangoTee',
            vendorExternalOrderId: 'MANGO-OLD',
          },
        ],
        shipments: [
          order.shipments[0],
          {
            ...order.shipments[3],
            shopId,
            vendorSubmissionId: 'sub-old',
            provider: 'MANGOTEE',
            status: 'TRACKING_PENDING',
          },
        ],
      }
      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          items: [rematchedOrder],
          pagination: { total: 1, page: 1, limit: 20 },
          access: { submissions: true, shipments: true },
        },
      })
      vi.mocked(apiClient.post).mockResolvedValue({
        data: { items: [{ shipmentId: 'ship-one', status: 'APPLIED' }] },
      })
      renderPage({ ...account, permissions: [...account.permissions, 'SHIPMENTS:WRITE'] })

      expect(await screen.findByRole('columnheader', { name: 'Vendor' })).toBeVisible()
      const row = (await screen.findByText(order.externalOrderId)).closest('tr')!
      expect(within(row).getByText('VENDOR-ACTIVE')).toBeVisible()
      expect(within(row).queryByText('VENDOR-ONE')).not.toBeInTheDocument()
      expect(within(row).queryByText('MANGO-OLD')).not.toBeInTheDocument()
      expect(within(row).getByText('LNG Group')).toBeVisible()
      expect(within(row).queryByText('MangoTee')).not.toBeInTheDocument()
      expect(within(row).queryByText('TRACK-OLD')).not.toBeInTheDocument()
      const vendorCell = within(row).getByText('VENDOR-ACTIVE').closest('td')!
      fireEvent.click(within(vendorCell).getByRole('button', { name: 'Cancelled vendor history' }))
      expect(await screen.findByText('MangoTee · MANGO-OLD')).toBeVisible()

      fireEvent.click(within(row).getByRole('button', { name: /Recheck tracking/ }))
      await waitFor(() =>
        expect(apiClient.post).toHaveBeenCalledWith(
          '/api/shipments/recheck-selected',
          { shipmentIds: ['ship-one'] },
          expect.objectContaining({ timeout: 120_000 }),
        ),
      )
    },
  )

  it('sends the progress and order ID to the server and resets the current page', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { items: [], pagination: { total: 75, page: 2, limit: 20 } },
    })
    renderPage(
      account,
      `/portal/fulfillment?page=2&limit=20&shopId=${shopId}&provider=LNG_GROUP&trackingNumber=TRACK&dateFrom=2026-12-01&dateTo=2026-12-06`,
    )
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            page: 2,
            limit: 20,
            shopId,
            provider: 'LNG_GROUP',
            trackingNumber: 'TRACK',
            timeZone: 'Asia/Ho_Chi_Minh',
          }),
        }),
      ),
    )

    const filters = vi
      .mocked(apiClient.get)
      .mock.calls.find(([url]) => url === '/api/fulfillment/orders')?.[1]?.params
    expect(filters).not.toHaveProperty('dateFrom')
    expect(filters).not.toHaveProperty('dateTo')
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Progress' }))
    fireEvent.click(await screen.findByText('Waiting for tracking', { exact: true }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Search orders' }), {
      target: { value: ` ${order.externalOrderId} ` },
    })

    await waitFor(() =>
      expect(apiClient.get).toHaveBeenLastCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            page: 1,
            limit: 20,
            progress: 'TRACKING_PENDING',
            search: order.externalOrderId,
            trackingNumber: 'TRACK',
          }),
        }),
      ),
    )

    fireEvent.click(screen.getByRole('columnheader', { name: /Last tracking check/ }))
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenLastCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({
            page: 1,
            sort: 'lastTrackingCheckedAt',
            progress: 'TRACKING_PENDING',
          }),
        }),
      ),
    )
  })

  it('keeps inaccessible handoff records separate from visible shipment data', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        items: [{ ...order, submissions: [] }],
        pagination: { total: 1, page: 1, limit: 20 },
        access: { submissions: false, shipments: true },
      },
    })
    renderPage()
    expect((await screen.findAllByText('Access unavailable'))[0]).toBeVisible()
    expect(screen.getByText('TRACK-ONE')).toBeVisible()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Progress' }))
    expect(await screen.findByText('Delivered')).toBeInTheDocument()
    expect(screen.queryByText('Handoff issue')).not.toBeInTheDocument()
    expect(screen.queryByText('Ready to send')).not.toBeInTheDocument()
  })

  it(
    'uses current shipment and history without access to vendor submissions',
    { timeout: 12_000 },
    async () => {
      const shipments = [
        {
          ...order.shipments[0],
          isCurrent: true,
          amazonPreview: {
            trackingNumber: 'TRACK-ONE',
            carrierCode: 'USPS',
            shipMethod: 'USPS Ground Advantage',
            shipDate: '2026-12-02',
            shipDateEstimated: true,
          },
        },
        {
          ...order.shipments[3],
          shopId,
          vendorSubmissionId: 'sub-old',
          vendorExternalOrderId: 'MANGO-OLD',
          provider: 'MANGOTEE',
          status: 'TRACKING_PENDING',
          isCurrent: false,
        },
      ]
      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          items: [{ ...order, submissions: [], shipments }],
          pagination: { total: 1, page: 1, limit: 20 },
          access: { submissions: false, shipments: true },
        },
      })
      vi.mocked(apiClient.post).mockResolvedValue({
        data: { items: [{ shipmentId: 'ship-one', status: 'APPLIED' }] },
      })
      renderPage({ ...account, permissions: ['SHIPMENTS:READ', 'SHIPMENTS:WRITE'] })

      const row = (await screen.findByText(order.externalOrderId)).closest('tr')!
      expect(within(row).getByText('VENDOR-ONE')).toBeVisible()
      expect(within(row).getByText('≈ 2026-12-02')).toHaveAttribute(
        'title',
        'Estimated ship date (PT)',
      )
      expect(within(row).getByText('LNG Group')).toBeVisible()
      expect(within(row).queryByText('MangoTee')).not.toBeInTheDocument()
      expect(within(row).queryByText('TRACK-OLD')).not.toBeInTheDocument()
      fireEvent.click(within(row).getByRole('button', { name: 'Cancelled vendor history' }))
      expect(await screen.findByText('MangoTee · MANGO-OLD')).toBeVisible()

      fireEvent.click(within(row).getByRole('button', { name: /Recheck tracking/ }))
      await waitFor(() =>
        expect(apiClient.post).toHaveBeenCalledWith(
          '/api/shipments/recheck-selected',
          { shipmentIds: ['ship-one'] },
          expect.objectContaining({ timeout: 120_000 }),
        ),
      )
    },
  )

  it('runs bulk tracking in the background and restores progress after reopening the page', async () => {
    const url =
      '/portal/fulfillment?provider=LNG_GROUP&externalOrderId=111-0000001&dateFrom=2026-12-01'
    const writer = { ...account, permissions: [...account.permissions, 'SHIPMENTS:WRITE'] }
    const jobPath = '/api/fulfillment/tracking-recheck-jobs'
    const job = {
      id: 'test-job',
      status: 'RUNNING',
      provider: 'LNG_GROUP',
      total: 11,
      processed: 3,
      applied: 2,
      failed: 1,
      skipped: 0,
    }
    let latest = job
    vi.mocked(apiClient.get).mockImplementation(async (path) => ({
      data:
        path === jobPath + '/test-job'
          ? latest
          : { items: [order], pagination: { page: 1, limit: 10, total: 1 } },
    }))
    vi.mocked(apiClient.post).mockResolvedValue({ data: job })
    renderPage(writer, url)
    fireEvent.click(await screen.findByRole('button', { name: 'Recheck pending · LNG Group' }))
    let dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByText('3/11 shipments processed')).toBeVisible()
    expect(
      dialog.getByText('You can close this window. The recheck will keep running.'),
    ).toBeVisible()
    expect(apiClient.post).toHaveBeenCalledTimes(1)
    expect(apiClient.post).toHaveBeenCalledWith(
      jobPath,
      expect.objectContaining({
        provider: 'LNG_GROUP',
        externalOrderId: '111-0000001',
        timeZone: 'Asia/Ho_Chi_Minh',
      }),
    )
    expect(
      vi.mocked(apiClient.get).mock.calls.filter(([path]) => path === '/api/fulfillment/orders'),
    ).toHaveLength(1)

    cleanup()
    queryClient.clear()
    latest = { ...job, status: 'COMPLETED', processed: 11, applied: 9, skipped: 1 }
    renderPage(writer, url)
    fireEvent.click(await screen.findByRole('button', { name: 'Progress' }))
    dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByText('11/11 shipments processed')).toBeVisible()
    expect(dialog.getByText('9 updated · 1 failed · 1 skipped')).toBeVisible()
    expect(apiClient.post).toHaveBeenCalledTimes(1)
  })

  it(
    'rechecks the eligible shipment records in the writable shop with one request and refreshes the table',
    { timeout: 12_000 },
    async () => {
      const otherShopId = '507f1f77bcf86cd799439012'
      const readOnlyOrder = {
        ...order,
        orderId: 'another-order',
        externalOrderId: '111-0000002-0000002',
        shopId: otherShopId,
        shipments: [{ ...order.shipments[0], id: 'other-shop-shipment', shopId: otherShopId }],
      }
      const writableOrder = {
        ...order,
        shipments: [...order.shipments, ...readOnlyOrder.shipments],
      }
      vi.mocked(apiClient.get).mockResolvedValue({
        data: {
          items: [writableOrder, readOnlyOrder],
          pagination: { total: 2, page: 1, limit: 20 },
        },
      })
      vi.mocked(apiClient.post).mockResolvedValue({
        data: {
          items: [
            { shipmentId: 'ship-one', status: 'APPLIED' },
            { shipmentId: 'ship-one-sibling', status: 'APPLIED' },
          ],
        },
      })
      renderPage({
        ...account,
        scopes: [
          {
            assignmentId: 'writer',
            scopeType: 'shop',
            scopeId: shopId,
            resourceId: null,
            roles: [],
            permissions: ['SHIPMENTS:WRITE'],
          },
        ],
      })

      const writableRow = (await screen.findByText(order.externalOrderId, { exact: true })).closest(
        'tr',
      )!
      const otherRow = screen
        .getByText(readOnlyOrder.externalOrderId, { exact: true })
        .closest('tr')!
      const button = within(writableRow).getByRole('button', { name: /Recheck tracking/ })
      expect(
        within(otherRow).queryByRole('button', { name: /Recheck tracking/ }),
      ).not.toBeInTheDocument()
      expect(button).toBeEnabled()
      fireEvent.click(button)
      expect(await screen.findByText('Tracking recheck completed')).toBeInTheDocument()
      expect(apiClient.post).toHaveBeenCalledTimes(1)
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/shipments/recheck-selected',
        { shipmentIds: ['ship-one', 'ship-one-sibling'] },
        { timeout: 120_000 },
      )
      await waitFor(() =>
        expect(
          vi
            .mocked(apiClient.get)
            .mock.calls.filter(([path]) => path === '/api/fulfillment/orders'),
        ).toHaveLength(2),
      )
      expect(apiClient.get).toHaveBeenCalledWith(
        '/api/fulfillment/orders',
        expect.objectContaining({
          params: expect.objectContaining({ view: 'table', fresh: true }),
        }),
      )
    },
  )

  it(
    'warns when a bundled BurgerPrints shipment needs manual tracking allocation',
    { timeout: 12_000 },
    async () => {
      const bundledOrder = {
        ...order,
        shipments: order.shipments.slice(0, 2).map((shipment) => ({
          ...shipment,
          provider: 'BURGERPRINTS',
          status: 'TRACKING_PENDING',
        })),
      }
      vi.mocked(apiClient.get).mockResolvedValue({
        data: { items: [bundledOrder], pagination: { total: 1, page: 1, limit: 20 } },
      })
      vi.mocked(apiClient.post).mockResolvedValue({
        success: true,
        data: {
          items: bundledOrder.shipments.map(({ id }) => ({
            shipmentId: id,
            status: 'SKIPPED',
            reason: 'MANUAL_TRACKING_ALLOCATION_REQUIRED',
          })),
        },
      })
      renderPage({ ...account, permissions: [...account.permissions, 'SHIPMENTS:WRITE'] })

      fireEvent.click(await screen.findByRole('button', { name: /Recheck tracking/ }))
      expect(
        await screen.findByText('BurgerPrints tracking needs manual review'),
      ).toBeInTheDocument()
      expect(screen.getByText(/Open Shipment tools/)).toBeInTheDocument()
      expect(screen.queryByText('Tracking recheck failed')).not.toBeInTheDocument()
      expect(screen.queryByText('Tracking recheck completed')).not.toBeInTheDocument()
      expect(apiClient.post).toHaveBeenCalledTimes(1)
    },
  )

  it(
    'reports an individual failure when the tracking batch partially succeeds',
    { timeout: 12_000 },
    async () => {
      vi.mocked(apiClient.get).mockResolvedValue({
        data: { items: [order], pagination: { total: 1, page: 1, limit: 20 } },
      })
      vi.mocked(apiClient.post).mockResolvedValue({
        data: {
          items: [
            { shipmentId: 'ship-one', status: 'APPLIED' },
            { shipmentId: 'ship-one-sibling', status: 'FAILED' },
          ],
        },
      })
      renderPage({ ...account, permissions: [...account.permissions, 'SHIPMENTS:WRITE'] })

      fireEvent.click(await screen.findByRole('button', { name: /Recheck tracking/ }))
      expect(
        await screen.findByText('Tracking recheck failed for 1/2 shipments'),
      ).toBeInTheDocument()
      expect(screen.queryByText('Tracking recheck completed')).not.toBeInTheDocument()
      expect(apiClient.post).toHaveBeenCalledTimes(1)
    },
  )

  it(
    'reports a request failure for a single shipment without sending another request',
    { timeout: 12_000 },
    async () => {
      const singleShipmentOrder = { ...order, shipments: order.shipments.slice(0, 1) }
      vi.mocked(apiClient.get).mockResolvedValue({
        data: { items: [singleShipmentOrder], pagination: { total: 1, page: 1, limit: 20 } },
      })
      vi.mocked(apiClient.post).mockRejectedValue(new Error('Connection failed'))
      renderPage({ ...account, permissions: [...account.permissions, 'SHIPMENTS:WRITE'] })

      fireEvent.click(await screen.findByRole('button', { name: /Recheck tracking/ }))
      expect(await screen.findByText('Tracking recheck failed')).toBeInTheDocument()
      expect(apiClient.post).toHaveBeenCalledTimes(1)
      expect(apiClient.post).toHaveBeenCalledWith(
        '/api/shipments/recheck-selected',
        { shipmentIds: ['ship-one'] },
        { timeout: 120_000 },
      )
    },
  )

  it('preserves access to shipment tools for operators with write-only shipment permission', async () => {
    renderPage({ ...account, permissions: ['SHIPMENTS:WRITE'] })

    expect(screen.getByRole('alert')).toHaveTextContent('Access unavailable')
    expect(apiClient.get).not.toHaveBeenCalled()
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { enabled: false, intervalMinutes: 15, batchSize: 25, lastRunFinishedAt: null },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Auto tracking' }))
    expect(await screen.findByRole('dialog')).toBeVisible()
    expect(await screen.findByRole('switch')).toBeEnabled()
    expect(apiClient.get).toHaveBeenCalledWith('/api/shipments/tracking-sync/config')
    expect(apiClient.patch).not.toHaveBeenCalled()
    expect(apiClient.post).not.toHaveBeenCalled()
    vi.mocked(apiClient.patch).mockResolvedValue({ data: {} })
    fireEvent.click(screen.getByRole('switch'))
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith('/api/shipments/tracking-sync/config', {
        enabled: true,
        intervalMinutes: 15,
        batchSize: 25,
      }),
    )
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    expect(await screen.findByRole('link', { name: 'Shipment tools' })).toHaveAttribute(
      'href',
      '/portal/shipments',
    )
  })
})
