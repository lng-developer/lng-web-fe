import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import * as mappingApi from '@/features/portal/mapping/api/mappingApi'
import type { OrderWorkbenchItem, OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { FulfillmentInlineEditor } from '@/features/portal/orders/pages/FulfillmentInlineEditor'
import i18n from '@/shared/i18n/i18n'

vi.mock('@/features/portal/mapping/api/mappingApi', async (original) => ({
  ...(await original<typeof mappingApi>()),
  searchMappingProducts: vi.fn().mockResolvedValue({
    items: [{ id: 'product', name: 'Napkin', vendor: { id: 'vendor', name: 'LNG' } }],
    pagination: { total: 1, page: 1, limit: 20 },
  }),
  getMappingVendorProductOptions: vi.fn().mockResolvedValue({
    dimensions: { hasSize: true, hasColor: true },
    options: { sizes: ['4in'], colors: ['White'] },
    candidates: [],
    allCandidates: [
      { id: 'variant', size: '4in', color: 'White', baseCostAmount: 500, currency: 'USD' },
    ],
  }),
  selectFulfillmentCandidate: vi.fn().mockResolvedValue({}),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it.each(['SENT_TO_VENDOR', 'TRACKING_PENDING', 'SHIPPED', 'DELIVERED'])(
  'shows the saved mapping without requesting catalog options for %s',
  (status) => {
    render(
      <AppProviders>
        <QueryClientProvider client={new QueryClient()}>
          <FulfillmentInlineEditor
            canWrite
            item={
              {
                item: { id: 'item', status },
                mapping: { vendorProduct: { id: 'deleted-product', name: 'Archived product' } },
              } as OrderWorkbenchItem
            }
          />
        </QueryClientProvider>
      </AppProviders>,
    )

    expect(screen.getByText('Archived product')).toBeVisible()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(mappingApi.getMappingVendorProductOptions).not.toHaveBeenCalled()
  },
)

it('shows the saved cost center without duplicating the total price', async () => {
  await i18n.changeLanguage('en')
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor
          canWrite
          item={
            {
              item: { id: 'item', status: 'SENT_TO_VENDOR' },
              mapping: {
                vendor: { code: 'BURGERPRINTS' },
                vendorCostCenter: { sku: 'SKU-ASPEN' },
              },
              pricing: {
                baseCostAmount: 1460,
                totalCostAmount: 2513,
                vendorShipping: { amount: 753, currency: 'USD' },
              },
            } as OrderWorkbenchItem
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )

  expect(screen.getByText('SKU-ASPEN')).toBeVisible()
  expect(screen.queryByText(/Items \$14\.60/)).not.toBeInTheDocument()
  expect(mappingApi.getMappingVendorProductOptions).not.toHaveBeenCalled()
})

it('offers Apply only for a fulfillment selection different from the saved mapping', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(mappingApi.getMappingVendorProductOptions).mockResolvedValueOnce({
    dimensions: { hasSize: true, hasColor: false },
    options: { sizes: ['8x12', '12x18'], colors: [] },
    candidates: [],
    allCandidates: [
      { id: 'saved', size: '8x12', color: null, baseCostAmount: 1825, currency: 'USD' },
      { id: 'other', size: '12x18', color: null, baseCostAmount: 2400, currency: 'USD' },
    ],
  })
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor
          canWrite
          item={
            {
              item: { id: 'item' },
              mapping: {
                vendorProduct: { id: 'product', name: 'Printed Metal Sign' },
                vendor: { id: 'vendor', name: 'LNG Group' },
                vendorCostCenter: { id: 'saved', code: '8x12', size: '8x12', color: null },
              },
            } as OrderWorkbenchItem
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )

  const apply = { name: i18n.t('orders.actions.apply') }
  expect(screen.getByText('Printed Metal Sign · LNG Group')).toBeVisible()
  expect(mappingApi.getMappingVendorProductOptions).not.toHaveBeenCalled()
  const size = screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })
  fireEvent.focus(size)
  await waitFor(() => expect(mappingApi.getMappingVendorProductOptions).toHaveBeenCalledOnce())
  expect(mappingApi.searchMappingProducts).not.toHaveBeenCalled()
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })).toBeEnabled(),
  )
  expect(screen.queryByRole('button', apply)).not.toBeInTheDocument()

  fireEvent.mouseDown(size)
  fireEvent.click(await screen.findByTitle('12x18'))
  expect(await screen.findByRole('button', apply)).toBeEnabled()

  fireEvent.mouseDown(size)
  fireEvent.click(await screen.findByTitle('8x12'))
  expect(screen.queryByRole('button', apply)).not.toBeInTheDocument()
})

