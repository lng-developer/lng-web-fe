import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { CurrentAccount, ScopedAccess } from '@/features/auth/api/authApi'
import {
  createShop,
  getShop,
  listShops,
  updateShopStatus,
} from '@/features/portal/shops/api/shopApi'
import { setAccount } from '@/shared/auth/session'
import { canOpenActionPage } from '@/shared/auth/pageAccess'
import { ShopWorkspacePage } from '@/features/portal/shops/pages/ShopWorkspacePage'
import styles from '@/features/portal/shops/pages/ShopWorkspacePage.module.scss'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import sharedStyles from '@/shared/ui/sharedUi.module.scss'

vi.mock('@/features/portal/shops/api/shopApi', () => ({
  createShop: vi.fn(),
  getShop: vi.fn(),
  listShops: vi.fn(),
  updateShopStatus: vi.fn(),
}))

const shop = {
  id: 'shop-1',
  name: 'Football US',
  currency: 'USD',
  status: 'ACTIVE' as const,
  createdAt: '2026-07-31T00:00:00.000Z',
  updatedAt: '2026-07-31T00:00:00.000Z',
}

const secondShop = { ...shop, id: 'shop-2', name: 'Pet Shop' }

const account = (permissions: string[], scopes: ScopedAccess[] = []): CurrentAccount => ({
  account: { id: 'account-1', email: 'user@lng.co', mustChangePassword: false },
  roles: [],
  permissions,
  scopes,
  profileSetupRequired: false,
})

const globalWriter = account(['SHOPS:READ', 'SHOPS:WRITE'])

function LocationProbe() {
  return <output aria-label="location">{useLocation().search}</output>
}

function renderPage(
  initialEntry = '/portal/shops?page=1',
  currentAccount: CurrentAccount = globalWriter,
) {
  const router = createMemoryRouter(
    [
      {
        id: 'workspace',
        path: '/portal/shops',
        HydrateFallback: () => null,
        loader: () => currentAccount,
        element: (
          <>
            <ShopWorkspacePage />
            <LocationProbe />
          </>
        ),
      },
    ],
    { initialEntries: [initialEntry] },
  )
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  )
  return router
}

