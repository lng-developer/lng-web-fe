import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { MangoteeCatalogSyncModal } from '@/features/portal/vendors/components/MangoteeCatalogSyncModal'
import { MerchizeCatalogSyncModal } from '@/features/portal/vendors/components/MerchizeCatalogSyncModal'
import { PrintwayCatalogSyncModal } from '@/features/portal/vendors/components/PrintwayCatalogSyncModal'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/vendors/api/vendorApi', () => ({
  fetchMangoteeCatalog: async () => ({
    items: [{ id: 'tee', name: 'Tee' }],
    pagination: { total: 1 },
  }),
  fetchMerchizeCatalog: async () => ({
    items: [{ sku: 'M', title: 'Tee' }],
    pagination: { total: 1 },
  }),
  fetchPrintwayCatalog: async () => ({
    items: [{ code: 'P', product_name: 'Tee' }],
    pagination: { total: 1 },
  }),
}))

afterEach(() => {
  cleanup()
  queryClient.clear()
})

it.each([
  ['MangoTee', MangoteeCatalogSyncModal],
  ['Merchize', MerchizeCatalogSyncModal],
  ['Printway', PrintwayCatalogSyncModal],
] as const)('counts a checkbox click once in %s', async (_, Catalog) => {
  await i18n.changeLanguage('en')
  render(
    <MemoryRouter>
      <AppProviders>
        <Catalog open vendorId="vendor" onClose={vi.fn()} />
      </AppProviders>
    </MemoryRouter>,
  )
  const product = await screen.findByText('Tee')
  const checkbox = screen.getAllByRole('checkbox').at(-1)!
  fireEvent.click(checkbox)
  expect(checkbox).toBeChecked()
  expect(screen.getByRole('button', { name: /Sync 1 selected/ })).toBeEnabled()
  fireEvent.click(product)
  expect(checkbox).not.toBeChecked()
  expect(screen.getByRole('button', { name: /Sync 0 selected/ })).toBeDisabled()
})
