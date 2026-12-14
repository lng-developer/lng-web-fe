import { MemoryRouter, useLocation } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { AccessExplorerPage } from '@/features/auth/accounts/pages/AccessExplorerPage'
import { accountKeys } from '@/features/auth/accounts/api/accountKeys'
import { loadAccessAccounts, loadAccessExplorer } from '@/features/auth/api/accessExplorerApi'
import { loadAccount } from '@/features/auth/accounts/api/accountManagementApi'
import { loadRoleCatalog } from '@/features/auth/roles/api/rolesApi'
import { setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

function LocationDisplay() {
  return <output data-testid="location">{useLocation().pathname}</output>
}

vi.mock('@/features/auth/api/accessExplorerApi', () => ({
  loadAccessAccounts: vi.fn(),
  loadAccessExplorer: vi.fn(),
}))
vi.mock('@/features/auth/accounts/api/accountManagementApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/accounts/api/accountManagementApi')>()),
  loadAccount: vi.fn(),
}))
vi.mock('@/features/auth/roles/api/rolesApi', () => ({ loadRoleCatalog: vi.fn() }))

describe('AccessExplorerPage', () => {
  const accounts = {
    items: [
      {
        id: 'account-1',
        email: 'linh@lng.local',
        status: 'active',
        roles: ['REVIEWER', 'DESIGNER'],
        roleAssignments: [
          { roleCode: 'REVIEWER', scopeType: 'global' },
          { roleCode: 'DESIGNER', scopeId: 'team-1', scopeType: 'team' },
        ],
        team: { id: 'team-1', name: 'Design' },
      },
      { id: 'account-2', email: 'minh@lng.local', status: 'inactive', roles: [] },
      {
        id: 'account-3',
        email: 'hoa@lng.local',
        status: 'active',
        roles: ['OPS_VIEWER'],
        roleAssignments: [{ roleCode: 'OPS_VIEWER', scopeId: 'team-2', scopeType: 'team' }],
        team: { id: 'team-2', name: 'Operations' },
      },
    ],
    total: 3,
  }

  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  beforeEach(async () => {
    queryClient.clear()
    setPermissions(['AUTH:READ', 'AUTH:WRITE'])
    vi.clearAllMocks()
    vi.mocked(loadAccount).mockResolvedValue({
      account: { id: 'account-1', email: 'linh@lng.local' },
      access: { roleIds: ['role-1'] },
    })
    vi.mocked(loadRoleCatalog).mockResolvedValue({
      roles: { items: [{ id: 'role-1', code: 'REVIEWER', name: 'Reviewer test' }], total: 1 },
      permissions: { items: [], total: 0 },
    })
    vi.mocked(loadAccessExplorer).mockRejectedValue(
      new Error('Full explorer must not be loaded by the quick editor'),
    )
    await i18n.changeLanguage('vi')
    vi.mocked(loadAccessAccounts).mockResolvedValue(accounts)
  })

  it('shows ten accounts per page', async () => {
    vi.mocked(loadAccessAccounts).mockResolvedValue({
      items: Array.from({ length: 11 }, (_, index) => ({
        id: `account-${index + 1}`,
        email: `account-${index + 1}@lng.local`,
        status: 'active',
        roles: [],
      })),
      total: 11,
    })
    render(
      <MemoryRouter>
        <AppProviders>
          <AccessExplorerPage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByText('account-10@lng.local')).toBeVisible()
    expect(screen.queryByText('account-11@lng.local')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTitle('2'))
    expect(screen.getByText('account-11@lng.local')).toBeVisible()
    expect(screen.queryByText('account-10@lng.local')).not.toBeInTheDocument()
  })

  it('opens the selected account in a right-hand inspector', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <AccessExplorerPage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect((await screen.findAllByText('linh@lng.local'))[0]).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: 'Tài khoản' })).toBeVisible()
    fireEvent.click(screen.getAllByText('linh@lng.local')[0])

    const inspector = await screen.findByRole('complementary', {
      name: 'Chi tiết tài khoản',
    })
    expect(inspector.parentElement).toContainElement(
      screen.getByRole('heading', { level: 2, name: 'Tài khoản' }),
    )
    expect(within(inspector).getByRole('heading', { name: 'linh@lng.local' })).toBeVisible()
    expect(
      within(inspector).queryByRole('button', { name: 'Quản lý quyền truy cập' }),
    ).not.toBeInTheDocument()

    fireEvent.click(within(inspector).getByRole('tab', { name: 'Quyền toàn cục' }))
    expect(within(inspector).getByRole('button', { name: 'Chỉnh quyền toàn cục' })).toBeVisible()

    fireEvent.click(within(inspector).getByRole('tab', { name: 'Thiết lập bảo mật' }))
    expect(within(inspector).getByRole('button', { name: 'Đặt lại mật khẩu' })).toBeVisible()
    expect(within(inspector).getByRole('button', { name: 'Thu hồi phiên đăng nhập' })).toBeVisible()
  }, 10_000)

  it('cancels the previous account detail request when a reader selects another account', async () => {
    setPermissions(['AUTH:READ'])
    vi.mocked(loadAccount).mockImplementationOnce(() => new Promise(() => undefined))

    render(
      <MemoryRouter>
        <AppProviders>
          <AccessExplorerPage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click((await screen.findAllByText('linh@lng.local'))[0])
    expect(loadAccessAccounts).toHaveBeenCalledWith(expect.any(AbortSignal))
    await waitFor(() => expect(loadAccount).toHaveBeenCalledTimes(1))
    const firstSignal = vi.mocked(loadAccount).mock.calls[0][1]
    expect(firstSignal?.aborted).toBe(false)

    fireEvent.click(screen.getAllByText('minh@lng.local')[0])
    await waitFor(() =>
      expect(loadAccount).toHaveBeenLastCalledWith('account-2', expect.any(AbortSignal)),
    )
    expect(firstSignal?.aborted).toBe(true)
  })

  it('separates global and team roles and opens scoped access from the row menu', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <AccessExplorerPage />
          <LocationDisplay />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByText('REVIEWER')).toBeVisible()
    expect(screen.getByText('Design · DESIGNER')).toBeVisible()
    expect(screen.getByText('Operations · OPS_VIEWER')).toBeVisible()
    expect(screen.getAllByText('Chưa có vai trò')).toHaveLength(2)

    fireEvent.click(screen.getAllByRole('button', { name: 'Thao tác' })[0])
    fireEvent.click(await screen.findByText('Quản lý quyền theo phạm vi'))

    expect(screen.getByTestId('location')).toHaveTextContent('/auth/accounts/account-1/access')
  }, 10_000)

  it('retries account loading after a failed request', async () => {
    vi.mocked(loadAccessAccounts).mockReset()
    vi.mocked(loadAccessAccounts)
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValue(accounts)
    queryClient.setQueryDefaults(accountKeys.all(), { retry: false })

    render(
      <MemoryRouter>
        <AppProviders>
          <AccessExplorerPage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(
      await screen.findByRole('button', { name: /Thử lại|Retry/ }, { timeout: 3_000 }),
    )

    expect((await screen.findAllByText('linh@lng.local'))[0]).toBeVisible()
  })

  it('prefills quick global access from account detail without loading the full explorer', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <AccessExplorerPage />
        </AppProviders>
      </MemoryRouter>,
    )
    fireEvent.click((await screen.findAllByText('linh@lng.local'))[0])
    const inspector = await screen.findByRole('complementary', { name: 'Chi tiết tài khoản' })
    fireEvent.click(within(inspector).getByRole('tab', { name: 'Quyền toàn cục' }))
    fireEvent.click(within(inspector).getByRole('button', { name: 'Chỉnh quyền toàn cục' }))
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText('Reviewer test')).toBeVisible()
    expect(loadAccessExplorer).not.toHaveBeenCalled()
  }, 10_000)
})
