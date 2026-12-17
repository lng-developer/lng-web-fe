import type { AxiosRequestConfig } from 'axios'

import { loadPermissions } from '@/features/auth/permissions/api/permissionsApi'
import { ApiResponse } from '@/server/type'
import { apiClient } from '@/shared/api'
import { canActionAccess } from '@/shared/auth/permissions'
import { getAccount } from '@/shared/auth/session'

export type AccessList<T> = {
  items: T[]
  total: number
}

export type AccessExplorerSnapshot = {
  accounts: AccessList<{
    id: string
    email: string
    status?: string
    roles?: string[]
    lastLoginAt?: string | null
    lastLoginIp?: string | null
    roleAssignments?: Array<{
      roleCode?: string | null
      scopeId?: string | null
      scopeType?: string | null
    }>
    department?: { id: string; name: string; code?: string; status?: string } | null
    team?: { id: string; name: string; code?: string; status?: string } | null
    memberType?: string | null
  }>
  account: {
    account: { id: string; email: string; status?: string; roles?: string[] }
    access?: {
      customPermissionIds?: string[]
      roleIds?: string[]
      validFrom?: string | null
      validUntil?: string | null
    }
  }
  assignments: AccessList<{
    id: string
    accountId: string
    overridePermissionIds?: string[] | null
    customPermissionIds?: string[]
    roleId?: string
    scopeType?: string
    scopeId?: string
    validFrom?: string | null
    validUntil?: string | null
  }>
  roles: AccessList<{ id: string; code: string; name?: string; permissions?: string[] }>
  permissions: AccessList<{ id: string; code: string; name?: string }>
  scopes: AccessList<{ id: string; scopeId?: string; name: string; scopeType?: string }>
  scopedRolePermissions: AccessList<{
    id: string
    roleId?: string
    scopeType?: string
    scopeId?: string
    permissionIds?: string[]
  }>
}

export async function loadAccessAccounts(signal?: AbortSignal) {
  return get<AccessList<AccessExplorerSnapshot['accounts']['items'][number]>>(
    '/api/auth/accounts',
    {
      params: { limit: 100 },
      signal,
    },
  )
}

async function get<T>(url: string, config?: AxiosRequestConfig) {
  const response = config ? await apiClient.get<T>(url, config) : await apiClient.get<T>(url)
  return (response as unknown as ApiResponse<T>).data
}

export async function loadAccessExplorer(accountId?: string): Promise<AccessExplorerSnapshot> {
  const actor = getAccount()
  const can = (code: string) => canActionAccess(actor, code, true, { scopeType: 'global' })
  const empty = { items: [], total: 0 }
  const accounts = can('ACCOUNTS:LIST')
    ? await get<AccessExplorerSnapshot['accounts']>('/api/auth/accounts', { params: { limit: 50 } })
    : empty
  const selectedAccountId = accountId ?? accounts.items[0]?.id

  if (!selectedAccountId) {
    return {
      accounts,
      account: { account: { id: '', email: '' } },
      assignments: { items: [], total: 0 },
      roles: { items: [], total: 0 },
      permissions: { items: [], total: 0 },
      scopes: { items: [], total: 0 },
      scopedRolePermissions: { items: [], total: 0 },
    }
  }

  const [account, assignments, roles, permissions, scopes, scopedRolePermissions] =
    await Promise.all([
      can('ACCOUNTS:READ')
        ? get<AccessExplorerSnapshot['account']>(`/api/auth/accounts/${selectedAccountId}`)
        : { account: { id: selectedAccountId, email: selectedAccountId } },
      get<AccessList<AccessExplorerSnapshot['assignments']['items'][number]>>(
        '/api/auth/access-assignments',
        {
          params: { accountId: selectedAccountId, limit: 100 },
        },
      ),
      !can('ROLES:READ')
        ? empty
        : get<AccessExplorerSnapshot['roles']>('/api/auth/roles', {
            params: { limit: 100 },
          }),
      can('PERMISSIONS:READ') ? loadPermissions() : empty,
      !can('SCOPES:READ')
        ? empty
        : get<AccessExplorerSnapshot['scopes']>('/api/auth/scopes', {
            params: { limit: 100 },
          }),
      !can('SCOPED_ROLES:READ')
        ? empty
        : get<AccessExplorerSnapshot['scopedRolePermissions']>(
            '/api/auth/scoped-role-permissions',
            {
              params: { limit: 100 },
            },
          ),
    ])

  return { accounts, account, assignments, roles, permissions, scopes, scopedRolePermissions }
}
