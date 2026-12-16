import { afterEach, describe, expect, it } from 'vitest'

import { canUseScopedPermission, hasAnyPermission } from '@/shared/auth/permissions'
import { setGlobalPermissions, setPermissions, setRoles } from '@/shared/auth/session'

describe('hasAnyPermission', () => {
  afterEach(() => {
    setRoles([])
    setPermissions([])
    setGlobalPermissions([])
  })

  it('does not treat ADMIN as a bypass role', () => {
    setRoles(['ADMIN'])

    expect(hasAnyPermission(['AUTH:WRITE'], { globalOnly: true })).toBe(false)
  })

  it('does not treat a legacy super-admin label as a bypass role', () => {
    setRoles(['SUPER ADMIN'])

    expect(hasAnyPermission(['AUTH:WRITE'], { globalOnly: true })).toBe(false)
  })

  it('treats SUPER_ADMIN as a bypass role', () => {
    setRoles(['SUPER_ADMIN'])

    expect(hasAnyPermission(['AUTH:WRITE'], { globalOnly: true })).toBe(true)
  })
})

it('checks the active shop assignment before offering case actions', () => {
  const target = { scopeType: 'shop', scopeId: 'shop-a' }
  const permission = 'ORDERS:CASE_MANAGE'
  const scope = {
    ...target,
    permissions: [permission],
    roles: [],
    resourceId: null,
    assignmentId: 'a',
  }
  const canManage = (
    patch: { scopeId?: string; validFrom?: string; validUntil?: string },
    roles: string[] = [],
  ) =>
    canUseScopedPermission(
      { permissions: [], roles, scopes: [{ ...scope, ...patch }] },
      permission,
      target,
    )
  expect(canManage({})).toBe(true)
  expect(canManage({ scopeId: 'shop-b' })).toBe(false)
  expect(canManage({ validUntil: '2000-01-01T00:00:00Z' })).toBe(false)
  expect(canManage({ validFrom: '2999-01-01T00:00:00Z' })).toBe(false)
  expect(canManage({ validUntil: 'malformed' })).toBe(false)
  expect(canManage({ scopeId: 'shop-b' }, ['SUPER_ADMIN'])).toBe(true)
})
