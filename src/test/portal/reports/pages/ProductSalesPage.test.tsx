import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { ProductSalesPage } from '@/features/portal/reports/pages/ProductSalesPage'
import { listProductSales } from '@/features/portal/reports/api/reportApi'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { TimeZoneSwitch } from '@/shared/theme/TimeZoneSwitch'
import { DEFAULT_REPORT_TIMEZONE, useReportTimeZone } from '@/shared/theme/useReportTimeZone'

vi.mock('@/features/portal/reports/api/reportApi', () => ({ listProductSales: vi.fn() }))

afterEach(() => {
  cleanup()
  queryClient.clear()
  useReportTimeZone.getState().setTimeZone(DEFAULT_REPORT_TIMEZONE)
  vi.useRealTimers()
})

it('reloads Product Sales in the selected time zone at a month boundary', async () => {
  await i18n.changeLanguage('en')
  vi.setSystemTime(new Date('2026-11-30T18:00:00.000Z'))
  vi.mocked(listProductSales).mockResolvedValue([])
  render(
    <MemoryRouter>
      <AppProviders>
        <TimeZoneSwitch />
        <ProductSalesPage />
      </AppProviders>
    </MemoryRouter>,
  )
  await waitFor(() =>
    expect(listProductSales).toHaveBeenLastCalledWith(
      { dateFrom: '2026-11-30T17:00:00.000Z', dateTo: '2026-12-31T16:59:59.999Z' },
      'Asia/Ho_Chi_Minh',
      expect.any(AbortSignal),
    ),
  )
  fireEvent.click(screen.getByRole('button', { name: /switch to US Pacific/ }))
  await waitFor(() =>
    expect(listProductSales).toHaveBeenLastCalledWith(
      { dateFrom: '2026-11-01T07:00:00.000Z', dateTo: '2026-12-01T07:59:59.999Z' },
      'America/Los_Angeles',
      expect.any(AbortSignal),
    ),
  )
})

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

it('combines the vendor breakdown with product type and color', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(listProductSales).mockResolvedValue([
    {
      type: 'Tee',
      size: 'M',
      color: 'Blue',
      units: 7,
      unknownQuantityLines: 0,
      vendorBreakdown: [
        { vendorId: 'vendor-a', vendorName: 'Vendor A', units: 3, unknownQuantityLines: 0 },
        { vendorId: 'vendor-b', vendorName: 'Vendor B', units: 4, unknownQuantityLines: 0 },
      ],
    },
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
  await choose('Product type', 'Tee')
  expect(screen.getByText('Total units sold · 11')).toBeInTheDocument()
  await choose('Color', 'Blue')
  expect(screen.getByText('Total units sold · 7')).toBeInTheDocument()
  await choose('Vendor', 'Vendor A')
  expect(screen.getByText('Total units sold · 3')).toBeInTheDocument()
})

it('returns to the first ten results when changing a filter from page two', async () => {
  await i18n.changeLanguage('en')
  vi.mocked(listProductSales).mockResolvedValue(
    Array.from({ length: 11 }, (_, index) => ({
      type: index === 0 ? 'Mug' : 'Tee',
      size: `Size ${index + 1}`,
      color: 'Blue',
      units: 1,
      unknownQuantityLines: 0,
    })),
  )
  render(
    <MemoryRouter>
      <AppProviders>
        <ProductSalesPage />
      </AppProviders>
    </MemoryRouter>,
  )

  expect(await screen.findByText('Size 10')).toBeVisible()
  expect(screen.queryByText('Size 11')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('common.pagination.lastPage') }))
  expect(await screen.findByText('Size 11')).toBeVisible()

  await choose('Product type', 'Mug')
  expect(await screen.findByRole('cell', { name: 'Size 1' })).toBeVisible()
})
