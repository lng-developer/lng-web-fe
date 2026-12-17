import { useCallback } from 'react'
import { canActionAccess } from '@/shared/auth/permissions'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import type { DesignTaskRow } from './api/designApi'

export function useDesignTaskAccess() {
  const account = useAuthStore((state) => state.account)
  return useCallback(
    (task: DesignTaskRow, action: string, legacy: boolean) => {
      if (!account?.actionRbac) return legacy
      if (
        action === 'DESIGN:APPROVE' &&
        (task.latestSubmission?.submittedByMe || task.latestSubmission?.submittedBy === account.id)
      )
        return false
      if (canActionAccess(account, action, false, { scopeType: 'shop', scopeId: task.shop?.id }))
        return true
      if (!task.assignedDesignerId) return false
      if (
        task.assignedDesignerId === account.id &&
        canActionAccess(account, action, false, { scopeType: 'own' })
      )
        return true
      // The API checks the assigned designer's team membership against live data.
      return (
        account.scopes?.some(
          (scope) => scope.scopeType === 'team' && canActionAccess(account, action, false, scope),
        ) ?? false
      )
    },
    [account],
  )
}
