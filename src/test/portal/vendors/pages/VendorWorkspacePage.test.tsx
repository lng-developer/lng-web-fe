import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  fetchTwinklprintCatalog,
  importTwinklprintCatalogProducts,
  fetchBurgerprintsCatalog,
  fetchMangoteeCatalog,
  importMangoteeCatalogProducts,
  importBurgerprintsCatalogProducts,
  listVendors,
  listVendorProducts,
  updateVendor,
  updateVendorProduct,
} from '@/features/portal/vendors/api/vendorApi'
import { MangoteeCatalogSyncModal } from '@/features/portal/vendors/components/MangoteeCatalogSyncModal'
import { VendorWorkspacePage } from '@/features/portal/vendors/pages/VendorWorkspacePage'
import vendorWorkspaceSource from '@/features/portal/vendors/pages/VendorWorkspacePage.tsx?raw'
import productsTabSource from '@/features/portal/vendors/pages/VendorWorkspaceProductsTabPage.tsx?raw'
import vendorsTabSource from '@/features/portal/vendors/pages/VendorWorkspaceVendorsTabPage.tsx?raw'
import { canOpenActionPage } from '@/shared/auth/pageAccess'
import { setAccount, setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/catalog/api/catalogApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/catalog/api/catalogApi')>()),
  listProductTypeGroups: vi
    .fn()
    .mockResolvedValue({ items: [], pagination: { page: 1, limit: 100, total: 0 } }),
}))

vi.mock('@/features/portal/vendors/api/vendorApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/vendors/api/vendorApi')>()),
  listVendors: vi
    .fn()
    .mockResolvedValue({ items: [], pagination: { page: 1, limit: 20, total: 0 } }),
  listVendorProducts: vi
    .fn()
    .mockResolvedValue({ items: [], pagination: { page: 1, limit: 20, total: 0 } }),
  fetchTwinklprintCatalog: vi.fn(),
  importTwinklprintCatalogProducts: vi.fn(),
  fetchBurgerprintsCatalog: vi.fn(),
  fetchMangoteeCatalog: vi.fn(),
  importMangoteeCatalogProducts: vi.fn(),
  updateVendor: vi.fn(),
  updateVendorProduct: vi.fn(),
  importBurgerprintsCatalogProducts: vi.fn(),
}))

vi.mock('@/features/portal/vendors/pages/VendorTree', () => ({
  VendorTree: () => <div>Vendor tree</div>,
}))

