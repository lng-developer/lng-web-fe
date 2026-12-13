import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { BeefulCatalogSyncModal } from '@/features/portal/vendors/components/BeefulCatalogSyncModal'
import { importBeefulCatalogProducts } from '@/features/portal/vendors/api/vendorApi'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/vendors/api/vendorApi', () => ({
  fetchBeefulProducts: vi.fn().mockResolvedValue({
    items: [
      { id: '1717', name: 'Tee', inStock: 9, total: 10 },
      { id: '18500', name: 'Hoodie', inStock: 0, total: 2 },
    ],
  }),
  importBeefulCatalogProducts: vi.fn().mockResolvedValue({
    createdProducts: 1,
    updatedProducts: 0,
    createdCostCenters: 10,
    updatedCostCenters: 0,
    failed: [],
  }),
}))

afterEach(() => {
  cleanup()
  queryClient.clear()
})

it('shows BeeFul availability, explains missing prices and submits only selected styles', async () => {
  await i18n.changeLanguage('en')
  const close = vi.fn()
  render(
    <MemoryRouter>
      <AppProviders>
        <BeefulCatalogSyncModal vendorId="bee" onClose={close} />
      </AppProviders>
    </MemoryRouter>,
  )
  expect(await screen.findByText('9 / 10')).toBeVisible()
  expect(screen.getByText(/enter a price/i)).toBeVisible()
  expect(screen.getByRole('button', { name: 'Sync selected (0)' })).toBeDisabled()
  fireEvent.click(screen.getAllByRole('checkbox')[1])
  fireEvent.click(screen.getByRole('button', { name: 'Sync selected (1)' }))
  await waitFor(() => expect(importBeefulCatalogProducts).toHaveBeenCalledWith('bee', ['1717']))
  await waitFor(() => expect(close).toHaveBeenCalled())
})