it('allows a keychain size to be selected without requiring a color', async () => {
  await i18n.changeLanguage('en')
  let finishSelection!: () => void
  vi.mocked(mappingApi.selectFulfillmentCandidate).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finishSelection = () => resolve({ id: 'plan-1' })
      }),
  )
  vi.mocked(mappingApi.getMappingVendorProductOptions).mockResolvedValueOnce({
    dimensions: { hasSize: true, hasColor: false },
    options: { sizes: ['1,9 in', '3,5 in'], colors: [] },
    candidates: [],
    allCandidates: [
      { id: 'small', size: '1,9 in', color: null, baseCostAmount: 65, currency: 'USD' },
      { id: 'large', size: '3,5 in', color: null, baseCostAmount: 100, currency: 'USD' },
    ],
  })
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor canWrite item={{ item: { id: 'item' } } as OrderWorkbenchItem} />
      </QueryClientProvider>
    </AppProviders>,
  )
  expect(screen.queryByText('Not applicable')).toBeNull()
  fireEvent.mouseDown(screen.getByRole('combobox', { name: i18n.t('orders.fields.product') }))
  fireEvent.click(await screen.findByText('Napkin · LNG'))
  expect(await screen.findByText('Not applicable')).toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: i18n.t('orders.fields.color') })).toBeDisabled()
  fireEvent.mouseDown(screen.getByRole('combobox', { name: i18n.t('orders.fields.size') }))
  const option = await screen.findByTitle('3,5 in')
  fireEvent.click(option)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('orders.actions.apply') }))
  await waitFor(() =>
    expect(mappingApi.selectFulfillmentCandidate).toHaveBeenCalledWith('item', {
      vendorProductId: 'product',
      vendorCostCenterId: 'large',
    }),
  )
  const applying = await screen.findByText(i18n.t('mapping.feedback.candidateApplying'))
  expect(applying.closest('button')).toBeDisabled()
  expect(screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })).toBeDisabled()
  expect(screen.queryByText(i18n.t('orders.messages.fulfillmentUpdated'))).not.toBeInTheDocument()

  finishSelection()
  expect(await screen.findByText(i18n.t('orders.messages.fulfillmentUpdated'))).toBeInTheDocument()
})

it('shows MangoTee lines for distinct sizes and applies the selected line SKU', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(mappingApi.getMappingVendorProductOptions).mockResolvedValueOnce({
    dimensions: { hasSize: true, hasColor: true },
    options: { sizes: ['5,0 INCH', '5 INCHES'], colors: ['DEFAULT'] },
    candidates: [],
    allCandidates: [
      {
        id: 'orm1',
        sku: 'ACSO2MT4',
        size: '5,0 INCH',
        color: 'DEFAULT',
        productionLine: 'ORM1',
      },
      {
        id: 'alpha',
        sku: 'CTS-AC-0008',
        size: '5 INCHES',
        color: 'DEFAULT',
        productionLine: 'ALPHA',
      },
    ],
  })
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor
          canWrite
          item={
            {
              item: { id: 'item' },
              mapping: {
                vendorProduct: { id: 'product', name: 'Acrylic Ornament' },
                vendor: { id: 'vendor', name: 'MangoTee' },
                vendorCostCenter: {
                  id: 'orm1',
                  sku: 'ACSO2MT4',
                  productionLine: 'ORM1',
                  size: '5,0 INCH',
                  color: 'DEFAULT',
                },
              },
            } as OrderWorkbenchItem
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )

  const size = screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })
  expect(screen.getByText('ACSO2MT4 · ORM1')).toBeVisible()
  expect(mappingApi.getMappingVendorProductOptions).not.toHaveBeenCalled()
  fireEvent.focus(size)
  await waitFor(() => expect(mappingApi.getMappingVendorProductOptions).toHaveBeenCalledOnce())
  fireEvent.mouseDown(size)
  fireEvent.click(await screen.findByTitle('5 INCHES · ALPHA'))
  expect(await screen.findByText('CTS-AC-0008 · ALPHA')).toBeVisible()
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('orders.actions.apply') }))
  await waitFor(() =>
    expect(mappingApi.selectFulfillmentCandidate).toHaveBeenCalledWith('item', {
      vendorProductId: 'product',
      vendorCostCenterId: 'alpha',
    }),
  )
})