describe('VendorWorkspacePage', () => {
  afterEach(() => {
    cleanup()
    setAccount(null)
    queryClient.clear()
    setPermissions([])
    setGlobalPermissions([])
  })

  beforeEach(async () => {
    vi.mocked(listVendorProducts).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 20, total: 0 },
    })
    vi.mocked(listVendors).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 20, total: 0 },
    })
    await i18n.changeLanguage('en')
  })

  it.each([
    ['VENDOR_INTEGRATIONS:READ_CATALOG', 'Browse catalog'],
    ['VENDOR_INTEGRATIONS:IMPORT_CATALOG', 'Import catalog'],
    ['VENDOR_INTEGRATIONS:LIST_LINES', 'List production lines'],
    ['VENDOR_INTEGRATIONS:READ_ORDER', 'Look up order'],
    ['VENDOR_INTEGRATIONS:READ_TRACKING', 'Look up tracking'],
    ['VENDOR_INTEGRATIONS:REFRESH_CREDENTIAL', 'Refresh credentials'],
    ['VENDOR_INTEGRATIONS:TEST_CONNECTION', 'Test connection'],
    ['VENDOR_PRODUCTS:SYNC', 'Sync product'],
    ['VENDORS:READ_DETAIL', 'Vendor details'],
  ])(
    'opens only the granted action for %s without listing vendors or products',
    async (permission, label) => {
      vi.clearAllMocks()
      expect(canOpenActionPage('/portal/vendors', new Set([permission]))).toBe(true)
      expect(canOpenActionPage('/portal/vendors?tab=products', new Set([permission]))).toBe(false)
      expect(canOpenActionPage('/portal/vendors?tab=migration', new Set([permission]))).toBe(false)
      setAccount({
        id: 'user',
        email: 'vendor@example.com',
        actionRbac: true,
        permissions: [permission],
      })
      render(
        <MemoryRouter initialEntries={['/portal/vendors']}>
          <AppProviders>
            <VendorWorkspacePage />
          </AppProviders>
        </MemoryRouter>,
      )
      expect(await screen.findByRole('button', { name: label })).toBeVisible()
      expect(
        screen.queryByRole('button', {
          name: label === 'Import catalog' ? 'Browse catalog' : 'Import catalog',
        }),
      ).not.toBeInTheDocument()
      expect(listVendors).not.toHaveBeenCalled()
      expect(listVendorProducts).not.toHaveBeenCalled()
    },
  )

  it('rejects unrelated grants at the vendor route', () => {
    expect(canOpenActionPage('/portal/vendors', new Set(['ORDERS:LIST']))).toBe(false)
  })

  it('updates a vendor product directly from its status column', async () => {
    setPermissions(['VENDORS:WRITE'])
    setGlobalPermissions(['VENDORS:WRITE'])
    const product = {
      id: 'product-1',
      vendor: null,
      productTypeGroup: null,
      code: 'TEST',
      name: 'Test product',
      externalProductId: null,
      imageUrl: null,
      productUrl: null,
      designTemplateUrl: null,
      minProductionDays: null,
      maxProductionDays: null,
      costCenterCount: 0,
      status: 'ACTIVE',
    } as const
    const pagination = { page: 1, limit: 20, total: 1 }
    const inactive = { ...product, status: 'INACTIVE' as const }
    vi.mocked(listVendorProducts).mockResolvedValue({ items: [product], pagination })
    vi.mocked(updateVendorProduct).mockImplementationOnce(async () => {
      vi.mocked(listVendorProducts).mockResolvedValue({ items: [inactive], pagination })
      return inactive
    })
    render(
      <MemoryRouter initialEntries={['/portal/vendors?tab=products']}>
        <AppProviders>
          <VendorWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const status = await screen.findByRole('switch', { name: /Toggle status.*Test product/ })
    expect(status).toBeChecked()
    fireEvent.click(status)
    await waitFor(() => expect(status).not.toBeChecked())
    expect(updateVendorProduct).toHaveBeenCalledWith('product-1', { status: 'INACTIVE' })
  })

  it('renders the Vendor locale without a duplicate workspace tab bar', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <VendorWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    expect(screen.queryByText('vendors.title')).not.toBeInTheDocument()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })

  it('updates a vendor from its status switch and displays the saved state', async () => {
    setPermissions(['VENDORS:WRITE'])
    setGlobalPermissions(['VENDORS:WRITE'])
    const vendor = {
      id: 'vendor-1',
      code: 'TEST',
      name: 'Test vendor',
      providerKey: null,
      fulfillmentType: 'POD',
      status: 'ACTIVE',
    } as const
    const pagination = { page: 1, limit: 20, total: 1 }
    const inactive = { ...vendor, status: 'INACTIVE' as const }
    vi.mocked(listVendors).mockResolvedValue({ items: [vendor], pagination })
    vi.mocked(updateVendor).mockImplementationOnce(async () => {
      vi.mocked(listVendors).mockResolvedValue({ items: [inactive], pagination })
      return inactive
    })
    render(
      <MemoryRouter>
        <AppProviders>
          <VendorWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const status = await screen.findByRole('switch', { name: /Toggle status.*Test vendor/ })
    expect(status).toBeChecked()
    fireEvent.click(status)
    await waitFor(() => expect(status).not.toBeChecked())
    expect(updateVendor).toHaveBeenCalledWith('vendor-1', { status: 'INACTIVE' })
  })

  it('opens the integrations workflow from its URL parameter without a tab bar', async () => {
    render(
      <MemoryRouter initialEntries={['/portal/vendors?tab=integrations']}>
        <AppProviders>
          <VendorWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
  })

  it('keeps partial catalog errors visible without resending successful products', async () => {
    const onClose = vi.fn()
    const items = [
      { id: 'a', name: 'Tee' },
      { id: 'b', name: 'Hoodie' },
    ]
    vi.mocked(fetchMangoteeCatalog).mockResolvedValue({
      items,
      pagination: { page: 1, limit: 10, total: 2 },
    })
    vi.mocked(importMangoteeCatalogProducts).mockResolvedValue({
      total: 2,
      created: 1,
      createdProducts: 1,
      updatedProducts: 0,
      createdCostCenters: 2,
      updatedCostCenters: 0,
      failed: ['Hoodie unavailable'],
    })
    render(
      <AppProviders>
        <MangoteeCatalogSyncModal open vendorId="mango" onClose={onClose} />
      </AppProviders>,
    )
    fireEvent.click(await screen.findByText('Select all products on this page'))
    fireEvent.click(screen.getByRole('button', { name: /Sync 2 selected products/ }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Hoodie unavailable')
    expect(alert).toHaveTextContent('Synced 1 products and 2 variants')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Sync 0 selected products/ })).toBeDisabled()
  }, 15000)

  it.each([
    ['BurgerPrints', fetchBurgerprintsCatalog, importBurgerprintsCatalogProducts],
    ['TwinklPrint', fetchTwinklprintCatalog, importTwinklprintCatalogProducts],
  ] as const)(
    'imports selected products from the %s catalog',
    async (provider, fetchCatalog, importProducts) => {
      const code = provider.toUpperCase()
      const vendorId = provider.toLowerCase() + '-1'
      setPermissions(['VENDORS:WRITE'])
      setGlobalPermissions(['VENDORS:WRITE'])
      vi.mocked(listVendors).mockResolvedValue({
        items: [
          {
            id: vendorId,
            code: code,
            name: provider,
            providerKey: code,
            fulfillmentType: 'POD',
            status: 'ACTIVE',
          },
        ],
        pagination: { page: 1, limit: 100, total: 1 },
      })
      const tee = { id: 'base-1', name: 'Gildan Tee', sku: 'USG5000' }
      vi.mocked(fetchCatalog).mockResolvedValue({
        items: [tee, { id: 'base-2', name: 'Classic Hoodie' }],
        pagination: { page: 1, limit: 20, total: 2 },
      })
      vi.mocked(importProducts).mockResolvedValue({
        total: 1,
        created: 1,
        createdProducts: 1,
        updatedProducts: 0,
        createdCostCenters: 1,
        updatedCostCenters: 0,
        failed: [],
      })

      render(
        <MemoryRouter initialEntries={['/portal/vendors?tab=products']}>
          <AppProviders>
            <VendorWorkspacePage />
          </AppProviders>
        </MemoryRouter>,
      )

      fireEvent.mouseDown(screen.getAllByRole('combobox')[0])
      fireEvent.click(await screen.findByText(code + ' — ' + provider))
      fireEvent.click(await screen.findByRole('button', { name: 'Sync ' + provider + ' Catalog' }))

      const modal = await screen.findByRole('dialog')
      expect(modal).toHaveTextContent('Sync ' + provider + ' Catalog')
      const dialog = within(modal)
      const importButton = dialog.getByRole('button', { name: 'Import selected products' })
      expect(importButton).toBeDisabled()
      const productOption = await dialog.findByRole('checkbox', { name: /Gildan Tee/ })
      expect(fetchCatalog).toHaveBeenCalledWith(vendorId, 1, '')
      fireEvent.click(productOption)
      fireEvent.click(importButton)

      await waitFor(() => expect(importProducts).toHaveBeenCalledWith(vendorId, [tee]))
    },
  )

  it('uses the shared permission helper so Admin keeps Vendor write actions', () => {
    expect(vendorWorkspaceSource).toContain(
      "import { hasAnyPermission, useActionAccess } from '@/shared/auth/permissions'",
    )
    expect(vendorWorkspaceSource).toContain(
      "hasAnyPermission(['VENDORS:WRITE'], { globalOnly: true })",
    )
  })

  it('renders cost centers inline as expandable product rows instead of a workspace drawer', () => {
    expect(vendorWorkspaceSource).not.toContain('VendorWorkspaceCostCenterDrawer')
    expect(productsTabSource).toContain('VendorProductCostCentersPanel')
    expect(productsTabSource).toContain('expandedRowRender')
  })

  it('loads product-type groups only when the active workflow needs them', () => {
    expect(vendorWorkspaceSource).not.toContain('summaryVendors')
    expect(vendorWorkspaceSource).toContain(
      "importTarget?.kind === 'product' || tab === 'migration' || tab === 'products'",
    )
    expect(vendorWorkspaceSource).toContain("can('PRODUCT_GROUPS:LIST', true)")
    expect(vendorWorkspaceSource).toContain('listProductTypeGroups({ page: 1, limit: 100 })')
  })

  it('fits both vendor tables within the workspace viewport', () => {
    expect(productsTabSource).toContain('fillViewport')
    expect(vendorsTabSource).toContain('fillViewport')
  })
})
