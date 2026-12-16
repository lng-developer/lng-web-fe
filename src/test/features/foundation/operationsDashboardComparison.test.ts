import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'

import { buildChannelSplits } from '@/features/foundation/operationsDashboardFinance'
import {
  buildDashboardListingsLink,
  buildDashboardOrdersLink,
  formatSalesChannel,
  getDashboardComparisonRange,
  getPreviousMonthMtdRange,
} from '@/features/foundation/operationsDashboardFormatters'

const today = dayjs('2026-04-30')

describe('getDashboardComparisonRange', () => {
  it('keeps Vietnam comparison days contiguous when the browser observes Pacific DST', () => {
    expect(
      getDashboardComparisonRange(
        '2026-03-07T17:00:00.000Z',
        '2026-03-08T16:59:59.999Z',
        today,
        'Asia/Ho_Chi_Minh',
      ),
    ).toEqual({
      dateFrom: '2026-03-06T17:00:00.000Z',
      dateTo: '2026-03-07T16:59:59.999Z',
    })
  })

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

describe('getPreviousMonthMtdRange', () => {
  it('clamps March 31 to February 28 of the previous month', () => {
    const range = getPreviousMonthMtdRange(dayjs('2026-03-31'))
    expect(range.month).toBe('2026-02')
    expect(range.endDayKey).toBe('2026-02-28')
    expect(range.dateFrom).toBe(dayjs('2026-02-01').startOf('day').toISOString())
    expect(range.dateTo).toBe(dayjs('2026-02-28').endOf('day').toISOString())
  })

  it('compares December 14 against November 1 through November 14', () => {
    const range = getPreviousMonthMtdRange(dayjs('2026-12-14'))
    expect(range.month).toBe('2026-11')
    expect(range.endDayKey).toBe('2026-11-14')
    expect(range.dateFrom).toBe(dayjs('2026-11-01').startOf('day').toISOString())
    expect(range.dateTo).toBe(dayjs('2026-11-14').endOf('day').toISOString())
  })
})

describe('dashboard navigation link builders', () => {
  it('omits salesChannelCode when ALL is selected and omits empty date params', () => {
    const from = '2026-12-08T00:00:00.000Z'
    const to = '2026-12-14T23:59:59.999Z'
    const allUrl = new URL(buildDashboardOrdersLink('ALL', from, to), 'http://localhost')
    expect(allUrl.pathname).toBe('/portal/orders')
    expect(allUrl.searchParams.get('salesChannelCode')).toBeNull()
    expect(allUrl.searchParams.get('dateFrom')).toBe(from)
    expect(allUrl.searchParams.get('dateTo')).toBe(to)

    const channelOnlyUrl = new URL(buildDashboardOrdersLink('AMAZON'), 'http://localhost')
    expect(channelOnlyUrl.pathname).toBe('/portal/orders')
    expect(channelOnlyUrl.searchParams.get('salesChannelCode')).toBe('amazon')
    expect(channelOnlyUrl.searchParams.get('dateFrom')).toBeNull()
    expect(channelOnlyUrl.searchParams.get('dateTo')).toBeNull()

    expect(buildDashboardOrdersLink('ALL')).toBe('/portal/orders')
  })

  it('routes listings link to catalog for ALL and channel page for specific channel', () => {
    expect(buildDashboardListingsLink('ALL')).toBe('/portal/catalog')
    expect(buildDashboardListingsLink('ETSY')).toBe('/portal/listing/etsy')
    expect(buildDashboardListingsLink('AMAZON')).toBe('/portal/listing/amazon')
  })
})

describe('formatSalesChannel and buildChannelSplits', () => {
  it('formats TIKTOK_SHOP cleanly and preserves channel code and currency separation', () => {
    expect(formatSalesChannel('TIKTOK_SHOP')).toBe('TikTok Shop')
    expect(formatSalesChannel('AMAZON')).toBe('Amazon')

    const splits = buildChannelSplits([
      { salesChannelCode: 'AMAZON', currency: 'USD', amount: 12000 },
      { salesChannelCode: 'TIKTOK_SHOP', currency: 'USD', amount: 3000 },
      { salesChannelCode: 'ETSY', currency: 'EUR', amount: 5000 },
    ])

    expect(splits).toEqual([
      {
        currency: 'USD',
        total: 150,
        data: [
          { code: 'AMAZON', name: 'Amazon', value: 120 },
          { code: 'TIKTOK_SHOP', name: 'TikTok Shop', value: 30 },
        ],
      },
      {
        currency: 'EUR',
        total: 50,
        data: [{ code: 'ETSY', name: 'Etsy', value: 50 }],
      },
    ])
  })
})