it('does not offer the previous product variant while the next product is loading', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(mappingApi.searchMappingProducts).mockResolvedValueOnce({
    items: [{ id: 'next', name: 'Towel', vendor: { id: 'vendor2', name: 'Other' } }],
    pagination: { total: 1, page: 1, limit: 20 },
  })
  vi.mocked(mappingApi.getMappingVendorProductOptions).mockImplementationOnce(
    () => new Promise(() => {}),
  )
  const client = new QueryClient()
  client.setQueryData(['portal', 'mapping', 'manual-options', 'old', undefined, undefined], {
    dimensions: { hasSize: false, hasColor: false },
    options: { sizes: [], colors: [] },
    candidates: [{ id: 'old-variant', baseCostAmount: 500 }],
  })
  render(
    <AppProviders>
      <QueryClientProvider client={client}>
        <FulfillmentInlineEditor
          canWrite
          item={
            {
              item: { id: 'item' },
              mapping: {
                vendorProduct: { id: 'old', name: 'Old' },
                vendor: { id: 'vendor', name: 'LNG' },
              },
            } as OrderWorkbenchItem
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )
  fireEvent.mouseDown(screen.getByRole('combobox', { name: i18n.t('orders.fields.product') }))
  fireEvent.click(await screen.findByText('Towel · Other'))
  expect(screen.queryByRole('button', { name: i18n.t('orders.actions.apply') })).toBeNull()
})

it('selects a product without selecting vendor first and saves its only variant', async () => {
  await i18n.changeLanguage('en')
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor canWrite item={{ item: { id: 'item' } } as OrderWorkbenchItem} />
      </QueryClientProvider>
    </AppProviders>,
  )
  const product = screen.getByRole('combobox', { name: i18n.t('orders.fields.product') })
  expect(product).not.toBeDisabled()
  expect(screen.queryByRole('combobox', { name: i18n.t('orders.fields.vendor') })).toBeNull()
  fireEvent.mouseDown(product)
  fireEvent.click(await screen.findByText('Napkin · LNG'))
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('orders.actions.apply') }))
  await waitFor(() =>
    expect(mappingApi.selectFulfillmentCandidate).toHaveBeenCalledWith('item', {
      vendorProductId: 'product',
      vendorCostCenterId: 'variant',
    }),
  )
})

