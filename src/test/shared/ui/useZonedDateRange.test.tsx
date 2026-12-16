import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  dateRangeToCalendarDays,
  getDefaultCalendarRange,
  normalizeCalendarRange,
  useReportTimeZone,
  useZonedDateRange,
  useZonedPage,
} from '@/shared/theme/useReportTimeZone'

const vn = 'Asia/Ho_Chi_Minh'
const amz = 'America/Los_Angeles'

describe('report calendar ranges', () => {
  it('resets pagination when the selected zone changes', () => {
    const { result } = renderHook(() => useZonedPage())
    act(() => result.current[1](3))
    expect(result.current[0]).toBe(3)
    act(() => useReportTimeZone.getState().setTimeZone(amz))
    expect(result.current[0]).toBe(1)
    act(() => useReportTimeZone.getState().setTimeZone(vn))
    expect(result.current[0]).toBe(1)
  })

  afterEach(() => {
    vi.useRealTimers()
    act(() => useReportTimeZone.getState().setTimeZone(vn))
  })

  it('rebuilds the default range in the selected zone even across a month boundary', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T02:00:00Z'))
    expect(getDefaultCalendarRange(7, vn)).toEqual({ dateFrom: '2026-11-25', dateTo: '2026-12-01' })
    const { result } = renderHook(() => useZonedDateRange(7))
    act(() => useReportTimeZone.getState().setTimeZone(amz))
    expect(result.current.dates).toEqual({
      dateFrom: '2026-11-24T08:00:00.000Z',
      dateTo: '2026-12-01T07:59:59.999Z',
    })
  })

  it('keeps manually selected dates across DST and preserves an explicit clear', () => {
    const { result } = renderHook(() => useZonedDateRange(7))
    act(() =>
      result.current.setDates({
        dateFrom: '2026-03-07T17:00:00.000Z',
        dateTo: '2026-03-08T16:59:59.999Z',
      }),
    )
    act(() => useReportTimeZone.getState().setTimeZone(amz))
    expect(result.current.dates).toEqual({
      dateFrom: '2026-03-08T08:00:00.000Z',
      dateTo: '2026-03-09T06:59:59.999Z',
    })
    act(() => result.current.setDates({}))
    act(() => useReportTimeZone.getState().setTimeZone(vn))
    expect(result.current.dates).toEqual({})
  })

  it('recovers whole days from old URLs without reinterpreting partial timestamps', () => {
    const days = { dateFrom: '2026-11-29', dateTo: '2026-12-05' }
    expect(
      normalizeCalendarRange(
        {
          dateFrom: '2026-11-28T17:00:00.000Z',
          dateTo: '2026-12-05T16:59:59.999Z',
        },
        amz,
      ),
    ).toEqual(days)
    expect(
      normalizeCalendarRange(
        {
          dateFrom: '2026-11-01T07:00:00.000Z',
          dateTo: '2026-11-02T07:59:59.999Z',
        },
        vn,
      ),
    ).toEqual({ dateFrom: '2026-11-01', dateTo: '2026-11-01' })
    const partial = { dateFrom: '2026-12-05T13:30:00Z', dateTo: '2026-12-06T04:00:00Z' }
    expect(normalizeCalendarRange(partial, vn)).toEqual(partial)
    expect(dateRangeToCalendarDays(days, amz)).toEqual(days)
  })
})
