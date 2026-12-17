import { describe, expect, it } from 'vitest'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { OrderWorkbenchRow } from '@/features/portal/orders/api/orderApi'
import { buildProductionRecheckEntries } from '@/features/portal/orders/components/productionRecheckBatch'

const account = {
  account: { id: 'user' },
  permissions: ['PRODUCTION:WRITE'],
  scopes: [],
} as unknown as CurrentAccount
function row() {
  return {
    order: {
      id: 'order',
      externalOrderId: '111-1234567-1234567',
      status: 'PROCESSING',
      shopId: 'shop',
    },
    items: [
      {
        item: { id: 'new', sku: 'ACO', status: 'CUSTOMIZATION_PARSED' },
        mapping: { status: 'READY' },
        production: null,
      },
      {
        item: { id: 'blocked', status: 'NEED_PRODUCTION' },
        mapping: { status: 'READY' },
        production: { status: 'BLOCKED' },
      },
      { item: { id: 'unmatched' }, mapping: { status: 'BLOCKED' } },
      {
        item: { id: 'sent' },
        mapping: { status: 'READY' },
        production: { status: 'SENT_TO_VENDOR' },
      },
      { item: { id: 'cancelled', status: 'CANCELLED' }, mapping: { status: 'READY' } },
    ],
  } as unknown as OrderWorkbenchRow
}
describe('Production batch eligibility', () => {
  it('requires the recheck action in the order shop when action RBAC is enabled', () => {
    const active = { ...account, actionRbac: true }
    expect(buildProductionRecheckEntries([row()], active)[0].reason).toBe('permission')
    const scoped = (shopId: string) =>
      ({
        ...active,
        scopes: [{ scopeType: 'shop', scopeId: shopId, permissions: ['PRODUCTION:RECHECK'] }],
      }) as CurrentAccount
    expect(buildProductionRecheckEntries([row()], scoped('other'))[0].reason).toBe('permission')
    expect(buildProductionRecheckEntries([row()], scoped('shop'))[0].state).toBe('pending')
  })

  it('includes matched missing/blocked tasks and explains skipped items without duplicates', () => {
    const entries = buildProductionRecheckEntries([row(), row()], account)
    expect(entries).toHaveLength(5)
    expect(entries.filter((e) => e.state === 'pending').map((e) => e.itemId)).toEqual([
      'new',
      'blocked',
    ])
    expect(entries.slice(2).map((e) => e.reason)).toEqual(['mapping', 'completed', 'terminal'])
  })
  it('does not allow order-write alone to authorize Production writes', () => {
    const entries = buildProductionRecheckEntries([row()], {
      ...account,
      permissions: ['ORDERS:WRITE'],
    })
    expect(entries.every((e) => e.reason === 'permission')).toBe(true)
  })
  it('skips every item when its order has shipped', () => {
    const shipped = row()
    shipped.order.status = 'SHIPPED'
    expect(
      buildProductionRecheckEntries([shipped], account).every((e) => e.reason === 'terminal'),
    ).toBe(true)
  })
})