it('supports searching within product, size, and color dropdowns', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(mappingApi.getMappingVendorProductOptions).mockResolvedValueOnce({
    dimensions: { hasSize: true, hasColor: true },
    options: {
      sizes: ['Small 4in', 'Medium 6in', 'Large 8in'],
      colors: ['Pink', 'White', 'Black'],
    },
    candidates: [],
    allCandidates: [
      { id: 'v1', size: 'Small 4in', color: 'Pink', baseCostAmount: 500, currency: 'USD' },
      { id: 'v2', size: 'Medium 6in', color: 'White', baseCostAmount: 600, currency: 'USD' },
      { id: 'v3', size: 'Large 8in', color: 'Black', baseCostAmount: 700, currency: 'USD' },
    ],
  })
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor
          canWrite
          item={
            {
              item: { id: 'item' },
              mapping: {
                vendorProduct: { id: 'p1', name: 'Product 1' },
                vendor: { id: 'v1', name: 'Vendor 1' },
              },
            } as OrderWorkbenchItem
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )

  const productSelect = screen.getByRole('combobox', { name: i18n.t('orders.fields.product') })
  const sizeSelect = screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })
  const colorSelect = screen.getByRole('combobox', { name: i18n.t('orders.fields.color') })

  fireEvent.focus(sizeSelect)
  await waitFor(() => {
    expect(sizeSelect).not.toBeDisabled()
  })

  expect(productSelect).not.toHaveAttribute('readonly')
  expect(sizeSelect).not.toHaveAttribute('readonly')
  expect(colorSelect).not.toHaveAttribute('readonly')

  fireEvent.mouseDown(sizeSelect)
  expect(await screen.findByTitle('Small 4in')).toBeInTheDocument()
  expect(screen.getByTitle('Large 8in')).toBeInTheDocument()

  fireEvent.change(sizeSelect, { target: { value: 'Large' } })
  expect(await screen.findByTitle('Large 8in')).toBeInTheDocument()
  expect(screen.queryByTitle('Small 4in')).toBeNull()
})

