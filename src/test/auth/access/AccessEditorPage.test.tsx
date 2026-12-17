import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { updateAccessAssignment } from '@/features/auth/access/api/accessMutationsApi'
import { AccessEditorPage } from '@/features/auth/access/pages/AccessEditor'
import { loadAccessExplorer } from '@/features/auth/api/accessExplorerApi'
import { setAccount, setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'

vi.mock('@/features/auth/api/accessExplorerApi', () => ({
  loadAccessExplorer: vi.fn().mockResolvedValue({
    account: {
      account: { email: 'operator@lng.test', id: 'account-1', status: 'active' },
      access: { customPermissionIds: [], roleIds: ['role-1'] },
    },
    assignments: {
      items: [
        {
          id: 'assignment-1',
          accountId: 'account-1',
          roleId: 'role-1',
          scopeType: 'shop',
          scopeId: 'shop-1',
          validFrom: '2026-08-01T08:00:00',
          validUntil: '2026-08-01T10:00:00',
        },
      ],
      total: 1,
    },
    permissions: {
      items: [{ code: 'AUTH:READ', id: 'permission-1', name: 'Read access' }],
      total: 1,
    },
    roles: { items: [{ code: 'ADMIN', id: 'role-1', name: 'Administrator' }], total: 1 },
    scopes: { items: [], total: 0 },
    scopedRolePermissions: { items: [], total: 0 },
  }),
}))

vi.mock('@/features/auth/access/api/accessMutationsApi', () => ({
  createAccessAssignment: vi.fn(),
  deleteAccessAssignment: vi.fn(),
  setScopedRolePermissions: vi.fn(),
  updateAccessAssignment: vi.fn(),
  updateGlobalAccess: vi.fn(),
}))

describe('AccessEditorPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    setPermissions(['AUTH:READ', 'AUTH:WRITE'])
    setGlobalPermissions(['AUTH:READ', 'AUTH:WRITE'])
    await i18n.changeLanguage('en')
  })

  afterEach(() => {
    cleanup()
    setAccount(null)
  })
  function renderActions(actions: string[]) {
    setAccount({
      id: 'caller',
      email: 'caller@example.test',
      actionRbac: true,
      permissions: [
        'ACCESS_ASSIGNMENTS:READ',
        'ACCOUNTS:READ',
        ...actions.map((x) => 'ACCESS_ASSIGNMENTS:' + x),
      ],
    })
    renderEditor()
  }
  it.each([
    { actions: [], visible: [] },
    { actions: ['GRANT'], visible: ['Add scoped access'] },
    { actions: ['REVOKE'], visible: ['Delete'] },
    { actions: ['UPDATE'], visible: ['Edit'] },
    {
      actions: ['UPDATE', 'GRANT', 'REVOKE'],
      visible: ['Edit', 'Delete', 'Add scoped access', 'Customize permissions'],
    },
    {
      actions: ['REPLACE_GLOBAL', 'GRANT', 'REVOKE'],
      visible: ['Delete', 'Add scoped access', 'Save global access'],
    },
  ])('limits assignment actions for $actions', async ({ actions, visible }) => {
    renderActions(actions)
    await screen.findByText('operator@lng.test')
    for (const name of [
      'Edit',
      'Delete',
      'Add scoped access',
      'Save global access',
      'Customize permissions',
    ]) {
      expect(Boolean(screen.queryByRole('button', { name })), name).toBe(
        (visible as string[]).includes(name),
      )
    }
  })
  it('sends only validity fields when UPDATE is granted without grant or revoke', async () => {
    renderActions(['UPDATE'])
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const save = await screen.findByRole('button', { name: 'Save changes' })
    expect(screen.queryByRole('combobox', { name: 'Role' })).toBeNull()
    fireEvent.click(save)
    await waitFor(() =>
      expect(updateAccessAssignment).toHaveBeenCalledWith('assignment-1', {
        validFrom: '2026-08-01T08:00:00',
        validUntil: '2026-08-01T10:00:00',
      }),
    )
  })

  function renderEditor() {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App>
          <MemoryRouter initialEntries={['/auth/accounts/account-1/access']}>
            <Routes>
              <Route path="/auth/accounts/:accountId/access" element={<AccessEditorPage />} />
            </Routes>
          </MemoryRouter>
        </App>
      </QueryClientProvider>,
    )
  }

  it('denies scoped writers without requesting global access data', () => {
    setGlobalPermissions(['AUTH:READ'])
    renderEditor()
    expect(screen.getByText('403')).toBeVisible()
    expect(loadAccessExplorer).not.toHaveBeenCalled()
  })

  it('shows scoped assignment validity window', async () => {
    renderEditor()
    expect(await screen.findByText('operator@lng.test')).toBeVisible()
    expect(loadAccessExplorer).toHaveBeenCalledWith('account-1')
    expect(screen.getByText(/01\/08\/2026 08:00.*01\/08\/2026 10:00/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Add scoped access' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Save global access' })).toBeVisible()
  })
})
