import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  getVendorProduct,
  listVendorCostCenters,
  syncVendorProduct,
} from '@/features/portal/vendors/api/vendorApi'
import { VendorProductCostCentersPage } from '@/features/portal/vendors/pages/VendorProductCostCentersPage'
import { setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'

vi.mock('@/features/portal/vendors/api/vendorApi', () => ({
  getVendorProduct: vi.fn(),
  listVendorCostCenters: vi.fn(),
  syncVendorProduct: vi.fn(),
}))

vi.mock('@/features/portal/vendors/pages/VendorCostCenterEditorModal', () => ({
  VendorCostCenterEditorModal: () => null,
}))

const product = {
  id: 'product-1',
  code: 'TEE',
  name: 'Tee',
  vendor: null,
  productTypeGroup: null,
  externalProductId: null,
  imageUrl: null,
  productUrl: null,
  designTemplateUrl: null,
  minProductionDays: null,
  maxProductionDays: null,
  costCenterCount: 1,
  status: 'ACTIVE',
} as never

const costCenter = {
  id: 'cost-center-1',
  vendorProductId: 'product-1',
  code: 'TEE-XL',
  name: 'Tee XL',
  sku: 'TEE-XL',
  status: 'ACTIVE',
  baseCostAmount: 1750,
  currency: 'USD',
} as never

function renderPage(productId = 'product-1', refreshSlot: HTMLDivElement | null = null) {
  return render(
    <MemoryRouter initialEntries={[`/portal/vendors/products/${productId}/cost-centers`]}>
      <AppProviders>
        <WorkspaceRefreshContext.Provider value={refreshSlot}>
          <Routes>
            <Route
              path="/portal/vendors/products/:productId/cost-centers"
              element={<VendorProductCostCentersPage />}
            />
          </Routes>
        </WorkspaceRefreshContext.Provider>
      </AppProviders>
    </MemoryRouter>,
  )
}

function tableColumnStyles() {
  const table = screen.getAllByRole('table')[0]
  return Array.from(table.querySelectorAll('col')).map((column) => column.getAttribute('style'))
}

describe('VendorProductCostCentersPage table layout', () => {
  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    setPermissions(['VENDORS:READ'])
    setGlobalPermissions(['VENDORS:READ'])
    vi.mocked(getVendorProduct).mockResolvedValue(product)
  })

  it('opts into each paid TwinklPrint print surcharge independently', async () => {
    setPermissions(['VENDORS:READ', 'VENDORS:WRITE'])
    setGlobalPermissions(['VENDORS:READ', 'VENDORS:WRITE'])
    vi.mocked(getVendorProduct).mockResolvedValue({
      id: 'product-1',
      vendor: { providerKey: 'TWINKLPRINT' },
    } as never)
    vi.mocked(listVendorCostCenters).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 10, total: 0 },
    })
    vi.mocked(syncVendorProduct).mockResolvedValue({
      matched: 1,
      updated: 1,
      total: 1,
      missing: [],
    })
    renderPage()
    const paid = await screen.findByRole('checkbox', { name: /paid Second Side/ })
    const sleeve = screen.getByRole('checkbox', { name: /paid Sleeve Area/ })
    expect(paid).not.toBeChecked()
    expect(sleeve).not.toBeChecked()
    fireEvent.click(sleeve)
    fireEvent.click(screen.getByRole('button', { name: /Sync vendor prices/ }))
    await waitFor(() =>
      expect(syncVendorProduct).toHaveBeenCalledWith('product-1', {
        usePaidSecondSide: false,
        usePaidSleeveArea: true,
      }),
    )
  })

  it('shows BeeFul stock independently of price and local status', async () => {
    setGlobalPermissions(['VENDORS:READ', 'VENDORS:WRITE'])
    setPermissions(['VENDORS:READ', 'VENDORS:WRITE'])
    vi.mocked(getVendorProduct).mockResolvedValue(
      Object.assign({}, product, { vendor: { code: 'BEEFUL' } }),
    )
    vi.mocked(listVendorCostCenters).mockResolvedValue({
      items: [
        Object.assign({}, costCenter, { stock: 0, priceMissing: true, baseCostAmount: 0 }),
        Object.assign({}, costCenter, { id: 'cost-2', stock: 43 }),
      ],
      pagination: { limit: 10, page: 1, total: 2 },
    })
    renderPage()
    expect(await screen.findByText('Missing price')).toBeVisible()
    expect(screen.getByText('Out of stock')).toBeVisible()
    expect(screen.getByText('43')).toBeVisible()
    expect(screen.getByText('Sync SKUs and stock')).toBeVisible()
    expect(screen.queryByText('$0.00')).toBeNull()
    fireEvent.click(screen.getByText('Check stock'))
    await waitFor(() =>
      expect(listVendorCostCenters).toHaveBeenCalledWith(
        'product-1',
        expect.objectContaining({ freshStock: true }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('keeps the same column geometry when the list is empty or populated', async () => {
    vi.mocked(listVendorCostCenters).mockResolvedValue({
      items: [],
      pagination: { limit: 10, page: 1, total: 0 },
    })
    const emptyView = renderPage()
    await waitFor(() =>
      expect(screen.getByText('No data', { selector: '.ant-empty-description' })).toBeVisible(),
    )
    const emptyColumns = tableColumnStyles()
    expect(emptyColumns[0]).toBe('width: 4%;')
    emptyView.unmount()
    queryClient.clear()

    vi.mocked(listVendorCostCenters).mockResolvedValue({
      items: [costCenter],
      pagination: { limit: 10, page: 1, total: 1 },
    })
    renderPage('product-2')
    await waitFor(() => expect(listVendorCostCenters).toHaveBeenCalledTimes(2))
    expect(listVendorCostCenters).toHaveBeenLastCalledWith(
      'product-2',
      expect.objectContaining({ page: 1 }),
      expect.any(AbortSignal),
    )
    expect((await screen.findAllByText('TEE-XL')).length).toBeGreaterThan(0)

    expect(tableColumnStyles()).toEqual(emptyColumns)
  })

  it('loads the last page by the full count and refreshes that page from the header', async () => {
    vi.mocked(listVendorCostCenters).mockImplementation(async (_, params) => ({
      items: [costCenter],
      pagination: { limit: params?.limit ?? 10, page: params?.page ?? 1, total: 3258 },
    }))

    const refreshSlot = document.createElement('div')
    renderPage('product-1', refreshSlot)
    const lastPage = await screen.findByRole('button', {
      name: i18n.t('common.pagination.lastPage'),
    })
    await waitFor(() => expect(lastPage).toBeEnabled())
    fireEvent.click(lastPage)

    const lastPageParams = { page: 326, limit: 10, q: undefined }
    await waitFor(() =>
      expect(listVendorCostCenters).toHaveBeenLastCalledWith(
        'product-1',
        lastPageParams,
        expect.any(AbortSignal),
      ),
    )
    await screen.findAllByText('TEE-XL')
    const callsBeforeRefresh = vi.mocked(listVendorCostCenters).mock.calls.length
    fireEvent.click(within(refreshSlot).getByRole('button', { name: i18n.t('shell.refresh') }))
    await waitFor(() => expect(listVendorCostCenters).toHaveBeenCalledTimes(callsBeforeRefresh + 1))
    expect(listVendorCostCenters).toHaveBeenLastCalledWith(
      'product-1',
      lastPageParams,
      expect.any(AbortSignal),
    )
  })
})