describe('ShopWorkspacePage', () => {
  beforeEach(async () => {
    vi.useRealTimers()
    queryClient.clear()
    await i18n.changeLanguage('en')
    vi.mocked(listShops).mockResolvedValue({
      items: [shop],
      pagination: { total: 1, page: 1, limit: 20 },
    })
    vi.mocked(createShop).mockResolvedValue(shop)
    vi.mocked(updateShopStatus).mockResolvedValue(shop)
  })

  afterEach(() => {
    setAccount(null)
    cleanup()
    queryClient.clear()
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  it('limits lookup to shop names and IDs after entering a search', async () => {
    const permissions = ['SHOPS:LOOKUP']
    setAccount({ id: 'u', email: 'test@example.com', actionRbac: true, permissions })
    expect(canOpenActionPage('/portal/shops', new Set(permissions))).toBe(true)
    expect(canOpenActionPage('/portal/shops', new Set())).toBe(false)
    renderPage('/portal/shops', account(permissions))
    const input = await screen.findByRole('textbox', { name: 'Search shops' })
    expect(listShops).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: 'football' } })
    fireEvent.click(await screen.findByText(shop.name))
    expect(screen.queryByText(shop.currency)).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(getShop).not.toHaveBeenCalled()
  })

  it.each([true, false])(
    'checks the shop detail grant when opening a row (%s)',
    async (allowed) => {
      const permissions = allowed ? ['SHOPS:LIST', 'SHOPS:READ_DETAIL'] : ['SHOPS:LIST']
      setAccount({ id: 'u', email: 'test@example.com', actionRbac: true, permissions })
      vi.mocked(getShop).mockResolvedValue(shop)
      renderPage('/portal/shops', account(permissions))
      fireEvent.click(await screen.findByText(shop.name))
      if (allowed) {
        expect(await screen.findByRole('dialog')).toBeVisible()
        expect(getShop).toHaveBeenCalledWith(shop.id, expect.anything())
      } else {
        expect(getShop).not.toHaveBeenCalled()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      }
    },
  )

  it('starts with ten rows and uses a selected size from the first page', async () => {
    renderPage('/portal/shops?page=2&status=ACTIVE')
    await waitFor(() =>
      expect(listShops).toHaveBeenCalledWith({ page: 2, limit: 10, status: 'ACTIVE' }),
    )

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Rows per page' }))
    fireEvent.click(await screen.findByTitle('20'))

    await waitFor(() =>
      expect(listShops).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'ACTIVE' }),
    )
  })

  it('waits 200 ms before searching and resets the URL page', async () => {
    renderPage('/portal/shops?page=2&status=ACTIVE')

    await waitFor(() =>
      expect(listShops).toHaveBeenCalledWith({ page: 2, limit: 10, status: 'ACTIVE' }),
    )
    expect(await screen.findByText('Football US', {}, { timeout: 5_000 })).toBeVisible()
    vi.useFakeTimers()
    fireEvent.change(screen.getByRole('textbox', { name: 'Search shops' }), {
      target: { value: 'football' },
    })
    expect(listShops).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(199))
    expect(listShops).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(listShops).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      search: 'football',
      status: 'ACTIVE',
    })
    expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent(
      'page=1&status=ACTIVE&search=football',
    )
  })

  it('shows the copyable shop ID next to the shop record', async () => {
    renderPage()

    expect(await screen.findByText('shop-1')).toBeVisible()
  })

  it('uses the compact table layout on the shop workspace', async () => {
    renderPage()

    await screen.findByText('Football US', {}, { timeout: 5_000 })

    expect(
      screen
        .getAllByRole('table')
        .some(
          (table) =>
            table.closest(`.${styles.compactTable}`) &&
            table.closest(`.${sharedStyles.dataTableFillViewport}`),
        ),
    ).toBe(true)
  })

  it('keeps global Create hidden and limits status actions to the exact scoped shop', async () => {
    vi.mocked(listShops).mockResolvedValue({
      items: [shop, secondShop],
      pagination: { total: 2, page: 1, limit: 20 },
    })
    const scopedWriter = account(
      ['SHOPS:READ'],
      [
        {
          assignmentId: 'assignment-1',
          scopeType: 'shop',
          scopeId: 'shop-1',
          resourceId: 'shop-1',
          roles: [],
          permissions: ['SHOPS:WRITE'],
        },
      ],
    )
    renderPage('/portal/shops', scopedWriter)

    expect(await screen.findByText('Football US')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Create shop' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Football US' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Edit Pet Shop' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  }, 15_000)

  it('toggles a shop in both directions and keeps suspended shops as a status label', async () => {
    let currentShop: Awaited<ReturnType<typeof updateShopStatus>> = shop
    let finishFirstSave!: () => void
    const firstSave = new Promise<void>((resolve) => {
      finishFirstSave = resolve
    })
    const suspendedShop = {
      ...shop,
      id: 'shop-3',
      name: 'Sports Shop',
      status: 'SUSPENDED',
    } as const
    vi.mocked(listShops).mockImplementation(async () => ({
      items: [currentShop, secondShop, suspendedShop],
      pagination: { total: 3, page: 1, limit: 20 },
    }))
    vi.mocked(updateShopStatus)
      .mockImplementationOnce(async (_id, status) => {
        await firstSave
        currentShop = { ...currentShop, status }
        return currentShop
      })
      .mockImplementation(async (_id, status) => {
        currentShop = { ...currentShop, status }
        return currentShop
      })
    renderPage()

    const toggle = await screen.findByRole('switch', { name: /Football US/ })
    expect(toggle).toBeChecked()
    expect(screen.queryByRole('switch', { name: /Sports Shop/ })).not.toBeInTheDocument()
    fireEvent.click(toggle)
    await waitFor(() => expect(toggle).toBeDisabled())
    expect(toggle).toBeChecked()
    expect(screen.getByRole('switch', { name: /Pet Shop/ })).toBeEnabled()
    finishFirstSave()
    await waitFor(() => expect(toggle).not.toBeChecked())
    await waitFor(() => expect(toggle).toBeEnabled())
    expect(updateShopStatus).toHaveBeenCalledWith('shop-1', 'INACTIVE')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(toggle)
    await waitFor(() => expect(toggle).toBeChecked())
    expect(updateShopStatus).toHaveBeenLastCalledWith('shop-1', 'ACTIVE')
  })

  it('lets a read-only user inspect a row without showing a status-save action', async () => {
    renderPage('/portal/shops', account(['SHOPS:READ']))

    fireEvent.click(await screen.findByRole('row', { name: /Football US/ }))
    expect(await screen.findByDisplayValue('Football US')).toBeInTheDocument()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('switch', { name: 'Status' })).toBeDisabled()
    expect(within(dialog).queryByRole('button', { name: 'Save status' })).not.toBeInTheDocument()
  })

  it('opens the status editor for a writer', async () => {
    renderPage('/portal/shops?page=1&status=ACTIVE')

    await waitFor(() =>
      expect(listShops).toHaveBeenCalledWith({ page: 1, limit: 10, status: 'ACTIVE' }),
    )
    expect(await screen.findByText('Football US')).toBeVisible()
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Football US' }))
    expect(await screen.findByDisplayValue('Football US')).toBeInTheDocument()
  }, 15_000)

  it('submits only the API-supported create and status inputs', async () => {
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Create shop' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Football CA' },
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(createShop).toHaveBeenCalled())
    expect(vi.mocked(createShop).mock.calls[0]?.[0]).toEqual({
      name: 'Football CA',
      currency: 'USD',
    })

    fireEvent.click(await screen.findByText('Football US'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Status' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save status' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Save status' }))
    await waitFor(() => expect(updateShopStatus).toHaveBeenCalledWith('shop-1', 'INACTIVE'))
  })

  it('shows Retry for failed lists and keeps failed mutation values visible', async () => {
    vi.mocked(listShops).mockRejectedValue(new Error('List unavailable'))
    renderPage()

    expect(await screen.findByRole('button', { name: 'Retry' })).toBeVisible()
    vi.mocked(listShops).mockResolvedValue({
      items: [shop],
      pagination: { total: 1, page: 1, limit: 20 },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Football US')).toBeVisible()

    vi.mocked(createShop).mockRejectedValueOnce(new Error('Name is already in use'))
    fireEvent.click(screen.getByRole('button', { name: 'Create shop' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Football CA' },
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))

    const productError = await screen.findByText('Name is already in use')
    expect(productError.closest('.ant-notification-notice')).not.toBeNull()
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Football CA')
  })

  it('sanitizes malformed URL filters before querying the API', async () => {
    renderPage('/portal/shops?page=-3&status=UNKNOWN&search=%20football%20')

    expect(await screen.findByText('Football US')).toBeVisible()
    expect(listShops).toHaveBeenCalledWith({ page: 1, limit: 10, search: 'football' })
  })

  it('shows filtered no-results with a Clear filters action', async () => {
    vi.mocked(listShops).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 20 },
    })
    const router = renderPage('/portal/shops?page=2&status=ACTIVE')

    const emptyMessage = await screen.findByText('No shops match these filters')
    expect(emptyMessage).toBeVisible()
    const clearButton = within(emptyMessage.closest('.ant-empty')!)
      .getByText('Clear filters')
      .closest('button')
    expect(clearButton).not.toBeNull()
    fireEvent.click(clearButton!)
    await waitFor(() => expect(router.state.location.search).toBe('?page=1'))
  })

  it('explains an empty authorized Shop scope when no filters are active', async () => {
    vi.mocked(listShops).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 20 },
    })
    renderPage(
      '/portal/shops',
      account(
        [],
        [
          {
            assignmentId: 'assignment-1',
            scopeType: 'shop',
            scopeId: 'shop-1',
            resourceId: 'shop-1',
            roles: [],
            permissions: ['SHOPS:READ'],
          },
        ],
      ),
    )

    expect(await screen.findByText('No shops are assigned to your access')).toBeVisible()
  })
})
