import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

import { createExtensionToken } from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { ExtensionClientsPage } from '@/features/portal/extensions/pages/ExtensionClients/ExtensionClientsPage'
import { ExtensionImagesPage } from '@/features/portal/extensions/pages/ExtensionImages/ExtensionImagesPage'
import { ExtensionMessagesPage } from '@/features/portal/extensions/pages/ExtensionMessages/ExtensionMessagesPage'
import { ExtensionSchedulesPage } from '@/features/portal/extensions/pages/ExtensionSchedules/ExtensionSchedulesPage'
import { ExtensionTrackingTable } from '@/features/portal/extensions/pages/ExtensionTracking/components/ExtensionTrackingTable/ExtensionTrackingTable'
import { ExtensionTrackingPage } from '@/features/portal/extensions/pages/ExtensionTracking/ExtensionTrackingPage'
import {
  type ExtensionAgent,
  type ExtensionManagementAgent,
  listExtensionAgents,
  listExtensionCommands,
  listExtensionFinanceSchedules,
  listExtensionManagementAgents,
  listExtensionOrderSchedules,
  listExtensionTrackingSchedules,
} from '@/features/portal/integrations/api/integrationApi'
import { listAllActiveShops } from '@/features/portal/shops/api/loadActiveShops'
import type { Shop } from '@/features/portal/shops/api/shopApi'
import i18n from '@/shared/i18n/i18n'

const routePermissions = vi.hoisted(() => ({ current: [] as string[] }))

vi.mock('@/features/auth/extension-tokens/api/extensionTokensApi', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/features/auth/extension-tokens/api/extensionTokensApi')
  >()),
  createExtensionToken: vi.fn(),
  revokeExtensionToken: vi.fn(),
}))

vi.mock('@/features/portal/integrations/listing-images/api/listingImageApi', () => ({
  listImageSchedules: vi.fn().mockResolvedValue({ items: [] }),
  listImageJobs: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
  saveImageSchedule: vi.fn(),
  createImageJob: vi.fn(),
  actOnImageJob: vi.fn(),
}))

vi.mock('@/features/portal/integrations/api/integrationApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/integrations/api/integrationApi')>()),
  listExtensionAgents: vi.fn(),
  listExtensionManagementAgents: vi.fn(),
  listExtensionCommands: vi.fn(),
  listExtensionOrderSchedules: vi.fn(),
  listExtensionTrackingSchedules: vi.fn(),
  listExtensionFinanceSchedules: vi.fn(),
  createExtensionCommand: vi.fn(),
}))

vi.mock('@/features/portal/shops/api/loadActiveShops', () => ({
  listAllActiveShops: vi.fn(),
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useRouteLoaderData: () => ({
      id: 'acc-1',
      permissions: routePermissions.current,
      scopes: [],
    }),
  }
})

