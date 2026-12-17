import { useCallback } from 'react'
import { canActionAccess } from '@/shared/auth/permissions'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import type { ProductionTask } from './api/productionApi'

export function useProductionTaskAccess() {
  const account = useAuthStore((state) => state.account)
  return useCallback(
    (task: ProductionTask, code: string, legacy: boolean) => {
      if (!account?.actionRbac) return legacy
      if (
        (code === 'PRODUCTION:PASS_QC' || code === 'PRODUCTION:REJECT_QC') &&
        (task.assignedDesignUserId === account.id ||
          (task.fileChecks ?? task.qcPreviewFileChecks)?.some(
            (check) => check.outputWorkerId === account.id,
          ))
      )
        return false
      if (
        canActionAccess(account, code, false, {
          scopeType: 'shop',
          scopeId: task.shopId ?? task.shop?.id,
        })
      )
        return true
      // Team membership and contributions are checked against live records by the API.
      return (account.scopes ?? []).some(
        (grant) =>
          (grant.scopeType === 'team' || grant.scopeType === 'own') &&
          canActionAccess(account, code, false, grant),
      )
    },
    [account],
  )
}
