import type { CurrentAccount } from '@/features/auth/api/authApi'
import { canUseScopedPermission, canActionAccess } from '@/shared/auth/permissions'
import type { OrderWorkbenchRow } from '../api/orderApi'

export type ProductionRecheckEntry = {
  itemId: string
  order: string
  sku: string
  state: 'pending' | 'running' | 'success' | 'blocked' | 'error' | 'skipped'
  reason?: 'permission' | 'terminal' | 'mapping' | 'completed'
  detail?: string
}

export function canRecheckOrderProduction(row: OrderWorkbenchRow, account?: CurrentAccount) {
  const scope = {
    scopeType: 'shop',
    scopeId: row.order?.shopId ?? row.order?.shop?.id,
  }
  return canActionAccess(
    account,
    'PRODUCTION:RECHECK',
    canUseScopedPermission(account, 'PRODUCTION:WRITE', scope),
    scope,
  )
}

export function buildProductionRecheckEntries(rows: OrderWorkbenchRow[], account?: CurrentAccount) {
  const entries = new Map<string, ProductionRecheckEntry>()
  const terminal = new Set([
    'CANCELLED',
    'FAILED',
    'REFUNDED',
    'SHIPPED',
    'DELIVERED',
    'TRACKING_PENDING',
  ])
  for (const row of rows) {
    for (const item of row.items ?? []) {
      if (!item.item?.id || entries.has(item.item.id)) continue
      const reason = !canRecheckOrderProduction(row, account)
        ? 'permission'
        : terminal.has(row.order.status ?? '') || terminal.has(item.item.status ?? '')
          ? 'terminal'
          : item.mapping?.status !== 'READY'
            ? 'mapping'
            : ['SENT_TO_VENDOR', 'READY_TO_SEND_VENDOR', 'CANCELLED'].includes(
                  item.production?.status ?? '',
                )
              ? 'completed'
              : undefined
      entries.set(item.item.id, {
        itemId: item.item.id,
        order: row.order.externalOrderId,
        sku: item.item.sku || '—',
        state: reason ? 'skipped' : 'pending',
        reason,
      })
    }
  }
  return [...entries.values()]
}
