import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { AccessControlPage } from '@/features/auth/access-control/pages/AccessControlPage'
import {
  grantRolePermission,
  loadRoleCatalog,
  revokeRolePermission,
  updateRole,
} from '@/features/auth/roles/api/rolesApi'
import { loadScopes } from '@/features/auth/scopes/api/scopesApi'
import { queryClient } from '@/shared/query/queryClient'
import { setAccount, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'

vi.mock('@/features/auth/roles/api/rolesApi', () => ({
  createRole: vi.fn(),
  deleteRole: vi.fn(),
  grantRolePermission: vi.fn(),
  revokeRolePermission: vi.fn(),
  loadRoleCatalog: vi.fn(),
  updateRole: vi.fn(),
}))
vi.mock('@/features/auth/scopes/api/scopesApi', () => ({
  createScope: vi.fn(),
  deactivateScope: vi.fn(),
  loadScopes: vi.fn(),
  updateScope: vi.fn(),
}))
vi.mock('@/features/auth/permissions/api/permissionsApi', () => ({
  createPermission: vi.fn(),
  deletePermission: vi.fn(),
  updatePermission: vi.fn(),
}))
function renderPage() {
  return render(
    <MemoryRouter>
      <AppProviders>
        <AccessControlPage />
      </AppProviders>
    </MemoryRouter>,
  )
}

describe('AccessControlPage', () => {
  afterEach(() => {
    cleanup()
    queryClient.clear()
    setAccount(null)
    vi.clearAllMocks()
  })

  it.each(
    [
      { resource: 'ROLES', label: 'Administrator', create: 'Create role' },
      { resource: 'PERMISSIONS', label: 'Read access', create: 'Create permission' },
      { resource: 'SCOPES', label: 'Operations', create: 'Register scope' },
    ].flatMap(({ resource, label, create }) => {
      const controls =
        resource === 'SCOPES'
          ? { CREATE: create, UPDATE: 'Edit', DEACTIVATE: 'Deactivate' }
          : { CREATE: create, UPDATE_METADATA: 'Edit', DELETE: 'Delete' }
      return ['READ', ...Object.keys(controls)].map((action) => ({
        resource,
        label,
        action,
        controls,
      }))
    }),
  )('isolates $resource:$action', async ({ resource, label, action, controls }) => {
    await i18n.changeLanguage('en')
    setAccount({
      id: 'caller',
      email: 'caller@example.test',
      actionRbac: true,
      permissions: [resource + ':READ', resource + ':' + action],
    })
    vi.mocked(loadRoleCatalog).mockResolvedValue({
      roles: {
        items: [{ id: 'r1', code: 'OPERATOR', name: 'Administrator', permissionIds: [] }],
        total: 1,
      },
      permissions: { items: [{ id: 'p1', code: 'AUTH:READ', name: 'Read access' }], total: 1 },
    })
    vi.mocked(loadScopes).mockResolvedValue({
      items: [
        {
          id: 's1',
          name: 'Operations',
          scopeId: 'dep-1',
          scopeType: 'DEPARTMENT',
          status: 'ACTIVE',
        },
      ],
      total: 1,
    })
    renderPage()
    expect(await screen.findByText(label)).toBeVisible()
    expect(screen.getAllByRole('tab')).toHaveLength(1)
    for (const [key, name] of Object.entries(controls)) {
      const control =
        key === 'CREATE' ? screen.queryByRole('button', { name }) : screen.queryByLabelText(name)
      expect(Boolean(control), name).toBe(key === action)
    }
  })
  it.each(['ADMIN', 'OWN_ROLE'])('locks protected role %s for a delegated editor', async (code) => {
    await i18n.changeLanguage('en')
    setAccount({
      id: 'caller',
      email: 'caller@example.test',
      actionRbac: true,
      roles: ['OWN_ROLE'],
      permissions: [
        'ROLES:READ',
        'ROLES:UPDATE_METADATA',
        'ROLES:DELETE',
        'PERMISSIONS:READ',
        'ROLES:GRANT_PERMISSION',
      ],
    })
    vi.mocked(loadRoleCatalog).mockResolvedValue({
      roles: { items: [{ id: 'r1', code, name: 'Protected role', permissionIds: [] }], total: 1 },
      permissions: {
        items: [{ id: 'p1', code: 'SHOPS:LIST', name: 'List shops', globalDelegable: true }],
        total: 1,
      },
    })
    renderPage()
    fireEvent.click(await screen.findByText('Protected role'))
    expect(screen.queryByLabelText('Edit')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Delete')).not.toBeInTheDocument()
    expect(await screen.findByRole('checkbox')).toBeDisabled()
  })

  it.each(['GRANT', 'REVOKE'])(
    'isolates %s without requiring role metadata access',
    async (verb) => {
      await i18n.changeLanguage('en')
      setAccount({
        id: 'caller',
        email: 'caller@example.test',
        actionRbac: true,
        permissions: ['ROLES:READ', 'PERMISSIONS:READ', 'ROLES:' + verb + '_PERMISSION'],
      })
      vi.mocked(loadRoleCatalog).mockResolvedValue({
        roles: {
          items: [{ id: 'r1', code: 'PILOT', name: 'Pilot', permissionIds: ['p1'] }],
          total: 1,
        },
        permissions: {
          items: [
            { id: 'p1', code: 'ORDERS:LIST', globalDelegable: true },
            { id: 'p2', code: 'SHOPS:LIST', globalDelegable: true },
            { id: 'p3', code: 'ACCOUNTS:LIST', globalDelegable: false },
          ],
          total: 3,
        },
      })
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: /pilot/i }))
      const granted = screen.getByRole('checkbox', { name: /orders:list/i })
      const available = screen.getByRole('checkbox', { name: /shops:list/i })
      expect(screen.getByRole('checkbox', { name: /accounts:list/i })).toBeDisabled()
      const adding = verb === 'GRANT'
      expect(adding ? granted : available).toBeDisabled()
      const target = adding ? available : granted
      expect(target).toBeEnabled()
      fireEvent.click(target)
      expect(target).toBeEnabled()
      fireEvent.click(screen.getByRole('button', { name: /save permissions/i }))
      await waitFor(() =>
        expect(adding ? grantRolePermission : revokeRolePermission).toHaveBeenCalledWith(
          'r1',
          adding ? 'p2' : 'p1',
        ),
      )
      expect(adding ? revokeRolePermission : grantRolePermission).not.toHaveBeenCalled()
      expect(updateRole).not.toHaveBeenCalled()
    },
  )

  it('manages role permissions and scope registry across tabs', async () => {
    await i18n.changeLanguage('en')
    setPermissions(['AUTH:WRITE'])
    vi.mocked(loadRoleCatalog).mockResolvedValue({
      roles: {
        items: [
          { id: 'role-1', code: 'ADMIN', name: 'Administrator', permissionIds: ['p-1'] },
          {
            id: 'role-super',
            code: 'SUPER_ADMIN',
            name: 'Super Admin',
            permissionIds: ['p-1', 'p-2'],
          },
        ],
        total: 2,
      },
      permissions: {
        items: [
          { id: 'p-1', code: 'AUTH:READ', name: 'Read access' },
          { id: 'p-2', code: 'AUTH:WRITE', name: 'Manage access' },
        ],
        total: 2,
      },
    })
    vi.mocked(loadScopes).mockResolvedValue({
      items: [
        {
          id: 'scope-1',
          name: 'Operations',
          scopeId: 'dep-1',
          scopeType: 'DEPARTMENT',
          status: 'ACTIVE',
        },
      ],
      total: 1,
    })
    vi.mocked(updateRole).mockResolvedValue({})
    renderPage()

    expect(await screen.findByText('Administrator')).toBeVisible()
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    fireEvent.click(screen.getByRole('tab', { name: /scope registry.*1/i }))
    expect(screen.getByText('Operations')).toBeVisible()
    fireEvent.click(screen.getByRole('tab', { name: /roles.*2/i }))
    expect(screen.getByText(/full access.*automatic|toàn quyền.*tự động/i)).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: /administrator/i }))
    fireEvent.click(screen.getByRole('checkbox', { name: /manage access/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/unsaved changes/i)
    fireEvent.click(screen.getByRole('button', { name: /save permissions|lưu quyền/i }))

    await waitFor(() =>
      expect(updateRole).toHaveBeenCalledWith('role-1', {
        code: 'ADMIN',
        description: undefined,
        name: 'Administrator',
        permissionIds: ['p-1', 'p-2'],
      }),
    )
    expect(
      (await screen.findByText('Changes saved')).closest('.ant-notification-notice'),
    ).not.toBeNull()
  }, 30_000)

  it('opens a small editor instead of the legacy catalog drawer', async () => {
    setPermissions(['AUTH:WRITE'])
    vi.mocked(loadRoleCatalog).mockResolvedValue({
      roles: { items: [], total: 0 },
      permissions: {
        items: [{ id: 'p-1', code: 'AUTH:READ', name: 'Read access' }],
        total: 1,
      },
    })
    vi.mocked(loadScopes).mockResolvedValue({ items: [], total: 0 })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /create role|tạo vai trò/i }))
    expect(screen.getByRole('dialog')).toHaveTextContent(/create role|tạo vai trò/i)
    expect(screen.getByRole('dialog')).toHaveStyle({ width: '720px' })
    expect(screen.getByRole('checkbox', { name: /read access/i })).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /role catalog|danh mục vai trò/i }),
    ).not.toBeInTheDocument()
  }, 15_000)

  it('does not expose extension token management in Access Control', async () => {
    setPermissions(['AUTH:WRITE'])
    vi.mocked(loadRoleCatalog).mockResolvedValue({
      roles: { items: [], total: 0 },
      permissions: { items: [], total: 0 },
    })
    vi.mocked(loadScopes).mockResolvedValue({ items: [], total: 0 })

    renderPage()

    await screen.findByRole('tab', { name: /roles/i })
    expect(screen.queryByRole('tab', { name: /extension tokens/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /create token/i })).not.toBeInTheDocument()
  })
})
