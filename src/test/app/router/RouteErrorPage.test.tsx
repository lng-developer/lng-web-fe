import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { RouteErrorPage } from '@/app/router/RouteErrorPage'
import i18n from '@/shared/i18n/i18n'

const router = vi.hoisted(() => ({
  navigate: vi.fn(),
  revalidate: vi.fn(),
  error: Object.assign(new Error('Could not load finance data'), {
    name: 'ApiError',
    code: 'FINANCE_LOAD_FAILED',
    requestId: 'request-123',
  }) as Error,
}))

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => router.navigate,
  useRevalidator: () => ({ revalidate: router.revalidate, state: 'idle' }),
  useRouteError: () => router.error,
}))

describe('RouteErrorPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload: vi.fn() },
    })
  })

  it('explains the failure and lets users retry or go back', () => {
    render(
      <AppProviders>
        <RouteErrorPage />
      </AppProviders>,
    )

    expect(screen.getByText('Could not load finance data')).toBeInTheDocument()
    expect(screen.getByText(/request-123/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))

    expect(window.location.reload).toHaveBeenCalledOnce()
    expect(router.navigate).toHaveBeenCalledWith(-1)
  })

  it('shows a Vietnamese reload hint when a route module cannot load', async () => {
    const previous = router.error
    router.error = new TypeError(
      'Failed to fetch dynamically imported module: http://localhost:5173/src/features/hr/pages/HrModulePage.tsx',
    )

    try {
      await i18n.changeLanguage('vi')
      render(
        <AppProviders>
          <RouteErrorPage />
        </AppProviders>,
      )

      expect(screen.getByRole('heading', { name: 'Không tải được trang' })).toBeVisible()
      expect(screen.getByText('Hãy tải lại trang để thử mở nội dung này.')).toBeVisible()
      expect(screen.queryByText(/HrModulePage\.tsx/)).not.toBeInTheDocument()
      expect(document.querySelector('img[src^="https:"]')).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
      expect(window.location.reload).toHaveBeenCalledOnce()
    } finally {
      router.error = previous
    }
  })
})
