import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { recheckProduction } from '@/features/portal/orders/api/orderApi'
import { ProductionRecheckBatchModal } from '@/features/portal/orders/components/ProductionRecheckBatchModal'
import type { ProductionRecheckEntry } from '@/features/portal/orders/components/productionRecheckBatch'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/portal/orders/api/orderApi', () => ({ recheckProduction: vi.fn() }))
const entry = (itemId: string): ProductionRecheckEntry => ({
  itemId,
  order: `Order ${itemId}`,
  sku: `SKU ${itemId}`,
  state: 'pending',
})
beforeEach(async () => {
  vi.resetAllMocks()
  queryClient.clear()
  await i18n.changeLanguage('en')
})
describe('ProductionRecheckBatchModal', () => {
  it('processes sequentially, blocks duplicate starts, skips ineligible items and keeps per-item results', async () => {
    let finish!: (result: unknown) => void
    vi.mocked(recheckProduction)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve
          }),
      )
      .mockResolvedValueOnce({ status: 'BLOCKED', blockers: ['PSD_MISSING'] })
      .mockRejectedValueOnce(new Error('Request failed'))
    const onClose = vi.fn()
    render(
      <AppProviders>
        <ProductionRecheckBatchModal
          onClose={onClose}
          entries={[
            entry('1'),
            entry('2'),
            entry('3'),
            { ...entry('4'), state: 'skipped', reason: 'mapping' },
          ]}
        />
      </AppProviders>,
    )
    const start = screen.getByRole('button', { name: 'Recheck 3 items' })
    fireEvent.click(start)
    fireEvent.click(start)
    expect(recheckProduction).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled()
    await act(async () => finish({ status: 'NEED_SCALE', blockers: [] }))
    await waitFor(() => expect(recheckProduction).toHaveBeenCalledTimes(3))
    expect(screen.getByText('PSD_MISSING')).toBeVisible()
    expect(screen.getByText('Request failed')).toBeVisible()
    expect(recheckProduction).not.toHaveBeenCalledWith('4')
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('button', { name: 'Close' })
          .every((button) => !button.hasAttribute('disabled')),
      ).toBe(true),
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      '1 successful · 1 blocked · 1 errors / unconfirmed · 1 skipped',
    )
  }, 15000)

  it('does not enqueue the remaining items after leaving the page', async () => {
    let finish!: (result: unknown) => void
    vi.mocked(recheckProduction).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const { unmount } = render(
      <AppProviders>
        <ProductionRecheckBatchModal onClose={vi.fn()} entries={[entry('1'), entry('2')]} />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Recheck 2 items' }))
    unmount()
    await act(async () => finish({ status: 'NEED_SCALE' }))
    expect(recheckProduction).toHaveBeenCalledTimes(1)
  })
})
