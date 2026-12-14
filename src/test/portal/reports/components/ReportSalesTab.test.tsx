import { render, screen, within, cleanup, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { SellerDailyProfit } from '@/features/portal/reports/api/reportApi'
import { ReportProfitComparisonChart } from '@/features/portal/reports/components/ReportProfitComparisonChart'
import { ReportSalesTab } from '@/features/portal/reports/components/ReportSalesTab'
import * as salesCsv from '@/features/portal/reports/components/salesReportCsv'

const selectedDates = Array.from({ length: 62 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 6, 1 + index))
  return date.toISOString().slice(0, 10)
})

const salesProfit: NonNullable<SellerDailyProfit['salesProfit']> = {
  refundAndCancelAmount: 0,
  refundAndCancelMissing: null,
  totalCostAmount: 5000,
  profit1Amount: 4500,
  profit1MissingInputs: [],
  profit2Amount: null,
  profit2MissingInputs: ['ads', 'opcost'],
}

const sellerRows: SellerDailyProfit[] = Array.from({ length: 11 }, (_, index) => ({
  date: selectedDates[0],
  sellerEmployeeCode: `seller-${index + 1}`,
  sellerName: `Seller ${index + 1}`,
  currency: 'USD',
  itemCount: 1,
  orderCount: 1,
  revenueAmount: 10000,
  baseCostAmount: 4000,
  totalCostAmount: 5000,
  additionalFulfillmentCostAmount: 1000,
  marketplaceFeeAmount: 500,
  refundAmount: 0,
  discountAmount: 0,
  taxAmount: 0,
  grossProfitAmount: 4500,
  operatingCostAmount: 0,
  adSpendAmount: 0,
  netProfitAmount: 4500,
  netMarginBps: 4500,
  missingCostCount: 0,
  salesProfit,
}))

const provisionalRows: SellerDailyProfit[] = [
  {
    ...sellerRows[0],
    revenueAmount: 39644,
    totalCostAmount: null,
    partialCostAmount: 5000,
    costedItemCount: 1,
    missingCostCount: 1,
    adsCoverage: 'MISSING',
    operatingCostCoverage: 'RECORDED',
    salesProfit: {
      ...salesProfit,
      profit1Amount: 34144,
      profit1MissingInputs: ['cost'],
      profit2Amount: 34144,
      profit2MissingInputs: ['cost', 'ads'],
    },
  },
  {
    ...sellerRows[0],
    date: selectedDates[1],
    revenueAmount: 25500,
    totalCostAmount: null,
    partialCostAmount: 5000,
    costedItemCount: 1,
    missingCostCount: 1,
    adsCoverage: 'RECORDED',
    adSpendAmount: 5000,
    operatingCostCoverage: 'RECORDED',
    operatingCostAmount: 2500,
    salesProfit: {
      ...salesProfit,
      profit1Amount: 20000,
      profit1MissingInputs: ['cost'],
      profit2Amount: 12500,
      profit2MissingInputs: ['cost'],
    },
  },
]

