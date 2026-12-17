import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { CustomizationReviewPage } from '@/features/portal/customization/pages/CustomizationReviewPage'
import { requestCustomizationReview } from '@/features/portal/customization/api/customizationApi'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('react-router-dom', async (original) => ({
  ...(await original<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => ({ permissions: ['ORDERS:WRITE'], scopes: [] }),
}))
vi.mock('@/features/portal/customization/api/customizationApi', () => ({
  listCustomizations: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'payload',
        status: 'PENDING',
        shop: { id: 'A', name: 'Shop A' },
        order: { externalOrderId: 'TEST' },
        item: { sku: 'SKU' },
        customer: {},
        assets: { total: 0, extracted: 0, failed: 0 },
      },
    ],
    pagination: { total: 1, limit: 10, page: 1 },
  }),
  getCustomizationSummary: vi.fn().mockResolvedValue({ pending: 1, failed: 0, needsReview: 0 }),
  requestCustomizationReview: vi.fn().mockResolvedValue({}),
}))
describe('Customization review', () => {
  afterEach(() => {
    cleanup()
    queryClient.clear()
    useAuthStore.getState().reset()
    vi.clearAllMocks()
  })
  it.each(['A', 'B'])(
    'isolates review grants for shop %s from confirm and fail',
    async (scopeId) => {
      useAuthStore.setState({
        account: {
          id: 'actor',
          email: 'actor@example.test',
          actionRbac: true,
          scopes: [
            {
              assignmentId: 'grant',
              resourceId: null,
              roles: [],
              scopeType: 'shop',
              scopeId,
              permissions: ['CUSTOMIZATIONS:REQUEST_REVIEW'],
            },
          ],
        },
      })
      render(
        <MemoryRouter>
          <AppProviders>
            <CustomizationReviewPage />
          </AppProviders>
        </MemoryRouter>,
      )
      fireEvent.click(await screen.findByText('Review'))
      const dialog = within(await screen.findByRole('dialog'))
      expect(dialog.queryByText('Confirm parsed')).toBeNull()
      expect(dialog.queryByText('Mark failed')).toBeNull()
      if (scopeId === 'B') {
        expect(dialog.queryByText('Request review')).toBeNull()
        return
      }
      const button = dialog.getByRole('button', { name: 'Request review' })
      expect(button).toBeDisabled()
      fireEvent.change(dialog.getByPlaceholderText('Reason'), {
        target: { value: ' Check image ' },
      })
      fireEvent.click(button)
      await waitFor(() =>
        expect(requestCustomizationReview).toHaveBeenCalledWith('payload', 'Check image'),
      )
    },
  )
})
