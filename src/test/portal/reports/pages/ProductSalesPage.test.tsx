import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { ProductSalesPage } from '@/features/portal/reports/pages/ProductSalesPage'
import { listProductSales } from '@/features/portal/reports/api/reportApi'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/reports/api/reportApi', () => ({ listProductSales: vi.fn() }))

afterEach(() => {
  cleanup()
  queryClient.clear()
})

it('updates the total when type and color are combined', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(listProductSales).mockResolvedValue([
    { type: 'Tee', size: 'M', color: 'Blue', units: 7, unknownQuantityLines: 0 },
    { type: 'Tee', size: 'L', color: 'Black', units: 4, unknownQuantityLines: 0 },
    { type: 'Mug', size: null, color: 'Blue', units: 2, unknownQuantityLines: 0 },
  ])
  render(
    <MemoryRouter>
      <AppProviders>
        <ProductSalesPage />
      </AppProviders>
    </MemoryRouter>,
  )
  expect(await screen.findByText('Total units sold · 13')).toBeInTheDocument()
  async function choose(label: string, value: string) {
    const input = screen.getByRole('combobox', { name: label })
    fireEvent.mouseDown(input)
    await waitFor(() =>
      expect(
        document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)'),
      ).toBeTruthy(),
    )
    const options = Array.from(
      document.querySelectorAll(
        '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option-content',
      ),
    )
    const option = options.find((node) => node.textContent === value)
    expect(option).toBeDefined()
    fireEvent.click(option!)
    fireEvent.keyDown(input, { key: 'Escape', keyCode: 27 })
  }
  await choose('Product type', 'Tee')
  expect(screen.getByText('Total units sold · 11')).toBeInTheDocument()
  await choose('Color', 'Blue')
  expect(screen.getByText('Total units sold · 7')).toBeInTheDocument()
})