describe('ReportSalesTab performance safeguards', () => {
  it('exports November totals with missing amounts set to zero and consistent profit stages', () => {
    cleanup()
    const build = vi.spyOn(salesCsv, 'buildSalesReportCsv').mockReturnValue('csv')
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              date: '2026-11-01',
              orderIds: ['order-0'],
              provisionalProfitBeforeAdsAmount: 4500,
              adsCoverage: 'RECORDED',
              adSpendAmount: 1000,
              operatingCostCoverage: 'RECORDED',
              operatingCostAmount: 200,
              operatingCostByDate: { '2026-11-01': 200, '2026-11-02': 30 },
              salesProfit: { ...salesProfit, profit2Amount: 3300, profit2MissingInputs: [] },
              salesProfitOnEmptyDates: {
                '2026-11-02': { profit2Amount: -30, profit2MissingInputs: ['ads'] },
              },
            },
            {
              ...sellerRows[1],
              date: '2026-11-01',
              orderIds: ['order-1'],
              provisionalProfitBeforeAdsAmount: 4500,
              adsCoverage: 'MISSING',
              operatingCostCoverage: 'MISSING',
              salesProfit: { ...salesProfit, profit2Amount: 4500 },
            },
          ]}
          isPending={false}
          canCompareSellers
          dates={['2026-11-01', '2026-11-02']}
          filterBar={<div role="search" aria-label="Sales filters" />}
        />
      </AppProviders>,
    )
    for (const [label, amount] of [
      ['Profit 1', '$90.00'],
      ['Profit 2', '$77.70'],
    ]) {
      const cardLabel = screen
        .getAllByText(label)
        .find((element) => element.closest('[class*="metricCard"]'))
      expect(cardLabel?.closest('[class*="metricCard"]')).toHaveTextContent(amount)
    }
    const button = screen.getByRole('button', { name: /export csv/i })
    const filters = screen.getByRole('search', { name: 'Sales filters' })
    const cards = screen.getByRole('region', { name: 'USD' })
    const detail = screen.getByRole('region', { name: 'Daily seller P&L · USD' })
    expect(screen.queryByText('Profit 3')).not.toBeInTheDocument()
    expect(cards.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(filters.parentElement?.parentElement).toContainElement(button)
    expect(button.compareDocumentPosition(detail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(button)
    expect(build).toHaveBeenCalledWith(
      'USD',
      expect.arrayContaining([
        expect.objectContaining({ label: 'Orders', amount: 2 }),
        expect.objectContaining({ label: 'Revenue', amount: 20000 }),
        expect.objectContaining({ label: 'Profit 1', amount: 9000 }),
        expect.objectContaining({ label: 'Profit 2', amount: 7770, coverage: 'Provisional' }),
        expect.objectContaining({ label: 'Operating cost', amount: 230 }),
      ]),
      expect.any(Array),
    )
    click.mockRestore()
    revoke.mockRestore()
    create.mockRestore()
    build.mockRestore()
    cleanup()
  })
  it('marks CSV totals provisional when a requested seller-day is absent', () => {
    cleanup()
    const build = vi.spyOn(salesCsv, 'buildSalesReportCsv').mockReturnValue('csv')
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      render(
        <AppProviders>
          <ReportSalesTab
            data={[
              {
                ...sellerRows[0],
                adsCoverage: 'RECORDED',
                adSpendAmount: 1000,
                operatingCostCoverage: 'RECORDED',
                profitAfterAdsAmount: 3500,
                profitAfterOperatingCostsAmount: 3500,
                salesProfit: { ...salesProfit, profit2Amount: 3500, profit2MissingInputs: [] },
              },
            ]}
            isPending={false}
            canCompareSellers={false}
            dates={selectedDates.slice(0, 2)}
          />
        </AppProviders>,
      )
      fireEvent.click(screen.getByRole('button', { name: /export csv/i }))
      expect(build).toHaveBeenCalledWith(
        'USD',
        expect.arrayContaining(
          ['Ad spend', 'Profit 2'].map((label) =>
            expect.objectContaining({ label, coverage: 'Provisional' }),
          ),
        ),
        expect.any(Array),
      )
    } finally {
      click.mockRestore()
      revoke.mockRestore()
      create.mockRestore()
      build.mockRestore()
      cleanup()
    }
  })
  it('shows partial ads without claiming complete coverage or inventing missing finance amounts', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              itemCount: 1,
              missingSnapshotCount: 1,
              adsCoverage: 'PARTIAL',
              adSpendAmount: 456,
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const card = (label: string) =>
      screen
        .getAllByText(label)
        .find((element) => element.closest('[class*="metricCard"]'))!
        .closest('[class*="metricCard"]')!
    expect(card('Ad spend')).toHaveTextContent('4.56')
    expect(card('Ad spend')).not.toHaveTextContent('0 of 1')
    expect(card('Fee')).toHaveTextContent('—')
    cleanup()
  })
  it('shows known deductions separately and does not invent missing ads or operating cost', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              marketplaceFeeAmount: 500,
              refundAmount: 200,
              discountAmount: 300,
              adsCoverage: 'MISSING',
              operatingCostCoverage: 'MISSING',
              salesProfit: { ...salesProfit, refundAndCancelAmount: 200, profit1Amount: 4000 },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const card = (label: string) =>
      screen
        .getAllByText(label)
        .find((element) => element.closest('[class*="metricCard"]'))!
        .closest('[class*="metricCard"]')!
    expect(card('Fee')).toHaveTextContent('5.00')
    expect(card('R&C')).toHaveTextContent('2.00')
    expect(card('Ad spend')).toHaveTextContent('—')
    for (const label of ['Discount', 'Operating cost']) {
      expect(
        screen.getAllByText(label).some((element) => element.closest('[class*="metricCard"]')),
      ).toBe(false)
      expect(screen.getAllByText(label).some((element) => element.closest('tr'))).toBe(true)
    }
    expect(screen.queryByText('Adjustments')).not.toBeInTheDocument()
    cleanup()
  })
  it('shows zero order metrics and confirmed profit on a day without orders', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              confirmedZeroAdsDates: [selectedDates[1]],
              operatingCostByDate: { [selectedDates[1]]: 0 },
              salesProfitOnEmptyDates: {
                [selectedDates[1]]: { profit2Amount: 0, profit2MissingInputs: [] },
              },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates.slice(0, 3)}
        />
      </AppProviders>,
    )
    const row = screen
      .getAllByText('Ad spend')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    const cells = within(row).getAllByRole('cell')
    expect(cells[3]).toHaveTextContent('$0.00')
    expect(cells[4]).toHaveTextContent('—')
    const profit = screen
      .getAllByText('Profit 2')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(profit).getAllByRole('cell')[3]).toHaveTextContent('$0.00')
    for (const label of ['Revenue', 'Fee', 'Base Cost', 'R&C', 'Discount', 'Profit 1']) {
      const metricRow = screen
        .getAllByText(label)
        .map((el) => el.closest('tr'))
        .find(Boolean)!
      expect(within(metricRow).getAllByRole('cell').at(-2)).toHaveTextContent('$0.00')
    }
    expect(within(profit).getAllByRole('cell')[4]).toHaveTextContent('—')
    cleanup()
  })
  it('shows known operating cost separately on a day with zero ads and no orders', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              operatingCostAmount: 0,
              operatingCostCoverage: 'RECORDED',
              operatingCostByDate: { [selectedDates[0]]: 0, [selectedDates[1]]: 300 },
              confirmedZeroAdsDates: [selectedDates[1]],
              salesProfitOnEmptyDates: {
                [selectedDates[1]]: { profit2Amount: -300, profit2MissingInputs: [] },
              },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates.slice(0, 2)}
        />
      </AppProviders>,
    )
    const opRow = screen
      .getAllByText('Operating cost')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(opRow).getAllByRole('cell')[3]).toHaveTextContent('$3.00')
    const profitRow = screen
      .getAllByText('Profit 2')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(profitRow).getAllByRole('cell')[3]).toHaveTextContent('-$3.00')
    cleanup()
  })
  it('orders the P&L rows and colours positive and negative values', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              adsCoverage: 'RECORDED',
              adSpendAmount: 4700,
              profitAfterAdsAmount: -200,
              operatingCostCoverage: 'RECORDED',
              operatingCostAmount: 100,
              salesProfit: { ...salesProfit, profit2Amount: -300, profit2MissingInputs: [] },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const rows = screen
      .getAllByRole('row')
      .filter((row) => within(row).queryAllByRole('cell').length)
    const labels = rows
      .slice(0, 10)
      .map((row, index) =>
        within(row).getAllByRole('cell')[index === 0 ? 1 : 0].textContent?.trim(),
      )
    expect(labels).toEqual([
      'Orders',
      'Revenue',
      'R&C',
      'Discount',
      'Fee',
      'Base Cost',
      'Profit 1',
      'Ad spend',
      'Operating cost',
      'Profit 2',
    ])
    const index = (label: string) => labels.indexOf(label)
    const negative = within(rows[index('Profit 2')]).getAllByText('-$3.00')[0]
    const revenue = within(rows[index('Revenue')]).getAllByText('$100.00')[0]
    const positive = within(rows[index('Profit 1')]).getAllByText('$45.00')[0]
    expect(negative).toHaveStyle({ color: 'var(--ant-color-error)' })
    expect(positive).toHaveStyle({ color: 'var(--ant-color-success)' })
    expect(revenue.style.color).toBe('')
    cleanup()
  })
  it('combines refunds and canceled revenue without changing the profit calculation', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              revenueAmount: 40580,
              cancelledRevenueAdjustmentAmount: 3580,
              refundAmount: 120,
              marketplaceFeeAmount: 4218,
              totalCostAmount: 8607,
              salesProfit: {
                ...salesProfit,
                refundAndCancelAmount: 3700,
                totalCostAmount: 8607,
                profit1Amount: 24055,
              },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const adjustmentRow = screen
      .getAllByText('R&C')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(adjustmentRow).getAllByRole('cell')[1]).toHaveTextContent('$37.00')
    const profitRow = screen
      .getAllByText('Profit 1')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(profitRow).getAllByRole('cell')[1]).toHaveTextContent('$240.55')
    cleanup()
  })
  it('shows known ad spend and profit 2 totals with missing days marked', () => {
    cleanup()
    const rows = [
      {
        ...sellerRows[0],
        adsCoverage: 'RECORDED',
        adSpendAmount: 23531,
        operatingCostCoverage: 'RECORDED',
        operatingCostAmount: 8928,
        salesProfit: { ...salesProfit, profit2Amount: -27959, profit2MissingInputs: [] },
      },
      {
        ...sellerRows[0],
        date: selectedDates[1],
        adsCoverage: 'RECORDED',
        adSpendAmount: 19650,
        operatingCostCoverage: 'RECORDED',
        operatingCostAmount: 9118,
        salesProfit: { ...salesProfit, profit2Amount: -24268, profit2MissingInputs: [] },
      },
      {
        ...sellerRows[0],
        date: selectedDates[2],
        adsCoverage: 'MISSING',
        adSpendAmount: 0,
        profitAfterAdsAmount: null,
      },
    ]
    render(
      <AppProviders>
        <ReportSalesTab
          data={rows}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates.slice(0, 3)}
        />
      </AppProviders>,
    )
    const adRow = screen
      .getAllByText('Ad spend')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(adRow).getAllByRole('cell')[1]).toHaveTextContent('431.81')
    expect(within(adRow).getAllByRole('cell')[1]).toHaveTextContent('*')
    const profitRow = screen
      .getAllByText('Profit 2')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(profitRow).getAllByRole('cell')[1]).toHaveTextContent('-$522.27')
    expect(within(profitRow).getAllByRole('cell')[1]).toHaveTextContent('*')
    expect(within(profitRow).getAllByRole('cell')[4]).toHaveTextContent('—')
    cleanup()
  })
  it('includes partial ad spend while marking the day and subtotal incomplete', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[{ ...sellerRows[0], adsCoverage: 'PARTIAL', adSpendAmount: 456 }]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const adRow = screen
      .getAllByText('Ad spend')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    const cells = within(adRow).getAllByRole('cell')
    expect(cells[1]).toHaveTextContent('$4.56')
    expect(cells[1]).toHaveTextContent('*')
    expect(cells[2]).toHaveTextContent('$4.56')
    expect(cells[2]).toHaveTextContent('*')
    cleanup()
  })
  it('includes known partial cost in daily cells and total used by provisional profit', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              date: selectedDates[0],
              totalCostAmount: 75043,
              costedItemCount: 1,
              missingCostCount: 0,
              salesProfit: { ...salesProfit, totalCostAmount: 75043 },
            },
            {
              ...sellerRows[0],
              date: selectedDates[1],
              totalCostAmount: null,
              partialCostAmount: 7759,
              costedItemCount: 1,
              missingCostCount: 1,
              salesProfit: {
                ...salesProfit,
                totalCostAmount: 7759,
                profit1MissingInputs: ['cost'],
              },
            },
            {
              ...sellerRows[0],
              date: selectedDates[2],
              totalCostAmount: null,
              partialCostAmount: 10929,
              costedItemCount: 1,
              missingCostCount: 2,
              salesProfit: {
                ...salesProfit,
                totalCostAmount: 10929,
                profit1MissingInputs: ['cost'],
              },
            },
            {
              ...sellerRows[0],
              date: selectedDates[3],
              totalCostAmount: null,
              partialCostAmount: 0,
              costedItemCount: 0,
              missingCostCount: 1,
              salesProfit: {
                ...salesProfit,
                totalCostAmount: null,
                profit1Amount: null,
                profit1MissingInputs: ['cost'],
              },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates.slice(0, 4)}
        />
      </AppProviders>,
    )
    const row = screen
      .getAllByText('Base Cost')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    const cells = within(row).getAllByRole('cell')
    expect(cells[1]).toHaveTextContent('$937.31')
    expect(cells[1]).toHaveTextContent('*')
    expect(cells[3]).toHaveTextContent('$77.59')
    expect(cells[3]).toHaveTextContent('*')
    expect(cells[4]).toHaveTextContent('$109.29')
    expect(cells[5]).toHaveTextContent('—')
    cleanup()
  })
  it('deducts known ads from provisional profit and marks missing ads', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={provisionalRows}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates.slice(0, 2)}
        />
      </AppProviders>,
    )
    const row = screen
      .getAllByText('Profit 2')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    const cells = within(row).getAllByRole('cell')
    expect(cells[1]).toHaveTextContent('$466.44')
    expect(cells[1]).toHaveTextContent('*')
    expect(cells[2]).toHaveTextContent('$341.44')
    expect(cells[2]).toHaveTextContent('*')
    expect(cells[3]).toHaveTextContent('$125.00')
    expect(cells[3]).toHaveTextContent('*')
    cleanup()
  })
  it('charts the same provisional seller profit and marks missing inputs', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[...provisionalRows, sellerRows[1]]}
          isPending={false}
          canCompareSellers
          dates={selectedDates.slice(0, 2)}
        />
      </AppProviders>,
    )
    const chart = screen.getByRole('group', { name: 'Profit comparison' })
    expect(
      within(chart)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Revenue', 'Profit 1', 'Profit 2'])
    fireEvent.click(within(chart).getByRole('button', { name: 'Profit 2' }))
    expect(within(chart).getByText('$466.44')).toBeInTheDocument()
    expect(within(chart).getAllByText('*').length).toBeGreaterThan(0)
    cleanup()
  })
  it('totals the seller Profit 2 amounts and flags unavailable ad spend', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              knownProfitBeforeAdsAmount: 4000,
              knownProfitItemCount: 1,
              profitAfterAdsAmount: 3000,
              profitAfterOperatingCostsAmount: 2000,
              operatingCostCoverage: 'RECORDED',
              operatingCostAmount: 1000,
              adsCoverage: 'RECORDED',
              adSpendAmount: 500,
              salesProfit: { ...salesProfit, profit2Amount: 3000, profit2MissingInputs: [] },
            },
            {
              ...sellerRows[1],
              knownProfitBeforeAdsAmount: 1000,
              knownProfitItemCount: 1,
              profitAfterAdsAmount: null,
              profitAfterOperatingCostsAmount: null,
              operatingCostCoverage: 'RECORDED',
              operatingCostAmount: 600,
              adsCoverage: 'RECORDED',
              adSpendAmount: 300,
              salesProfit: { ...salesProfit, profit2Amount: 3600, profit2MissingInputs: [] },
            },
            { ...sellerRows[2], operatingCostCoverage: 'MISSING' },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const card = (label: string) =>
      screen
        .getAllByText(label)
        .find((element) => element.closest('[class*="metricCard"]'))!
        .closest('[class*="metricCard"]')!
    expect(card('Profit 1')).toHaveTextContent('135.00')
    expect(card('Profit 2')).toHaveTextContent('66.00')
    const detail = screen.getByRole('region', { name: 'Daily seller P&L · USD' })
    const [total, ...sellers] = within(detail).getAllByRole('row', { name: /Profit 2/ })
    expect(total).toHaveTextContent('$66.00 *')
    expect(sellers[0]).toHaveTextContent('$30.00')
    expect(sellers[1]).toHaveTextContent('$36.00')
    expect(sellers[2]).toHaveTextContent('—')
    expect(card('Profit 2')).not.toHaveTextContent('1 of 2')
    cleanup()
  })
  it('shows calculated actual and estimated item profits as a labelled before-ads subtotal', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              knownProfitBeforeAdsAmount: 3200,
              knownProfitItemCount: 1,
              netProfitAmount: null,
              salesProfit: { ...salesProfit, totalCostAmount: 6300, profit1Amount: 3200 },
              totalCostAmount: 6300,
            },
            {
              ...sellerRows[1],
              knownProfitBeforeAdsAmount: -700,
              knownProfitItemCount: 1,
              netProfitAmount: null,
              salesProfit: { ...salesProfit, totalCostAmount: 10200, profit1Amount: -700 },
              totalCostAmount: 10200,
            },
          ]}
          isPending={false}
          canCompareSellers={true}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const label = screen
      .getAllByText('Profit 1')
      .find((element) => element.closest('[class*="metricCard"]'))!
    expect(label.closest('[class*="metricCard"]')).toHaveTextContent('25.00')
    expect(
      screen.queryByText(/Provisional total from available financial data/),
    ).not.toBeInTheDocument()
    cleanup()
  })
  it('shows the known cost subtotal and keeps missing profit unavailable', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[
            {
              ...sellerRows[0],
              totalCostAmount: null,
              partialCostAmount: 3200,
              costedItemCount: 1,
              missingCostCount: 1,
              netProfitAmount: null,
              salesProfit: {
                ...salesProfit,
                totalCostAmount: 3200,
                profit1Amount: 6300,
                profit1MissingInputs: ['cost'],
                profit2MissingInputs: ['cost', 'ads', 'opcost'],
              },
            },
          ]}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    expect(
      screen.queryByText('Known cost subtotal; missing costs or snapshots excluded'),
    ).not.toBeInTheDocument()
    const label = screen
      .getAllByText('Base Cost')
      .find((element) => element.closest('[class*="metricCard"]'))!
    expect(label.closest('[class*="metricCard"]')).toHaveTextContent('32.00')
    const profit = screen
      .getAllByText('Profit 2')
      .find((element) => element.closest('[class*="metricCard"]'))!
    expect(profit.closest('[class*="metricCard"]')).toHaveTextContent('—')
    cleanup()
  })
  it('distinguishes an empty report from a failed request and allows retry', () => {
    cleanup()
    const retry = vi.fn()
    const { rerender } = render(
      <AppProviders>
        <ReportSalesTab isPending={false} canCompareSellers={false} />
      </AppProviders>,
    )
    expect(screen.getByText('No data', { selector: 'strong' })).toBeInTheDocument()
    expect(screen.queryByText('Orders')).not.toBeInTheDocument()
    rerender(
      <AppProviders>
        <ReportSalesTab isPending={false} isError onRetry={retry} canCompareSellers={false} />
      </AppProviders>,
    )
    expect(screen.getByText('Report data could not be loaded.')).toBeInTheDocument()
    screen.getByRole('button', { name: 'Retry' }).click()
    expect(retry).toHaveBeenCalledOnce()
    cleanup()
  })
  it('does not chart partial profit as final profit', () => {
    cleanup()
    const rows = [
      {
        ...sellerRows[0],
        netProfitAmount: null,
        partialNetProfitAmount: 9999,
        partialGrossProfitAmount: 9999,
      },
    ]
    render(
      <AppProviders>
        <ReportProfitComparisonChart currency="USD" rows={rows} />
      </AppProviders>,
    )
    expect(screen.queryByText('$99.99')).not.toBeInTheDocument()
    cleanup()
  })
  it('counts an order shared by two sellers once', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={sellerRows.slice(0, 2).map((row) => ({ ...row, orderIds: ['same-order'] }))}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )
    const label = screen
      .getAllByText('Orders')
      .find((element) => element.closest('[class*="metricCard"]'))!
    expect(label.closest('[class*="metricCard"]')).toHaveTextContent('1')
    cleanup()
  })
  it('counts a day without orders as zero for profit before ads', () => {
    cleanup()
    render(
      <AppProviders>
        <ReportSalesTab
          data={[sellerRows[0]]}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates.slice(0, 2)}
        />
      </AppProviders>,
    )
    const row = screen
      .getAllByText('Profit 1')
      .map((el) => el.closest('tr'))
      .find(Boolean)!
    expect(within(row).getAllByRole('cell')[1]).toHaveTextContent('$45.00')
    expect(within(row).getAllByRole('cell')[1]).not.toHaveTextContent('*')
    expect(within(row).getAllByRole('cell')[3]).toHaveTextContent('$0.00')
    const summaryLabel = screen.getAllByText('Profit 2').find((element) => !element.closest('tr'))!
    expect(summaryLabel.closest('[class*="metricCard"]')).toHaveTextContent('—')
    cleanup()
  })
  it('reuses the money formatter across matrix cells', async () => {
    const nativeNumberFormat = Intl.NumberFormat
    const numberFormat = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (...args) {
      return new nativeNumberFormat(...args)
    })

    try {
      vi.resetModules()
      const { formatReportMoney } =
        await import('@/features/portal/reports/components/reportFormatters')

      formatReportMoney(10000, 'USD')
      formatReportMoney(20000, 'USD')

      expect(numberFormat).toHaveBeenCalledTimes(1)
    } finally {
      numberFormat.mockRestore()
    }
  })

  it('renders a bounded number of matrix rows for a two-month range', () => {
    render(
      <AppProviders>
        <ReportSalesTab
          data={sellerRows}
          isPending={false}
          canCompareSellers={false}
          dates={selectedDates}
        />
      </AppProviders>,
    )

    expect(screen.getByRole('heading', { name: 'Daily seller P&L · USD' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Daily seller P&L · USD' })).getAllByRole('row')
        .length,
    ).toBeLessThanOrEqual(11 * 11 + 1)
  }, 15000)

  it('paginates seller detail while All continues to include every seller', () => {
    render(
      <AppProviders>
        <ReportSalesTab
          data={sellerRows}
          isPending={false}
          canCompareSellers={false}
          dates={[selectedDates[0]]}
        />
      </AppProviders>,
    )

    const detail = screen.getByRole('region', { name: 'Daily seller P&L · USD' })
    expect(screen.queryByRole('heading', { name: 'All sellers · USD' })).not.toBeInTheDocument()
    expect(within(detail).getByText('All', { exact: true }).closest('tr')).toHaveTextContent(
      'Orders',
    )
    expect(within(detail).getAllByText('$1,100.00')).toHaveLength(2)
    expect(screen.queryByText('Seller 9')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
    expect(screen.getByText('Seller 9')).toBeVisible()
    expect(screen.queryByText('Seller 1')).not.toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText('Filter seller...'), {
      target: { value: 'seller-1' },
    })
    expect(screen.getByText('Seller 1')).toBeVisible()
    expect(screen.queryByText('Seller 9')).not.toBeInTheDocument()
    expect(within(detail).getAllByText('$1,100.00')).toHaveLength(2)
  }, 15000)
})
