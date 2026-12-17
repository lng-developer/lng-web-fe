import { cleanup, fireEvent, render as renderTest, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from 'antd'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createAmazonTrackingSubmission,
  createExtensionCommand,
  listTrackingOrders,
  type AmazonTrackingPreviewResult,
  type AmazonTrackingPreviewRow,
  previewAmazonTrackingSubmission,
} from '@/features/portal/integrations/api/integrationApi'
import { TrackingUploadPreviewModal } from '@/features/portal/integrations/components/TrackingUploadPreviewModal'
import i18n from '@/shared/i18n/i18n'
import { updateMarketplaceConfirmation } from '@/features/portal/shipments/api/shipmentApi'

vi.mock('@/features/portal/shipments/api/shipmentApi', () => ({
  updateMarketplaceConfirmation: vi.fn().mockResolvedValue({}),
}))

vi.mock('@/features/portal/integrations/api/integrationApi', () => ({
  createAmazonTrackingSubmission: vi.fn(),
  createExtensionCommand: vi.fn(),
  previewAmazonTrackingSubmission: vi.fn(),
  listTrackingOrders: vi.fn(),
  listExtensionManagementAgents: vi.fn().mockResolvedValue({ items: [] }),
}))

function render(element: ReactElement) {
  return renderTest(<App>{element}</App>)
}

function toTrackingOrder(row: AmazonTrackingPreviewRow) {
  return {
    key: row.key,
    externalOrderId: row.externalOrderId,
    shipByDate: row.shipByDate ?? null,
    shipments: row.shipmentIds.map((id) => ({
      id,
      trackingNumber: row.trackingNumber,
      carrier: row.carrier,
      shippedAt: row.shipDate || null,
      status: row.marketplaceConfirmationStatus,
    })),
  }
}