describe('ExtensionClientsPage', () => {
  let queryClient: QueryClient

  beforeEach(async () => {
    await i18n.changeLanguage('en')
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    vi.clearAllMocks()
    routePermissions.current = ['ORDERS:READ', 'ORDERS:WRITE', 'FINANCE:READ', 'FINANCE:WRITE']

    vi.mocked(listAllActiveShops).mockResolvedValue({
      items: [
        {
          id: 'shop-amz',
          name: 'Amazon US Store',
          salesChannelCode: 'AMAZON',
          status: 'ACTIVE',
        } as unknown as Shop,
        {
          id: 'shop-etsy',
          name: 'Etsy Gift Shop',
          salesChannelCode: 'ETSY',
          status: 'ACTIVE',
        } as unknown as Shop,
        {
          id: 'shop-offline',
          name: 'Disconnected Shop',
          salesChannelCode: 'AMAZON',
          status: 'ACTIVE',
        } as unknown as Shop,
      ],
      pagination: { total: 3, page: 1, limit: 100 },
    })

    vi.mocked(listExtensionAgents).mockResolvedValue({
      items: [
        {
          id: 'agent-1',
          shopId: 'shop-amz',
          clientId: 'client-amz-01',
          label: 'Amazon Bot 01',
          status: 'ONLINE',
          provider: 'AMAZON',
        } as unknown as ExtensionAgent,
        {
          id: 'agent-2',
          shopId: 'shop-etsy',
          clientId: 'client-etsy-01',
          label: 'Etsy Bot 01',
          status: 'ONLINE',
          provider: 'ETSY',
        } as unknown as ExtensionAgent,
      ],
    })

    vi.mocked(listExtensionManagementAgents).mockResolvedValue({
      items: [
        {
          id: 'agent-stale',
          shopId: 'shop-etsy',
          clientId: 'client-etsy-stale',
          label: 'Stale Etsy Bot',
          status: 'OFFLINE',
          provider: 'ETSY',
        } as unknown as ExtensionManagementAgent,
        {
          id: 'agent-1',
          shopId: 'shop-amz',
          clientId: 'client-amz-01',
          label: 'Amazon Bot 01',
          status: 'ONLINE',
          provider: 'AMAZON',
          version: '1.2.0',
          lastSeenAt: new Date().toISOString(),
          token: { id: 'tok-1' },
        } as unknown as ExtensionManagementAgent,
        {
          id: 'agent-2',
          shopId: 'shop-etsy',
          clientId: 'client-etsy-01',
          label: 'Etsy Bot 01',
          status: 'ONLINE',
          provider: 'ETSY',
          version: '1.2.0',
          lastSeenAt: new Date().toISOString(),
          token: { id: 'tok-2' },
        } as unknown as ExtensionManagementAgent,
        {
          id: 'agent-3',
          shopId: 'shop-offline',
          clientId: 'client-amz-offline',
          label: 'Disconnected Amazon Bot',
          status: 'OFFLINE',
          provider: 'AMAZON',
        } as unknown as ExtensionManagementAgent,
      ],
    })

    vi.mocked(listExtensionCommands).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 10 },
    })
    vi.mocked(listExtensionOrderSchedules).mockResolvedValue({ items: [] })
    vi.mocked(listExtensionTrackingSchedules).mockResolvedValue({ items: [] })
    vi.mocked(listExtensionFinanceSchedules).mockResolvedValue({ items: [] })
  })

  it('lists only online Amazon and Etsy clients while retaining the overall count', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionClientsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Clients & Automation')).toBeInTheDocument()
    expect(await screen.findByText('Amazon Bot 01')).toBeInTheDocument()
    expect(await screen.findByText('Etsy Bot 01')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Open Store Inbox')).toHaveLength(2)
    expect(screen.queryByText('Disconnected Amazon Bot')).not.toBeInTheDocument()
    expect(screen.getByText('Amazon US Store')).toBeInTheDocument()
    expect(screen.getByText('Etsy Gift Shop')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toBeInTheDocument()
    expect(screen.getByText('2 / 4')).toBeInTheDocument()

    const searchInput = screen.getByRole('textbox')
    fireEvent.change(searchInput, { target: { value: 'Disconnected' } })
    expect(screen.queryByText('Disconnected Amazon Bot')).not.toBeInTheDocument()
    expect(screen.queryByText('Amazon Bot 01')).not.toBeInTheDocument()

    fireEvent.change(searchInput, { target: { value: 'Etsy Gift Shop' } })
    expect(screen.getByText('Etsy Bot 01')).toBeInTheDocument()
  })

  it('filters clients by platform (Etsy vs Amazon)', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionClientsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Amazon Bot 01')).toBeInTheDocument()
    expect(screen.getByText('Etsy Bot 01')).toBeInTheDocument()

    // Filter to Etsy
    const etsyFilterBtn = screen.getByRole('radio', { name: 'Etsy' })
    fireEvent.click(etsyFilterBtn)

    expect(screen.getByText('Etsy Bot 01')).toBeInTheDocument()
    expect(screen.queryByText('Amazon Bot 01')).not.toBeInTheDocument()

    // Filter to Amazon
    const amazonFilterBtn = screen.getByRole('radio', { name: 'Amazon' })
    fireEvent.click(amazonFilterBtn)

    expect(screen.getByText('Amazon Bot 01')).toBeInTheDocument()
    expect(screen.queryByText('Etsy Bot 01')).not.toBeInTheDocument()
  })

  it('opens the token generation modal with defaults and validates required fields', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionClientsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const generateBtn = await screen.findByRole('button', { name: /generate token/i })
    fireEvent.click(generateBtn)

    const modal = within(await screen.findByRole('dialog'))
    expect(modal.getByText('Generate Extension Bot Token')).toBeInTheDocument()
    expect(modal.getByText('Production (Default)')).toBeInTheDocument()
    expect(modal.getByText('1 Year (Recommended)')).toBeInTheDocument()

    fireEvent.click(modal.getByRole('button', { name: 'Generate Token' }))

    expect(await modal.findByText('Please select a shop')).toBeInTheDocument()
    expect(await modal.findByText('Please enter client name or label')).toBeInTheDocument()
  })

  it.each([
    ['30 Days', '2027-01-06T10:00:00.000Z'],
    ['Never Expires', null],
  ])('sends the expected expiresAt when token validity is %s', async (validity, expiresAt) => {
    vi.mocked(createExtensionToken).mockResolvedValue({
      token: 'generated-token',
      extensionToken: {
        id: 'token-1',
        shopId: 'shop-amz',
        name: 'Bot-PC-01',
        environment: 'production',
        tokenHint: 'test',
      },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionClientsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /generate token/i }))
    const modal = within(await screen.findByRole('dialog'))
    expect(modal.getByText('Generate Extension Bot Token')).toBeInTheDocument()

    fireEvent.mouseDown(modal.getByRole('combobox', { name: 'Target Shop' }))
    fireEvent.click(
      await screen.findByText('Amazon US Store (AMAZON)', {
        selector: '.ant-select-item-option-content',
      }),
    )
    fireEvent.change(modal.getByRole('textbox', { name: 'Client PC / VM Name' }), {
      target: { value: 'Bot-PC-01' },
    })
    fireEvent.mouseDown(modal.getByRole('combobox', { name: 'Validity (Days)' }))
    fireEvent.click(
      await screen.findByText(validity, { selector: '.ant-select-item-option-content' }),
    )

    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-07T10:00:00.000Z'))
    try {
      fireEvent.click(modal.getByRole('button', { name: 'Generate Token' }))

      await waitFor(() =>
        expect(createExtensionToken).toHaveBeenCalledWith({
          name: 'Bot-PC-01',
          shopId: 'shop-amz',
          environment: 'production',
          expiresAt,
        }),
      )
    } finally {
      now.mockRestore()
    }
  })

  it.each([
    ['Config Auto', ExtensionSchedulesPage],
    ['Message Center', ExtensionMessagesPage],
  ] as const)('shows only shops with online workers in %s', async (_, Page) => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Page />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect((await screen.findAllByText('Etsy Gift Shop')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Etsy Bot 01').length).toBeGreaterThan(0)
    expect(screen.queryByText('Disconnected Shop')).not.toBeInTheDocument()
    expect(screen.queryByText('Stale Etsy Bot')).not.toBeInTheDocument()
  })

  it.each([ExtensionMessagesPage, ExtensionImagesPage])(
    'avoids command and schedule queries for %s',
    async (Page) => {
      routePermissions.current = ['CATALOG:READ', 'ORDERS:READ', 'FINANCE:READ']
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <Page />
          </MemoryRouter>
        </QueryClientProvider>,
      )
      expect((await screen.findAllByText(/Amazon Bot 01/)).length).toBeGreaterThan(0)
      expect(listExtensionAgents).not.toHaveBeenCalled()
      expect(listExtensionCommands).not.toHaveBeenCalled()
      expect(listExtensionOrderSchedules).not.toHaveBeenCalled()
      expect(listExtensionTrackingSchedules).not.toHaveBeenCalled()
      expect(listExtensionFinanceSchedules).not.toHaveBeenCalled()
    },
  )

  it('loads only online Image Sync workers for an account with catalog read access', async () => {
    routePermissions.current = ['CATALOG:READ']
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionImagesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText(/Amazon Bot 01/)).toBeVisible()
    expect(screen.queryByText(/Stale Etsy Bot|Disconnected Amazon Bot/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request image sync now' })).not.toBeInTheDocument()
  })

  it('updates the Tracking table empty text when the language changes', async () => {
    render(<ExtensionTrackingTable rows={[]} onPreview={vi.fn()} />)
    expect(screen.getByText('No matching results found')).toBeVisible()

    await act(async () => {
      await i18n.changeLanguage('vi')
    })

    expect(screen.getByText('Không tìm thấy kết quả phù hợp')).toBeVisible()
  })

  it('filters tracking stores and shows worker status in Vietnamese', async () => {
    await i18n.changeLanguage('vi')
    // The shop endpoint omits the marketplace. Workers identify Amazon and Etsy.
    const shops = await listAllActiveShops()
    vi.mocked(listAllActiveShops).mockResolvedValueOnce({
      ...shops,
      items: shops.items.map((shop) => ({ ...shop, salesChannelCode: undefined })),
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionTrackingPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Trung tâm vận đơn' })).toBeVisible()
    expect(await screen.findAllByText('Trực tuyến')).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Kiểm tra vận đơn' })).toHaveLength(3)
    expect(screen.getByText('Disconnected Shop')).toBeVisible()
    expect(screen.getByText('Ngoại tuyến')).toBeVisible()
    expect(screen.getByText('Disconnected Amazon Bot')).toBeVisible()

    fireEvent.click(screen.getByRole('radio', { name: 'Amazon' }))
    expect(screen.queryByText('Etsy Gift Shop')).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm cửa hàng hoặc máy đồng bộ' }), {
      target: { value: 'Disconnected' },
    })
    expect(await screen.findByText('Disconnected Shop')).toBeVisible()
    await waitFor(() => expect(screen.queryByText('Amazon US Store')).not.toBeInTheDocument())
  })
})
