import {
  loadPermissions,
  type PermissionList,
} from '@/features/auth/permissions/api/permissionsApi'
import { ApiResponse } from '@/server/type'
import { apiClient } from '@/shared/api'

export type RoleInput = {
  code: string
  description?: string | null
  name: string
  permissionIds?: string[]
}

export type RoleCatalog = {
  permissions: PermissionList
  roles: {
    items: {
      code: string
      description?: string
      id: string
      name?: string
      permissionIds?: string[]
      permissions?: string[]
    }[]
    total: number
  }
}

function unwrap<T>(response: unknown): T {
  return (response as ApiResponse<T>).data
}

export async function loadRoleCatalog({
  readRoles = true,
  readPermissions = true,
} = {}): Promise<RoleCatalog> {
  const [roles, permissions] = await Promise.all([
    readRoles ? apiClient.get('/api/auth/roles', { params: { limit: 100 } }) : null,
    readPermissions ? loadPermissions() : { items: [], total: 0 },
  ])

  return { permissions, roles: roles ? unwrap(roles) : { items: [], total: 0 } }
}

export async function createRole(input: RoleInput) {
  return unwrap(await apiClient.post('/api/auth/roles', input))
}

export async function updateRole(roleId: string, input: RoleInput) {
  return unwrap(await apiClient.patch(`/api/auth/roles/${roleId}`, input))
}

export async function grantRolePermission(roleId: string, permissionId: string) {
  return unwrap(await apiClient.post(`/api/auth/roles/${roleId}/permissions`, { permissionId }))
}

export async function revokeRolePermission(roleId: string, permissionId: string) {
  return unwrap(await apiClient.delete(`/api/auth/roles/${roleId}/permissions/${permissionId}`))
}

export async function deleteRole(roleId: string) {
  return unwrap(await apiClient.delete(`/api/auth/roles/${roleId}`))
}
