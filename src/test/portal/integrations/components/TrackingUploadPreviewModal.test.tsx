import { cleanup, fireEvent, render as renderTest, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App } from 'antd'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createAmazonTrackingSubmission,
  createExtensionCommand,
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
  listExtensionManagementAgents: vi.fn().mockResolvedValue({ items: [] }),
}))

function render(element: ReactElement) {
  return renderTest(<App>{element}</App>)
}

describe('TrackingUploadPreviewModal', () => {
  afterEach(cleanup)

  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    vi.mocked(previewAmazonTrackingSubmission).mockResolvedValue({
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
    })
  })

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
    expect(previewAmazonTrackingSubmission).toHaveBeenCalledTimes(1)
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

  it('marks an estimated ship date while keeping the shipment ready', async () => {
    const preview = await previewAmazonTrackingSubmission({ shopId: 'shop-1' })
    const row = { ...preview.items[0], shipDateEstimated: true }
    vi.mocked(previewAmazonTrackingSubmission).mockResolvedValue({ ...preview, items: [row] })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('Estimated')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').at(-1)).toBeEnabled()
  })

  it('counts the preview rows by tab and resets pagination when searching', async () => {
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
    vi.mocked(previewAmazonTrackingSubmission).mockImplementation(async (payload) => {
      const data = payload.filter === 'CONFIRMED' ? [confirmed] : rows
      const filtered = payload.search
        ? data.filter((row) => row.trackingNumber.includes(payload.search!))
        : data
      const page = payload.page ?? 1
      const limit = payload.limit ?? 10
      return {
        ...preview,
        counts: { all: 23, pending: 22, confirmed: 1 },
        total: filtered.length,
        items: filtered.slice((page - 1) * limit, page * limit),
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

  it('shows Amazon feed fields and marks incomplete rows with missing info', async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    await waitFor(() =>
      expect(previewAmazonTrackingSubmission).toHaveBeenCalledWith(
        expect.objectContaining({
          shopId: 'shop-1',
          allowBacklogTrackingFallback: true,
          page: 1,
          limit: 10,
          filter: 'PENDING',
        }),
      ),
    )

    await waitFor(() => expect(screen.getByText('114-1234567-1234567')).toBeVisible())
    expect(screen.getByText('USPS')).toBeVisible()
    expect(screen.getByText('USPS Ground Advantage')).toBeVisible()
    expect(screen.getByText('9400111899223856928499')).toBeVisible()
    expect(screen.getByText('2026-09-29')).toBeVisible()
    expect(screen.getByText(/Missing Data/i)).toBeVisible()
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

  it('sorts only the Amazon Unconfirmed preview by shipping deadline', async () => {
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
      expect(previewAmazonTrackingSubmission).toHaveBeenLastCalledWith(
        expect.objectContaining({ filter: 'PENDING', sort: 'shipByDate' }),
      ),
    )

    fireEvent.click(deadline)
    await waitFor(() =>
      expect(previewAmazonTrackingSubmission).toHaveBeenLastCalledWith(
        expect.objectContaining({ filter: 'PENDING', sort: '-shipByDate', page: 1 }),
      ),
    )

    fireEvent.click(screen.getByText('Confirmed (0)'))
    expect(screen.queryByRole('columnheader', { name: /Ship by \(SLA\)/ })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(previewAmazonTrackingSubmission).toHaveBeenLastCalledWith(
        expect.objectContaining({ filter: 'CONFIRMED', sort: undefined }),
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
    vi.mocked(previewAmazonTrackingSubmission).mockRejectedValueOnce(new Error('Network error'))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Could not load the tracking preview.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.retry') }))
    expect(await screen.findByText('114-1234567-1234567')).toBeVisible()
  })

  it('clears the selection when searching and previews only selected shipments', async () => {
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
    await waitFor(() =>
      expect(previewAmazonTrackingSubmission).toHaveBeenCalledWith({
        shopId: 'shop-1',
        shipmentIds: ['shipment-1'],
        allowBacklogTrackingFallback: true,
      }),
    )
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Search order, tracking number, or carrier' }),
      { target: { value: 'other' } },
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Submit 0 to Amazon/i })).toBeDisabled(),
    )
  })

  it('selects eligible shipments across pages and previews the entire selection', async () => {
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
    vi.mocked(previewAmazonTrackingSubmission).mockImplementation(async (payload) => ({
      ...preview,
      total: 101,
      items: payload.shipmentIds
        ? [ready, offPage]
        : payload.page === 2
          ? [offPage]
          : [ready, missing, confirmed],
    }))

    render(
      <QueryClientProvider client={new QueryClient()}>
        <TrackingUploadPreviewModal shopId="shop-1" agentId="agent-1" onClose={vi.fn()} />
      </QueryClientProvider>,
    )
    await screen.findByText(/Missing Data/i)
    fireEvent.click(screen.getByRole('button', { name: 'Select all ready orders' }))

    await waitFor(() =>
      expect(previewAmazonTrackingSubmission).toHaveBeenCalledWith({
        shopId: 'shop-1',
        shipmentIds: ['shipment-1', 'shipment-off-page'],
        allowBacklogTrackingFallback: true,
      }),
    )
    expect(screen.getByRole('button', { name: 'Submit 2 to Amazon' })).toBeEnabled()
    expect(createAmazonTrackingSubmission).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.getByRole('button', { name: 'Submit 0 to Amazon' })).toBeDisabled()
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
    expect(screen.getAllByText('Ngày gửi hàng')[0]).toBeVisible()
    expect(screen.getAllByText('Mã nhà vận chuyển')[0]).toBeVisible()
    expect(screen.getAllByText('Tên nhà vận chuyển')[0]).toBeVisible()
    expect(screen.getAllByText('Phương thức vận chuyển')[0]).toBeVisible()
    expect(screen.getAllByText('Mã vận đơn')[0]).toBeVisible()
    expect(screen.getAllByText('Trạng thái')[0]).toBeVisible()
    expect(screen.getAllByText(/Thiếu thông tin/i)[0]).toBeVisible()
    expect(screen.getAllByText(/Sẵn sàng gửi/i)[0]).toBeVisible()
    expect(screen.getByText('Xem trước dữ liệu gửi mã vận đơn lên Amazon')).toBeVisible()
    expect(screen.getByText('Chưa có máy đồng bộ kết nối')).toBeVisible()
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

  it('groups multi-item shipments sharing the same tracking number into one row and submits all shipment IDs', async () => {
    vi.mocked(previewAmazonTrackingSubmission).mockResolvedValue({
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
    // Should display the 2 items tag
    expect(screen.getByText('2 items')).toBeVisible()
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
