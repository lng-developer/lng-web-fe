import type { ReactNode } from 'react'

import { AccessDeniedResult } from './AccessDeniedResult'
import { useLocation } from 'react-router-dom'
import { canOpenActionPage } from './pageAccess'
import { useHasAnyPermission } from './permissions'
import { useCurrentAccount, usePermissions } from './useAuthStore'

export interface PermissionBoundaryProps {
  readonly anyOf: readonly string[]
  readonly children: ReactNode
  readonly globalOnly?: boolean
}

export function PermissionBoundary({
  anyOf,
  children,
  globalOnly = false,
}: PermissionBoundaryProps) {
  const legacyAllowed = useHasAnyPermission(anyOf, { globalOnly })
  const account = useCurrentAccount()
  if (account?.actionRbac) {
    if (account.roles?.includes('SUPER_ADMIN')) return children
    return <ActionBoundary>{children}</ActionBoundary>
  }
  if (legacyAllowed) return children
  return <AccessDeniedResult />
}

function ActionBoundary({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const grants = usePermissions()
  return canOpenActionPage(pathname + search, new Set(grants)) ? children : <AccessDeniedResult />
}
