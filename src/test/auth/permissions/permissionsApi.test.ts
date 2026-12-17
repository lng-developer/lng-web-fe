import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createPermission,
  deletePermission,
  loadPermissions,
  updatePermission,
} from '@/features/auth/permissions/api/permissionsApi'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', () => ({
  apiClient: { delete: vi.fn(), get: vi.fn(), patch: vi.fn(), post: vi.fn() },
}))

describe('permissionsApi', () => {
  beforeEach(() => {
    vi.mocked(apiClient.delete).mockResolvedValue({ success: true, data: {} })
    vi.mocked(apiClient.get).mockResolvedValue({ success: true, data: { items: [], total: 0 } })
    vi.mocked(apiClient.patch).mockResolvedValue({ success: true, data: {} })
    vi.mocked(apiClient.post).mockResolvedValue({ success: true, data: {} })
  })

  it('loads every permission page for large role catalogs', async () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ code: 'ORDERS:' + i, id: String(i) }))
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ success: true, data: { items, total: 101 } })
      .mockResolvedValueOnce({
        success: true,
        data: { items: [{ code: 'SHOPS:LIST', id: '100' }], total: 101 },
      })
    const result = await loadPermissions()
    expect(result.items).toHaveLength(101)
    expect(result.items[100].code).toBe('SHOPS:LIST')
    expect(apiClient.get).toHaveBeenCalledWith('/api/auth/permissions', {
      params: { limit: 100, page: 2 },
    })
  })

  it('uses Auth permission catalog routes for each mutation', async () => {
    const permission = { code: 'ORDERS:READ', description: 'Read orders', name: 'Read orders' }
    await loadPermissions()
    await createPermission(permission)
    await updatePermission('permission-1', permission)
    await deletePermission('permission-1')

    expect(apiClient.get).toHaveBeenCalledWith('/api/auth/permissions', { params: { limit: 100 } })
    expect(apiClient.post).toHaveBeenCalledWith('/api/auth/permissions', permission)
    expect(apiClient.patch).toHaveBeenCalledWith('/api/auth/permissions/permission-1', permission)
    expect(apiClient.delete).toHaveBeenCalledWith('/api/auth/permissions/permission-1')
  })
})
