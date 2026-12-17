import { useCallback } from 'react'

import type { CurrentAccount, ScopedAccess } from '@/features/auth/api/authApi'

import {
  getGlobalPermissions,
  getPermissions,
  getRoles,
  hasHydratedGlobalPermissions,
} from './session'
import { useAuthStore, useGlobalPermissions, usePermissions, useRoles } from './useAuthStore'

const superAdminRoles = new Set(['SUPER_ADMIN'])

type ActionSubject = {
  actionRbac?: boolean
  roles?: readonly string[]
  permissions?: readonly string[]
  scopes?: readonly Pick<
    ScopedAccess,
    'scopeType' | 'scopeId' | 'permissions' | 'validFrom' | 'validUntil'
  >[]
}

type ActionScope = { scopeType: string; scopeId?: string | null }

export function canActionAccess(
  account: ActionSubject | null | undefined,
  code: string,
  legacy: boolean,
  scope?: ActionScope,
) {
  if (!account?.actionRbac) return legacy
  if (account.roles?.includes('SUPER_ADMIN') || account.permissions?.includes(code)) return true
  if (scope?.scopeType === 'global') return false
  const now = Date.now()
  return (
    account.scopes?.some(
      (s) =>
        (!scope || (s.scopeType === scope.scopeType && s.scopeId === (scope.scopeId ?? null))) &&
        (s.scopeType === 'own' ? !s.scopeId : Boolean(s.scopeId) && !code.endsWith('_SELF')) &&
        (!s.validFrom || Date.parse(s.validFrom) <= now) &&
        (!s.validUntil || Date.parse(s.validUntil) > now) &&
        s.permissions.includes(code),
    ) ?? false
  )
}

// A combined operation must be available in at least one common scope.
export function canAccessTogether(
  account: ActionSubject | null | undefined,
  codes: readonly string[],
  legacy: boolean,
  scope?: ActionScope,
) {
  if (!account?.actionRbac) return legacy
  const matches = (target: ActionScope) =>
    codes.every((code) => canActionAccess(account, code, false, target))
  return scope
    ? matches(scope)
    : matches({ scopeType: 'global' }) || Boolean(account.scopes?.some(matches))
}

export function useActionAccess() {
  const account = useAuthStore((s) => s.account)
  return useCallback(
    (code: string, legacy: boolean, scope?: ActionScope) =>
      canActionAccess(account, code, legacy, scope),
    [account],
  )
}

export function hasAnyPermission(required: readonly string[], { globalOnly = false } = {}) {
  const globalPermissions = getGlobalPermissions()
  const permissions =
    globalOnly && (hasHydratedGlobalPermissions() || useAuthStore.getState().account?.actionRbac)
      ? globalPermissions
      : getPermissions()
  const roles = getRoles().map((role) => role.toUpperCase())
  if (roles.some((role) => superAdminRoles.has(role))) return true
  return required.some((permission) => permissions.includes(permission))
}

export function useHasAnyPermission(required: readonly string[], { globalOnly = false } = {}) {
  const permissions = usePermissions()
  const globalPermissions = useGlobalPermissions()
  const globalPermissionsHydrated = useAuthStore((s) => s.globalPermissionsHydrated)
  const roles = useRoles()

  const actionRbac = useAuthStore((state) => state.account?.actionRbac)
  const activePermissions =
    globalOnly && (globalPermissionsHydrated || actionRbac) ? globalPermissions : permissions
  const normalizedRoles = roles.map((role) => role.toUpperCase())
  if (normalizedRoles.some((role) => superAdminRoles.has(role))) return true
  return required.some((permission) => activePermissions.includes(permission))
}

export function canUseScopedPermission(
  account: Pick<CurrentAccount, 'permissions' | 'scopes' | 'roles'> | undefined,
  permission: string,
  scope?: { scopeType: string; scopeId?: string | null },
) {
  if (!account) return false
  if (account.roles?.some((role) => superAdminRoles.has(role.toUpperCase()))) return true
  if (account.permissions.includes(permission)) return true
  if (!scope?.scopeId) return false
  return account.scopes.some(
    (grantedScope) =>
      grantedScope.scopeType.toLowerCase() === scope.scopeType.toLowerCase() &&
      String(grantedScope.scopeId) === String(scope.scopeId) &&
      grantedScope.permissions.includes(permission),
  )
}

export function hasScopedPermission(
  account: Pick<CurrentAccount, 'scopes'> | undefined,
  permission: string,
  scopeType: string,
) {
  if (!account) return false
  return account.scopes.some(
    (scope) =>
      scope.scopeType.toLowerCase() === scopeType.toLowerCase() &&
      scope.permissions.includes(permission),
  )
}
