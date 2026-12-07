import { render, screen, cleanup } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { OrderCostSummary } from '@/features/portal/reports/components/OrderCostSummary'
import i18n from '@/shared/i18n/i18n'

afterEach(cleanup)
it('does not turn an unavailable subtotal into zero', async () => {
  await i18n.changeLanguage('en')
  render(
    <AppProviders>
      <OrderCostSummary
        summaries={[
          {
            currency: 'USD',
            orderCount: 1,
            costedOrderCount: 0,
            profitAvailableOrderCount: 0,
            missingCostOrderCount: 1,
            revenueAmount: 100,
            refundAmount: 0,
            discountAmount: 0,
            marketplaceFeeAmount: 0,
            totalCostAmount: null,
            profitAmount: null,
            partialCostAmount: 0,
            partialProfitAmount: 0,
            marginBps: null,
            profitableOrderCount: 0,
            lossOrderCount: 0,
          },
        ]}
      />
    </AppProviders>,
  )
  expect(screen.getAllByText('—')).toHaveLength(2)
})
it('shows full-filter refunds, all currencies and unavailable profit independently of table rows', async () => {
  await i18n.changeLanguage('en')
  render(
    <AppProviders>
      <OrderCostSummary
        summaries={[
          {
            currency: 'USD',
            orderCount: 60,
            costedOrderCount: 59,
            missingCostOrderCount: 1,
            profitAvailableOrderCount: 59,
            partialCostAmount: 1234,
            partialProfitAmount: -500,
            revenueAmount: 9240,
            refundAmount: 5185,
            discountAmount: 250,
            marketplaceFeeAmount: 39,
            totalCostAmount: null,
            profitAmount: null,
            marginBps: null,
            profitableOrderCount: 0,
            lossOrderCount: 0,
          },
          {
            currency: 'EUR',
            orderCount: 1,
            costedOrderCount: 1,
            missingCostOrderCount: 0,
            revenueAmount: 100,
            refundAmount: 0,
            discountAmount: 0,
            marketplaceFeeAmount: 0,
            totalCostAmount: 0,
            profitAmount: 100,
            marginBps: 10000,
            profitableOrderCount: 1,
            lossOrderCount: 0,
          },
        ]}
      />
    </AppProviders>,
  )
  expect(screen.getByText(/51\.85/)).toBeInTheDocument()
  expect(screen.getByText(/USD · 60 orders/)).toBeInTheDocument()
  expect(screen.getByText(/EUR · 1 orders/)).toBeInTheDocument()
  expect(screen.getByText(/0\.39/)).toBeInTheDocument()
  expect(screen.getByText(/2\.50/)).toBeInTheDocument()
  expect(screen.getAllByText('Profit before ads')).toHaveLength(2)
  expect(screen.getByText(/12\.34/)).toBeInTheDocument()
  expect(screen.getByText(/5\.00/)).toBeInTheDocument()
  expect(screen.queryByText(/1 orders missing cost/)).not.toBeInTheDocument()
  expect(screen.queryByText('All costs captured')).not.toBeInTheDocument()
})
