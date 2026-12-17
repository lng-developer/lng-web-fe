import { describe, expect, it } from 'vitest'

import { canOpenActionPage } from '@/shared/auth/pageAccess'
import { canAccessTogether, canActionAccess } from '@/shared/auth/permissions'

describe('action RBAC', () => {
  const account = {
    actionRbac: true,
    permissions: ['ORDERS:WRITE'],
    scopes: [
      { scopeType: 'shop', scopeId: 'A', permissions: ['ORDERS:UPDATE_ADDRESS'] },
      { scopeType: 'shop', scopeId: 'B', permissions: ['ORDERS:LIST'] },
      { scopeType: 'shop', scopeId: 'A', permissions: ['ORDERS:EXPORT'], validUntil: '2020-01-01' },
    ],
  }

  it('checks the requested operation at the actual shop, including expiry', () => {
    const a = { scopeType: 'shop', scopeId: 'A' }
    const b = { scopeType: 'shop', scopeId: 'B' }
    expect(canActionAccess(account, 'ORDERS:UPDATE_ADDRESS', false, a)).toBe(true)
    expect(canActionAccess(account, 'ORDERS:UPDATE_ADDRESS', true, b)).toBe(false)
    expect(canActionAccess(account, 'ORDERS:UPDATE_QUANTITY', true, a)).toBe(false)
    expect(canActionAccess(account, 'ORDERS:EXPORT', true, a)).toBe(false)
    expect(canActionAccess({ actionRbac: false }, 'ORDERS:EXPORT', true)).toBe(true)
  })

  it('does not combine list and export grants from different shops', () => {
    const required = ['ORDERS:LIST', 'ORDERS:EXPORT']
    expect(canAccessTogether(account, required, true)).toBe(false)
    const split = {
      ...account,
      scopes: [
        ...account.scopes,
        { scopeType: 'shop', scopeId: 'A', permissions: ['ORDERS:EXPORT'] },
      ],
    }
    expect(canAccessTogether(split, required, true)).toBe(false)
    const combined = { ...split, permissions: ['ORDERS:LIST'] }
    expect(canAccessTogether(combined, required, false)).toBe(true)
    expect(canAccessTogether(combined, required, false, { scopeType: 'shop', scopeId: 'B' })).toBe(
      false,
    )
  })

  it('separates finance ledger reads from imports and vendor subpages', () => {
    const ledger = new Set(['FINANCE_IMPORTS:READ_TRANSACTIONS'])
    expect(canOpenActionPage('/portal/finance/transactions', ledger)).toBe(true)
    expect(canOpenActionPage('/portal/integrations', ledger)).toBe(false)
    expect(canOpenActionPage('/portal/vendors?tab=products', new Set(['VENDORS:LIST']))).toBe(false)
    expect(
      canOpenActionPage('/portal/vendors?tab=migration', new Set(['VENDOR_MIGRATION:READ'])),
    ).toBe(true)
  })

  it('opens Design Files for either file list grant and rejects task-only access', () => {
    expect(canOpenActionPage('/portal/design/files', new Set(['DESIGN:LIST_PSD']))).toBe(true)
    expect(canOpenActionPage('/portal/design/files', new Set(['DESIGN:LIST_FILES']))).toBe(true)
    expect(canOpenActionPage('/portal/design/files', new Set(['DESIGN:LIST']))).toBe(false)
  })

  it('does not grant a module from a sibling action', () => {
    expect(canOpenActionPage('/portal/orders', new Set(['ORDERS:WRITE']))).toBe(false)
    expect(canOpenActionPage('/portal/orders', new Set(['ORDERS:LIST']))).toBe(true)
    expect(canOpenActionPage('/auth/accounts/user/access', new Set(['ACCOUNTS:LIST']))).toBe(false)
    expect(canOpenActionPage('/portal/dashboard', new Set(['DASHBOARD:READ_LISTINGS']))).toBe(true)
  })
})
