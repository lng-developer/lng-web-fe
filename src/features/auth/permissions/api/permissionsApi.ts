import { ApiResponse } from '@/server/type'
import { apiClient } from '@/shared/api'

export type PermissionInput = { code: string; description?: string | null; name?: string | null }
export type PermissionList = {
  items: {
    code: string
    description?: string
    id: string
    name?: string
    globalDelegable?: boolean
  }[]
  total: number
}

function unwrap<T>(response: unknown): T {
  return (response as ApiResponse<T>).data
}

export async function loadPermissions(): Promise<PermissionList> {
  const loadPage = async (page: number) =>
    unwrap<PermissionList>(
      await apiClient.get('/api/auth/permissions', {
        params: { limit: 100, ...(page > 1 && { page }) },
      }),
    )
  const first = await loadPage(1)
  const items = [...first.items]
  for (let page = 2; items.length < first.total; page++) {
    const next = await loadPage(page)
    if (!next.items.length) break
    items.push(...next.items)
  }
  return { ...first, items }
}

export async function createPermission(input: PermissionInput) {
  return unwrap(await apiClient.post('/api/auth/permissions', input))
}

export async function updatePermission(permissionId: string, input: PermissionInput) {
  return unwrap(await apiClient.patch(`/api/auth/permissions/${permissionId}`, input))
}

export async function deletePermission(permissionId: string) {
  return unwrap(await apiClient.delete(`/api/auth/permissions/${permissionId}`))
}