describe('TrackingUploadPreviewModal', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    const sample: AmazonTrackingPreviewResult = {
      items: [
        {
          key: '114-1234567-1234567__9400111899223856928499',
          shipmentIds: ['shipment-1'],
          externalOrderId: '114-1234567-1234567',
          carrier: 'USPS',
          carrierCode: 'USPS',
          carrierName: '',
          shipMethod: 'USPS Ground Advantage',
          trackingNumber: '9400111899223856928499',
          shipDate: '2026-09-29',
          shipByDate: '2020-01-03T12:00:00Z',
          itemCount: 1,
          marketplaceConfirmationStatus: 'PENDING',
          isReady: true,
          issues: [],
        },
        {
          key: '114-7654321-7654321__TRACK-2',
          shipmentIds: ['shipment-2'],
          externalOrderId: '114-7654321-7654321',
          carrier: '',
          carrierCode: 'Other',
          carrierName: '',
          shipMethod: 'Standard',
          trackingNumber: 'TRACK-2',
          shipDate: '',
          itemCount: 1,
          marketplaceConfirmationStatus: 'PENDING',
          isReady: false,
          issues: ['missing_carrier', 'missing_shipped_at'],
        },
      ],
      tsv: 'order-id\torder-item-id\tquantity\tship-date\tcarrier-code\tcarrier-name\ttracking-number\tship-method\r\n114-1234567-1234567\t\t\t2026-09-29\tUSPS\t\t9400111899223856928499\tUSPS Ground Advantage\r\n',
      rowCount: 1,
      total: 2,
      counts: { all: 2, pending: 2, confirmed: 0 },
      summary: {
        totalOrders: 2,
        totalShipments: 2,
        readyOrders: 1,
        readyShipments: 1,
        confirmedOrders: 0,
        pendingOrders: 2,
      },
    }
    vi.mocked(listTrackingOrders).mockResolvedValue({
      items: sample.items.map(toTrackingOrder),
      counts: { all: 2, pending: 2, confirmed: 0 },
      total: 2,
    })
    vi.mocked(previewAmazonTrackingSubmission).mockImplementation(async ({ shipmentIds }) => ({
      ...sample,
      items: shipmentIds
        ? sample.items.filter((row) => row.shipmentIds.some((id) => shipmentIds.includes(id)))
        : sample.items,
    }))
  })

  it('flags only changed tracking that still needs upload, even for a grouped order', async () => {
    const statuses = ['PENDING', 'FAILED', 'SUBMITTED', 'CONFIRMED'] as const
    const items = statuses.map((status) => {
      const shipment = { status, trackingNumber: status, carrier: 'USPS', shippedAt: null }
      return {
        key: status,
        externalOrderId: 'order-' + status,
        shipByDate: null,
        shipments: [
          { ...shipment, id: status, trackingChanged: true },
          { ...shipment, id: status + '-sibling' },
        ],
      }
    })
    vi.mocked(listTrackingOrders).mockResolvedValue({
      items,
      total: 4,
      counts: { all: 4, pending: 3, confirmed: 1 },
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    expect(await screen.findAllByText('Tracking changed')).toHaveLength(2)
    expect(screen.getByText('order-PENDING').closest('tr')).toHaveTextContent('Tracking changed')
    expect(screen.getByText('order-FAILED').closest('tr')).toHaveTextContent('Tracking changed')
  }, 15000)

  it('reuses a fresh preview when reopened', async () => {
    const client = new QueryClient()
    const content = (open: boolean) => (
      <QueryClientProvider client={client}>
        <App>{open && <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />}</App>
      </QueryClientProvider>
    )
    const { rerender } = renderTest(content(true))
    await screen.findByText('9400111899223856928499')
    rerender(content(false))
    rerender(content(true))

    expect(screen.getByText('9400111899223856928499')).toBeVisible()
    expect(listTrackingOrders).toHaveBeenCalledTimes(1)
    expect(previewAmazonTrackingSubmission).not.toHaveBeenCalled()
  })

  it('sends a manual status change after confirmation', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" canEditStatus onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText('9400111899223856928499')
    const checks = screen.getAllByRole('checkbox')
    fireEvent.click(checks[1])
    fireEvent.click(screen.getByText('Change status (1)'))
    fireEvent.click(await screen.findByText('✓ Confirmed'))
    fireEvent.click(await screen.findByText('OK'))
    await waitFor(() =>
      expect(updateMarketplaceConfirmation).toHaveBeenCalledWith('shipment-1', {
        status: 'CONFIRMED',
        expectedStatus: 'PENDING',
      }),
    )
  })

  it('hides manual status changes without permission', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText('9400111899223856928499')
    expect(screen.queryByRole('button', { name: 'Change status' })).not.toBeInTheDocument()
  })

  it('counts the tracking orders by tab and resets pagination when searching', async () => {
    const preview = await previewAmazonTrackingSubmission({ shopId: 'shop-1' })
    const rows = Array.from({ length: 22 }, (_, index) => ({
      ...preview.items[index % 2],
      key: `row-${index}`,
      externalOrderId: `Order ${index + 1}`,
      trackingNumber: `TRACK-${index + 1}`,
    }))
    const confirmed = {
      ...rows[0],
      key: 'confirmed',
      externalOrderId: 'Confirmed order',
      marketplaceConfirmationStatus: 'CONFIRMED' as const,
    }
    vi.mocked(listTrackingOrders).mockImplementation(async (payload) => {
      const data = payload.filter === 'CONFIRMED' ? [confirmed] : rows
      const filtered = payload.search
        ? data.filter((row) => row.trackingNumber.includes(payload.search!))
        : data
      const page = payload.page ?? 1
      const limit = payload.limit ?? 10
      return {
        counts: { all: 23, pending: 22, confirmed: 1 },
        total: filtered.length,
        items: filtered.slice((page - 1) * limit, page * limit).map(toTrackingOrder),
      }
    })

    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Unconfirmed (22)')).toBeVisible()
    expect(screen.getByText('All (23)')).toBeVisible()
    expect(screen.queryByText('Order 22')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.pagination.lastPage') }))
    expect(await screen.findByText('Order 22')).toBeVisible()

    fireEvent.change(
      screen.getByRole('textbox', { name: 'Search order, tracking number, or carrier' }),
      {
        target: { value: 'TRACK-9' },
      },
    )
    expect(await screen.findByText('Order 9')).toBeVisible()
    expect(screen.queryByText('Order 22')).not.toBeInTheDocument()

    fireEvent.change(
      screen.getByRole('textbox', { name: 'Search order, tracking number, or carrier' }),
      {
        target: { value: '' },
      },
    )
    fireEvent.click(await screen.findByText('Confirmed (1)'))
    expect(await screen.findByText('Confirmed order')).toBeVisible()
    expect(screen.queryByText('Order 9')).not.toBeInTheDocument()
  }, 15_000)

  it('shows outgoing Amazon fields and flags an invalid shipment directly in the list', async () => {
    const originalBarcode = '4201234567899400111899223856928499'
    vi.mocked(listTrackingOrders).mockResolvedValue({
      items: [
        {
          key: 'ready',
          externalOrderId: '114-1234567-1234567',
          shipByDate: null,
          shipments: [
            {
              id: 'shipment-1',
              trackingNumber: originalBarcode,
              carrier: 'supplier',
              shippedAt: '2026-09-30T00:00:00Z',
              status: 'PENDING',
              amazonPreview: {
                externalOrderId: '114-1234567-1234567',
                trackingNumber: '9400111899223856928499',
                carrierCode: 'USPS',
                shipDate: '2026-09-29',
                shipMethod: 'USPS Ground Advantage',
                isReady: true,
                issues: [],
              },
            },
          ],
        },
        {
          key: 'blocked',
          externalOrderId: '114-7654321-7654321',
          shipByDate: null,
          shipments: [
            {
              id: 'shipment-2',
              trackingNumber: 'TRACK-2',
              carrier: 'fedex',
              shippedAt: null,
              status: 'PENDING',
              amazonPreview: {
                externalOrderId: '114-7654321-7654321',
                trackingNumber: 'TRACK-2',
                carrierCode: 'FedEx',
                shipDate: '2026-09-29',
                shipDateEstimated: true,
                shipMethod: '',
                isReady: false,
                issues: ['missing_ship_method', 'missing_shipped_at'],
              },
            },
          ],
        },
      ],
      counts: { all: 2, pending: 2, confirmed: 0 },
      total: 2,
    })
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    await waitFor(() =>
      expect(listTrackingOrders).toHaveBeenCalledWith(
        expect.objectContaining({
          shopId: 'shop-1',
          page: 1,
          limit: 10,
          filter: 'PENDING',
          includeAmazonPreview: true,
        }),
        expect.anything(),
      ),
    )

    await waitFor(() => expect(screen.getByText('114-1234567-1234567')).toBeVisible())
    expect(screen.getByText('USPS')).toBeVisible()
    expect(screen.getByText('9400111899223856928499')).toBeVisible()
    expect(screen.getByText('2026-09-29')).toBeVisible()
    expect(screen.getByText('≈ 2026-09-29')).toHaveAttribute('aria-label', 'Estimated')
    expect(screen.getByText('FedEx')).toBeVisible()
    expect(screen.getByText('USPS Ground Advantage')).toBeVisible()
    expect(screen.queryByText(originalBarcode)).not.toBeInTheDocument()
    expect(screen.getByText('Missing Data')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Preview Amazon data' })).not.toBeInTheDocument()
    expect(previewAmazonTrackingSubmission).not.toHaveBeenCalled()
    expect(screen.getByText('TRACK-2')).toBeVisible()
    expect(screen.getAllByRole('checkbox')[2]).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Select matching orders' }))
    expect(await screen.findByRole('button', { name: 'Submit 1 to Amazon' })).toBeEnabled()
    expect(previewAmazonTrackingSubmission).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog')
    expect(dialog.closest('.ant-modal-wrap')).toHaveClass('ant-modal-centered')
    expect(dialog.querySelector('[data-popup-phase]')).toBeInTheDocument()
    expect(dialog.querySelector('.ant-modal-container')).toHaveStyle({
      display: 'flex',
      flexDirection: 'column',
      maxHeight: 'calc(100dvh - 48px)',
    })
    expect(dialog.querySelector('.ant-modal-body')).toHaveStyle({
      minHeight: '0',
      overflowY: 'auto',
    })
    expect(dialog.querySelector('.ant-modal-footer')).toHaveStyle({ flexShrink: '0' })
  })

  it('sorts only the Amazon Unconfirmed list by shipping deadline', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    const deadline = await screen.findByRole('columnheader', { name: /Ship by \(SLA\)/ })
    expect(deadline).toHaveAttribute('aria-sort', 'ascending')
    expect(await screen.findByText('Overdue')).toBeVisible()
    expect(screen.getByText('No due date')).toBeVisible()
    await waitFor(() =>
      expect(listTrackingOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ filter: 'PENDING', sort: 'shipByDate' }),
        expect.anything(),
      ),
    )

    fireEvent.click(deadline)
    await waitFor(() =>
      expect(listTrackingOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ filter: 'PENDING', sort: '-shipByDate', page: 1 }),
        expect.anything(),
      ),
    )

    fireEvent.click(screen.getByText('Confirmed (0)'))
    expect(screen.queryByRole('columnheader', { name: /Ship by \(SLA\)/ })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(listTrackingOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ filter: 'CONFIRMED', sort: undefined }),
        expect.anything(),
      ),
    )
  })

  it('keeps preview available when the online worker list becomes empty', async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal
          shopId="shop-1"
          agentId="disconnected-agent"
          onlineAgents={[]}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('114-1234567-1234567')).toBeVisible()
    expect(screen.getByText('No connected Extension Worker')).toBeVisible()
    expect(screen.queryByRole('button', { name: /submit.*to amazon/i })).not.toBeInTheDocument()
  })

  it('shows load errors separately from an empty preview and retries from the table', async () => {
    vi.mocked(listTrackingOrders).mockRejectedValueOnce(new Error('Network error'))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Could not load the tracking preview.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.retry') }))
    expect(await screen.findByText('114-1234567-1234567')).toBeVisible()
  })

  it('selects orders without triggering validation and clears them when searching', async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText('114-1234567-1234567')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Submit 0 to Amazon/i })).toBeDisabled(),
    )
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    expect(screen.getByRole('button', { name: 'Submit 1 to Amazon' })).toBeEnabled()
    expect(previewAmazonTrackingSubmission).not.toHaveBeenCalled()
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Search order, tracking number, or carrier' }),
      { target: { value: 'other' } },
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Submit 0 to Amazon/i })).toBeDisabled(),
    )
  })

  it('selects eligible shipments across pages without calling validation', async () => {
    const preview = await previewAmazonTrackingSubmission({ shopId: 'shop-1' })
    const [ready, missing] = preview.items
    const offPage = {
      ...ready,
      key: 'off-page',
      externalOrderId: '114-3333333-4444444',
      shipmentIds: ['shipment-off-page'],
    }
    const confirmed = {
      ...ready,
      key: 'confirmed',
      shipmentIds: ['shipment-confirmed'],
      marketplaceConfirmationStatus: 'CONFIRMED' as const,
    }
    vi.mocked(listTrackingOrders).mockImplementation(async (payload) => ({
      counts: { all: 101, pending: 100, confirmed: 1 },
      total: 101,
      items: (payload.page === 2
        ? [offPage]
        : [ready, { ...missing, marketplaceConfirmationStatus: 'SUBMITTED' as const }, confirmed]
      ).map(toTrackingOrder),
    }))
    vi.mocked(previewAmazonTrackingSubmission).mockClear()

    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText('TRACK-2')
    fireEvent.click(screen.getByRole('button', { name: 'Select matching orders' }))

    expect(await screen.findByRole('button', { name: 'Submit 2 to Amazon' })).toBeEnabled()
    expect(previewAmazonTrackingSubmission).not.toHaveBeenCalled()
    expect(createAmazonTrackingSubmission).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.getByRole('button', { name: 'Submit 0 to Amazon' })).toBeDisabled()
  })

  it('validates only the explicitly selected shipments and downloads their TSV', async () => {
    const createObjectURL = vi.fn(() => 'blob:tracking-test')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = createObjectURL
        static revokeObjectURL = revokeObjectURL
      },
    )
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText('114-1234567-1234567')
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    expect(previewAmazonTrackingSubmission).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Export Amazon TSV' }))

    await waitFor(() =>
      expect(previewAmazonTrackingSubmission).toHaveBeenCalledWith({
        shopId: 'shop-1',
        shipmentIds: ['shipment-1'],
        allowBacklogTrackingFallback: true,
      }),
    )
    expect(await screen.findByRole('button', { name: 'Copy TSV' })).toBeVisible()
    expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob))
    expect(download).toHaveBeenCalledOnce()
    expect(createAmazonTrackingSubmission).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    expect(screen.queryByRole('button', { name: 'Copy TSV' })).not.toBeInTheDocument()
    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalled(), { timeout: 2000 })
  })

  it('shows validation issues and keeps TSV unavailable for an invalid selection', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText('114-7654321-7654321')
    fireEvent.click(screen.getAllByRole('checkbox')[2])
    fireEvent.click(screen.getByRole('button', { name: 'Export Amazon TSV' }))

    await waitFor(() => expect(screen.getByText(/Carrier is missing/)).toBeVisible())
    expect(screen.queryByRole('button', { name: 'Copy TSV' })).not.toBeInTheDocument()
  })

  it('keeps tracking submission unavailable to a read-only operator', async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal
          shopId="shop-1"
          agentId="agent-1"
          canSubmit={false}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('114-1234567-1234567')).toBeVisible()
    expect(screen.queryByRole('button', { name: /submit.*to amazon/i })).not.toBeInTheDocument()
  })

  it('renders all UI labels in Vietnamese when language is switched to vi', async () => {
    await i18n.changeLanguage('vi')

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    await waitFor(() => expect(screen.getByText('114-1234567-1234567')).toBeVisible())
    // Verify Vietnamese table headers and status
    expect(screen.getAllByText('Mã đơn hàng')[0]).toBeVisible()
    expect(screen.getByTitle('Ngày gửi hàng')).toBeVisible()
    expect(screen.getAllByText('Mã vận đơn')[0]).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Trạng thái' })).toBeVisible()
    expect(screen.getAllByText('Chờ gửi')[0]).toBeVisible()
    expect(screen.getByText('Xem trước dữ liệu gửi mã vận đơn lên Amazon')).toBeVisible()
    expect(screen.getByText('Chưa có máy đồng bộ kết nối')).toBeVisible()
  })

  it('confirms estimated handoffs once for the selected batch before sending to Amazon', async () => {
    const items = ['9235990374015300614928', '9214490123456700000018'].map(
      (trackingNumber, index) => {
        const externalOrderId = index ? '114-1234567-1234567' : '114-7654321-7654321'
        return {
          key: externalOrderId,
          externalOrderId,
          shipByDate: null,
          shipments: [
            {
              id: 'shipment-' + index,
              status: 'PENDING' as const,
              carrier: 'USPS',
              trackingNumber,
              shippedAt: null,
              amazonPreview: {
                externalOrderId,
                trackingNumber,
                carrierCode: 'USPS',
                shipMethod: 'USPS Ground Advantage',
                shipDate: '2026-12-14',
                shipDateEstimated: true,
                canConfirmShipDate: true,
                isReady: false,
                issues: ['missing_shipped_at'],
              },
            },
          ],
        }
      },
    )
    vi.mocked(listTrackingOrders).mockResolvedValue({
      items,
      total: 2,
      counts: { all: 2, pending: 2, confirmed: 0 },
    })
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    expect(await screen.findAllByText('Confirm date')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Select matching orders' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Submit 2 to Amazon' }))
    expect(await screen.findByText(/2 shipment rows use estimated Pacific dates/)).toBeVisible()
    expect(createAmazonTrackingSubmission).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and submit' }))
    await waitFor(() =>
      expect(createAmazonTrackingSubmission).toHaveBeenCalledWith(
        expect.objectContaining({
          confirmedHandoffs: items.map(({ shipments }) => ({
            shipmentId: shipments[0].id,
            trackingNumber: shipments[0].trackingNumber,
            shipDate: '2026-12-14',
          })),
          shipmentIds: ['shipment-0', 'shipment-1'],
        }),
      ),
    )
    expect(createAmazonTrackingSubmission).toHaveBeenCalledTimes(1)
  })

  it('submits ready tracking rows when agentId is provided', async () => {
    vi.mocked(createAmazonTrackingSubmission).mockResolvedValue({
      id: 'sub-1',
      shopId: 'shop-1',
      agentId: 'agent-1',
      shipmentIds: ['shipment-1'],
      filename: 'shipping-confirmation-1.txt',
      rowCount: 1,
      checksum: 'fake-checksum',
      status: 'PENDING',
      createdAt: '2026-09-29T10:00:00.000Z',
      updatedAt: '2026-09-29T10:00:00.000Z',
    })

    const onClose = vi.fn()

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={onClose} />
      </QueryClientProvider>,
    )

    await waitFor(() => expect(screen.getByText('114-1234567-1234567')).toBeVisible())
    fireEvent.click(screen.getAllByRole('checkbox')[1])

    const submitButton = screen.getByRole('button', { name: /Submit 1 to Amazon/i })
    expect(submitButton).toBeEnabled()
    submitButton.click()

    await waitFor(() => {
      expect(createAmazonTrackingSubmission).toHaveBeenCalledWith({
        shopId: 'shop-1',
        agentId: 'agent-1',
        shipmentIds: ['shipment-1'],
        allowBacklogTrackingFallback: true,
      })
      expect(onClose).toHaveBeenCalled()
    })
  })

  it('creates one Etsy command from the selected preview rows', async () => {
    vi.mocked(createExtensionCommand).mockResolvedValue({ id: 'command-1' } as never)
    const onClose = vi.fn()

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal
          shopId="shop-1"
          agentId="agent-1"
          mode="ETSY"
          onClose={onClose}
        />
      </QueryClientProvider>,
    )

    await waitFor(() => expect(screen.getByText('114-1234567-1234567')).toBeVisible())
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    screen.getByRole('button', { name: /Create Etsy command for 1 order/i }).click()

    await waitFor(() => {
      expect(createExtensionCommand).toHaveBeenCalledWith({
        type: 'UPLOAD_TRACKING',
        shopId: 'shop-1',
        agentId: 'agent-1',
        items: [
          {
            orderId: '114-1234567-1234567',
            trackingNumber: '9400111899223856928499',
            carrier: 'USPS',
          },
        ],
      })
      expect(onClose).toHaveBeenCalled()
    })
  })

  it('groups tracking numbers for one order and only submits eligible shipments', async () => {
    const sample: AmazonTrackingPreviewResult = {
      items: [
        {
          key: '114-0159247-1546624__92612903108421543475001234',
          shipmentIds: ['shipment-101', 'shipment-102'],
          externalOrderId: '114-0159247-1546624',
          carrier: 'UPS Mail Innovations',
          carrierCode: 'UPS',
          carrierName: '',
          shipMethod: 'UPS Mail Innovations',
          trackingNumber: '92612903108421543475001234',
          shipDate: '2026-11-11',
          itemCount: 2,
          marketplaceConfirmationStatus: 'PENDING',
          isReady: true,
          issues: [],
        },
      ],
      tsv: 'order-id\torder-item-id\tquantity\tship-date\tcarrier-code\tcarrier-name\ttracking-number\tship-method\r\n114-0159247-1546624\t\t\t2026-11-11\tUPS\t\t92612903108421543475001234\tUPS Mail Innovations\r\n',
      rowCount: 1,
      summary: {
        totalOrders: 1,
        totalShipments: 2,
        readyOrders: 1,
        readyShipments: 1,
        confirmedOrders: 0,
        pendingOrders: 1,
      },
    }
    const order = toTrackingOrder(sample.items[0])
    order.shipments.push({
      ...order.shipments[0],
      id: 'sent',
      trackingNumber: 'TRACK-ALREADY-SENT',
      status: 'CONFIRMED',
    })
    vi.mocked(listTrackingOrders).mockResolvedValue({
      items: [order],
      counts: { all: 1, pending: 1, confirmed: 1 },
      total: 1,
    })

    vi.mocked(createAmazonTrackingSubmission).mockResolvedValue({
      id: 'sub-2',
      shopId: 'shop-1',
      agentId: 'agent-1',
      shipmentIds: ['shipment-101', 'shipment-102'],
      filename: 'shipping-confirmation-2.txt',
      rowCount: 1,
      checksum: 'fake-checksum',
      status: 'PENDING',
      createdAt: '2026-11-11T10:00:00.000Z',
      updatedAt: '2026-11-11T10:00:00.000Z',
    })

    const onClose = vi.fn()

    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={onClose} />
      </QueryClientProvider>,
    )

    await waitFor(() => expect(screen.getByText('114-0159247-1546624')).toBeVisible())
    expect(screen.getByText('3 items')).toBeVisible()
    expect(screen.getByText('TRACK-ALREADY-SENT')).toBeVisible()
    fireEvent.click(screen.getAllByRole('checkbox')[1])

    // Submit button should indicate 1 order and 2 items
    const submitButton = screen.getByRole('button', {
      name: /Submit 1 orders? \(2 items\) to Amazon/i,
    })
    expect(submitButton).toBeEnabled()
    submitButton.click()

    await waitFor(() => {
      expect(createAmazonTrackingSubmission).toHaveBeenCalledWith({
        shopId: 'shop-1',
        agentId: 'agent-1',
        shipmentIds: ['shipment-101', 'shipment-102'],
        allowBacklogTrackingFallback: true,
      })
      expect(onClose).toHaveBeenCalled()
    })
  })
})
