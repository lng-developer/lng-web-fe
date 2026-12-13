import { describe, expect, it } from 'vitest'

import { formatImportedAmount } from '@/features/portal/finance/components/financeFormatters'

describe('imported amounts', () => {
  it.each([null, undefined, '', '   ', 'invalid', false, Infinity])(
    'does not invent a zero for %s',
    (value) => {
      expect(formatImportedAmount(value)).toBe('—')
    },
  )

  it('retains zeros, negative amounts and currency codes in imported minor units', () => {
    expect(formatImportedAmount(0)).toBe('0.00 USD')
    expect(formatImportedAmount('-312')).toBe('-3.12 USD')
    expect(formatImportedAmount(150000, 'VND')).toBe('1500.00 VND')
  })
})
