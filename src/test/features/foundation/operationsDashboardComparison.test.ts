import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import { getDashboardComparisonRange } from '@/features/foundation/operationsDashboardFormatters'

const today = dayjs('2026-04-30')

describe('getDashboardComparisonRange', () => {
  it.each([
    ['2026-04-30', '2026-04-30', '2026-04-29', '2026-04-29'],
    ['2026-04-24', '2026-04-30', '2026-04-17', '2026-04-23'],
    ['2026-04-01', '2026-04-30', '2026-03-02', '2026-03-31'],
    ['2026-04-05', '2026-04-14', '2026-03-26', '2026-04-04'],
    ['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28'],
    ['2026-02-01', '2026-03-31', '2025-12-01', '2026-01-31'],
  ])('compares %s through %s against %s through %s', (from, to, priorFrom, priorTo) => {
    const currentFrom = dayjs(from).startOf('day')
    const currentTo = dayjs(to).endOf('day')
    expect(
      getDashboardComparisonRange(currentFrom.toISOString(), currentTo.toISOString(), today),
    ).toEqual({
      dateFrom: dayjs(priorFrom).startOf('day').toISOString(),
      dateTo: dayjs(priorTo).endOf('day').toISOString(),
    })
  })

  it('does not fetch a comparison for an incomplete or reversed selection', () => {
    expect(getDashboardComparisonRange('2026-04-30')).toBeNull()
    expect(getDashboardComparisonRange('2026-04-30', '2026-04-01')).toBeNull()
  })
})
