import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SystemDashboard } from '@/features/system/api/systemDashboardApi'
import { SystemDashboardPage } from '@/features/system/pages/SystemDashboardPage'
import i18n from '@/shared/i18n/i18n'
import { renderWithTestProviders } from '@/test/helpers/testProviders'

const mockUseSystemDashboardQuery = vi.fn()

vi.mock('@/features/system/hooks', () => ({
  useSystemDashboardQuery: () => mockUseSystemDashboardQuery(),
}))

describe('SystemDashboardPage', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  beforeEach(() => {
    mockUseSystemDashboardQuery.mockReset()
  })

  it('renders system dashboard metrics with complete data', () => {
    const mockData: SystemDashboard = {
      accounts: { total: 100, active: 85 },
      health: {
        status: 'ok',
        infrastructure: {
          mongo: 'CONNECTED',
          redis: 'CONNECTED',
        },
      },
      recentAudit: {
        items: [
          {
            id: 'audit-1',
            action: 'AUDIT_ACTION_USER_CREATED',
            actorLabel: 'Admin',
            createdAt: '2026-11-04T10:00:00Z',
          },
          {
            id: 'audit-2',
            action: 'AUDIT_ACTION_ROLE_UPDATED',
            actorLabel: 'SuperAdmin',
            createdAt: '2026-11-04T10:05:00Z',
          },
        ],
      },
    }

    mockUseSystemDashboardQuery.mockReturnValue({
      data: mockData,
      isLoading: false,
      isError: false,
    })

    renderWithTestProviders(<SystemDashboardPage />)

    // Check account metrics
    expect(screen.getAllByText('100').length).toBeGreaterThan(0)
    expect(screen.getAllByText('85').length).toBeGreaterThan(0)

    // Check health status
    expect(screen.getAllByText('ok').length).toBeGreaterThan(0)

    // Check infrastructure side rows
    expect(screen.getByText('MongoDB: CONNECTED')).toBeVisible()
    expect(screen.getByText('Redis: CONNECTED')).toBeVisible()

    // Check audit items & count
    expect(screen.getAllByText('2').length).toBeGreaterThan(0)
    expect(screen.getByText('AUDIT_ACTION_USER_CREATED')).toBeVisible()
    expect(screen.getByText('AUDIT_ACTION_ROLE_UPDATED')).toBeVisible()
  })

  it('does not show unavailable metrics as zero during loading or an empty response', () => {
    mockUseSystemDashboardQuery.mockReturnValue({ isLoading: true })
    const { container, unmount } = renderWithTestProviders(<SystemDashboardPage />)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(screen.queryByText('0')).toBeNull()
    unmount()

    mockUseSystemDashboardQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
    })

    renderWithTestProviders(<SystemDashboardPage />)

    expect(screen.getByText(i18n.t('foundation.noData'), { selector: 'strong' })).toBeVisible()
    expect(screen.queryByText('0')).toBeNull()
  })

  it('offers retry after a failed request and retains cached data when available', () => {
    const refetch = vi.fn()
    const failed = { isError: true, error: new Error('Failed to load'), refetch }
    mockUseSystemDashboardQuery.mockReturnValue(failed)
    const { unmount } = renderWithTestProviders(<SystemDashboardPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load')
    expect(screen.queryByText(i18n.t('foundation.noData'))).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.retry') }))
    expect(refetch).toHaveBeenCalledOnce()
    unmount()

    mockUseSystemDashboardQuery.mockReturnValue({
      ...failed,
      data: { accounts: { total: 25, active: 12 } },
    })
    renderWithTestProviders(<SystemDashboardPage />)
    expect(screen.getByRole('alert')).toBeVisible()
    expect(screen.getByText('25')).toBeVisible()
    expect(screen.queryByText('0%')).toBeNull()
  })
})
