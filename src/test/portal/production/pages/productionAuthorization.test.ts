import { describe, expect, it } from 'vitest'
import { isForbiddenProductionError } from '@/features/portal/production/pages/productionAuthorization'

describe('production authorization errors', () => {
  it('identifies only forbidden responses', () => {
    expect(isForbiddenProductionError({ response: { status: 403 } })).toBe(true)
    expect(isForbiddenProductionError({ response: { status: 500 } })).toBe(false)
    expect(isForbiddenProductionError(null)).toBe(false)
  })
})