it('compares BurgerPrints candidates by item and measured shipping cost', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(mappingApi.getMappingVendorProductOptions).mockResolvedValueOnce({
    dimensions: { hasSize: false, hasColor: false },
    options: { sizes: [], colors: [] },
    candidates: [
      {
        id: 'unverified',
        sku: 'SKU-UNVERIFIED',
        baseCostAmount: 900,
        standardShipping: null,
      },
      {
        id: 'oak',
        sku: 'SKU-OAK',
        baseCostAmount: 700,
        standardShipping: { economyAmount: 900, additionalAmount: 300 },
      },
      {
        id: 'spire',
        sku: 'SKU-SPIRE',
        facilityName: 'Spire',
        baseCostAmount: 100,
        standardShipping: null,
      },
      {
        id: 'aspen',
        sku: 'SKU-ASPEN',
        facilityName: 'Aspen',
        printMethod: 'DTF',
        baseCostAmount: 730,
        standardShipping: { economyAmount: 554, additionalAmount: 199 },
      },
    ],
  })
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor
          canWrite
          item={
            {
              item: { id: 'item', quantity: 2 },
              mapping: {
                vendorProduct: { id: 'product' },
                vendorCostCenter: { id: 'aspen' },
              },
            } as OrderWorkbenchItem
          }
          order={
            {
              orderedAt: '2026-12-05T00:00:00.000Z',
              shippingAddress: { countryCode: 'US' },
              shippingService: { level: 'Standard' },
            } as OrderWorkbenchRow['order']
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )

  await screen.findByRole('combobox', { name: i18n.t('orders.fields.costCenter') })
  expect(
    screen.queryByText(/Item \$14\.60 \+ shipping \$7\.53 = \$22\.13 est\./),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: i18n.t('orders.actions.apply') }),
  ).not.toBeInTheDocument()
  fireEvent.mouseDown(
    await screen.findByRole('combobox', { name: i18n.t('orders.fields.costCenter') }),
  )
  expect(await screen.findByText(/^Aspen.*DTF.*14.60.*7.53.*22.13.*SKU-ASPEN$/)).toBeInTheDocument()
  const aspen = screen.getByText(/^Aspen.*SKU-ASPEN$/)
  const oak = screen.getByText(/Ship.*SKU-OAK$/i)
  const spire = screen.getByText(/Spire.*Items \$2\.00.*Shipping rate unavailable.*SKU-SPIRE$/)
  const unverified = screen.getByText(/Items \$18\.00.*Shipping rate unavailable.*SKU-UNVERIFIED$/)
  expect(aspen.compareDocumentPosition(oak) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(oak.compareDocumentPosition(spire) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(spire.compareDocumentPosition(unverified) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(mappingApi.getMappingVendorProductOptions).toHaveBeenCalledWith('product', {
    orderedAt: '2026-12-05T00:00:00.000Z',
    countryCode: 'US',
    shippingService: 'Standard',
  })
})

it('loads BurgerPrints dimensions first and quotes only the chosen combination', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(mappingApi.searchMappingProducts).mockResolvedValueOnce({
    items: [
      {
        id: 'bp-product',
        name: 'Sweatshirt',
        vendor: { id: 'bp', code: 'BURGERPRINTS', name: 'BurgerPrints' },
      },
    ],
    pagination: { total: 1, page: 1, limit: 20 },
  })
  let resolveQuote!: (value: mappingApi.MappingVendorProductOptions) => void
  const quote = new Promise<mappingApi.MappingVendorProductOptions>((resolve) => {
    resolveQuote = resolve
  })
  vi.mocked(mappingApi.getMappingVendorProductOptions)
    .mockResolvedValueOnce({
      dimensions: { hasSize: true, hasColor: true },
      options: { sizes: ['L', 'M'], colors: ['Black', 'Military Green'] },
      combinations: [
        { size: 'M', color: 'Military Green' },
        { size: 'L', color: 'Black' },
      ],
      candidates: [],
    })
    .mockReturnValueOnce(quote)
  render(
    <AppProviders>
      <QueryClientProvider client={new QueryClient()}>
        <FulfillmentInlineEditor
          canWrite
          item={{ item: { id: 'item' } } as OrderWorkbenchItem}
          order={
            {
              orderedAt: '2026-12-11T22:36:32.000Z',
              shippingAddress: { countryCode: 'US' },
              shippingService: { name: 'Standard' },
            } as OrderWorkbenchRow['order']
          }
        />
      </QueryClientProvider>
    </AppProviders>,
  )

  fireEvent.mouseDown(screen.getByRole('combobox', { name: i18n.t('orders.fields.product') }))
  fireEvent.click(await screen.findByText('Sweatshirt · BurgerPrints'))
  const size = screen.getByRole('combobox', { name: i18n.t('orders.fields.size') })
  const color = screen.getByRole('combobox', { name: i18n.t('orders.fields.color') })
  await waitFor(() => expect(size).toBeEnabled())
  expect(mappingApi.getMappingVendorProductOptions).toHaveBeenCalledTimes(1)
  expect(mappingApi.getMappingVendorProductOptions).toHaveBeenNthCalledWith(1, 'bp-product', {
    scope: 'dimensions',
  })
  fireEvent.mouseDown(size)
  fireEvent.click(await screen.findByTitle('M'))
  expect(mappingApi.getMappingVendorProductOptions).toHaveBeenCalledTimes(1)
  fireEvent.mouseDown(color)
  fireEvent.click(await screen.findByTitle('Military Green'))
  await waitFor(() => expect(mappingApi.getMappingVendorProductOptions).toHaveBeenCalledTimes(2))
  expect(mappingApi.getMappingVendorProductOptions).toHaveBeenNthCalledWith(2, 'bp-product', {
    scope: 'selection',
    size: 'M',
    color: 'Military Green',
    orderedAt: '2026-12-11T22:36:32.000Z',
    countryCode: 'US',
    shippingService: 'Standard',
  })
  expect(size).toBeEnabled()
  expect(color).toBeEnabled()
  expect(screen.getByRole('combobox', { name: i18n.t('orders.fields.costCenter') })).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument()
  resolveQuote({
    dimensions: { hasSize: true, hasColor: true },
    options: { sizes: ['M'], colors: ['Military Green'] },
    candidates: [{ id: 'bp-variant', size: 'M', color: 'Military Green', sku: 'BP-M-MG' }],
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Apply' }))
  await waitFor(() =>
    expect(mappingApi.selectFulfillmentCandidate).toHaveBeenCalledWith('item', {
      vendorProductId: 'bp-product',
      vendorCostCenterId: 'bp-variant',
    }),
  )
})
