import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import dayjs from 'dayjs'
import { describe, expect, it, vi } from 'vitest'

import i18n from '@/shared/i18n/i18n'
import { dateRangeToCalendarDays, resolveCalendarDateRange } from '@/shared/theme/useReportTimeZone'
import {
  DateRangePicker,
  type DateRangePickerProps,
  getDateRangePreset,
  getDefaultDateRange,
  serializeDateRange,
} from '@/shared/ui/DateRangePicker'

describe('DateRangePicker', () => {
  const initial = { dateFrom: '2026-12-08', dateTo: '2026-12-14' }

  async function openPicker(props: DateRangePickerProps = {}) {
    await i18n.changeLanguage('en')
    const onChange = vi.fn()
    render(<DateRangePicker value={initial} onChange={onChange} {...props} />)
    const input = screen.getByPlaceholderText('Start date')
    fireEvent.mouseDown(input)
    fireEvent.click(input)
    await screen.findByLabelText('December 2026')
    return onChange
  }

  it('previews a cross-year range on desktop and applies it once in the requested timezone', async () => {
    const onChange = await openPicker({ timeZone: 'Asia/Ho_Chi_Minh' })
    expect(screen.getByLabelText('January 2027')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('31/12/2026'))
    expect(screen.getByText('Apply').closest('button')).toBeDisabled()
    fireEvent.click(screen.getByLabelText('02/01/2027'))
    expect(screen.getByText('3 days')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Apply'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      dateFrom: '2026-12-30T17:00:00.000Z',
      dateTo: '2027-01-02T16:59:59.999Z',
    })
  })

  it.each([
    ['America/Los_Angeles', '2026-03-08T08:00:00.000Z', '2026-03-09T06:59:59.999Z'],
    ['Asia/Ho_Chi_Minh', '2026-03-08T17:00:00.000Z', '2026-03-09T16:59:59.999Z'],
  ])('selects the full previous calendar day in %s', async (timeZone, dateFrom, dateTo) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-03-10T02:00:00Z'))
      const onChange = await openPicker({ timeZone })
      fireEvent.click(screen.getByRole('button', { name: 'Yesterday' }))
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(screen.getByText('Apply'))
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ dateFrom, dateTo })
    } finally {
      vi.useRealTimers()
    }
  })

  it('discards preset changes on cancel and only clears the draft until Apply', async () => {
    const onChange = await openPicker()
    fireEvent.click(screen.getByText('Last 30 days'))
    expect(screen.getByText('30 days')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => expect(screen.getByPlaceholderText('Start date')).toHaveValue('08/12/2026'))
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    fireEvent.click(await screen.findByText('Clear dates'))
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Apply'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({})
  })

  it('clears an applied filter from the trigger', async () => {
    const onChange = await openPicker()
    fireEvent.click(screen.getByLabelText('Clear'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith({})
  })

  it('respects disabled dates, month navigation and a non-clearable range', async () => {
    const onChange = await openPicker({
      allowClear: false,
      disabledDate: (date) => date.isAfter('2026-12-14', 'day'),
    })
    expect(screen.queryByText('Clear dates')).not.toBeInTheDocument()
    expect(screen.getByLabelText('15/12/2026')).toBeDisabled()
    fireEvent.click(screen.getByLabelText('Previous month'))
    fireEvent.click(screen.getByLabelText('30/11/2026'))
    fireEvent.keyDown(screen.getByPlaceholderText('Start date'), { key: 'Escape' })
    await waitFor(() => expect(screen.getByPlaceholderText('Start date')).toHaveValue('08/12/2026'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('moves keyboard focus by day and week and exits the panel without applying', async () => {
    const onChange = await openPicker()
    fireEvent.keyDown(screen.getByPlaceholderText('Start date'), { key: 'ArrowDown' })
    expect(screen.getByLabelText('08/12/2026')).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(screen.getByLabelText('16/12/2026')).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('allows typing a range, then commits on Enter', async () => {
    const onChange = await openPicker()
    const input = screen.getByPlaceholderText('Start date')
    fireEvent.change(input, { target: { value: '02/12/2026' } })
    const end = screen.getByPlaceholderText('End date')
    fireEvent.change(end, { target: { value: '04/12/2026' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.keyDown(end, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledExactlyOnceWith(
      serializeDateRange([dayjs('2026-12-02'), dayjs('2026-12-04')]),
    )
  })

  it('uses one month on mobile and commits the second tap or a shortcut immediately', async () => {
    const match = window.matchMedia
    const media = vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...match(query),
      matches: query === '(max-width: 679px)',
    }))
    try {
      const onChange = await openPicker()
      expect(screen.queryByLabelText('January 2027')).not.toBeInTheDocument()
      expect(screen.queryByText('Apply')).not.toBeInTheDocument()
      fireEvent.click(screen.getByLabelText('25/12/2026'))
      expect(onChange).not.toHaveBeenCalled()
      fireEvent.click(screen.getByLabelText('Next month'))
      fireEvent.click(screen.getByLabelText('03/01/2027'))
      expect(onChange).toHaveBeenCalledExactlyOnceWith(
        serializeDateRange([dayjs('2026-12-25'), dayjs('2027-01-03')]),
      )
      fireEvent.click(screen.getByPlaceholderText('Start date'))
      fireEvent.click(await screen.findByText('Today'))
      expect(onChange).toHaveBeenLastCalledWith(getDefaultDateRange(1))
      fireEvent.click(screen.getByPlaceholderText('Start date'))
      fireEvent.click(await screen.findByText('Yesterday'))
      expect(onChange).toHaveBeenLastCalledWith(getDefaultDateRange(1, dayjs().subtract(1, 'day')))
    } finally {
      media.mockRestore()
    }
  })

  it('uses Vietnam calendar boundaries independently of browser timezone', () => {
    const march = { dateFrom: '2026-03-07', dateTo: '2026-03-07' }
    const expected = {
      dateFrom: '2026-03-06T17:00:00.000Z',
      dateTo: '2026-03-07T16:59:59.999Z',
    }
    expect(resolveCalendarDateRange(march, 'Asia/Ho_Chi_Minh')).toEqual(expected)
    expect(getDefaultDateRange(1, dayjs('2026-03-07T12:00:00Z'), 'Asia/Ho_Chi_Minh')).toEqual(
      expected,
    )
    expect(
      serializeDateRange([dayjs('2026-11-21'), dayjs('2026-11-27')], 'Asia/Ho_Chi_Minh'),
    ).toEqual({
      dateFrom: '2026-11-20T17:00:00.000Z',
      dateTo: '2026-11-27T16:59:59.999Z',
    })
    expect(getDefaultDateRange(1, dayjs('2026-11-26T20:00:00Z'), 'Asia/Ho_Chi_Minh')).toEqual({
      dateFrom: '2026-11-26T17:00:00.000Z',
      dateTo: '2026-11-27T16:59:59.999Z',
    })
  })
  it('keeps a saved calendar day selected across zones and uses the 25-hour Pacific day', () => {
    expect(
      resolveCalendarDateRange(
        { dateFrom: '2026-10-25', dateTo: '2026-10-25' },
        'America/Los_Angeles',
      ),
    ).toEqual({
      dateFrom: '2026-10-25T07:00:00.000Z',
      dateTo: '2026-10-26T06:59:59.999Z',
    })
    const vietnam = { dateFrom: '2026-10-31T17:00:00.000Z', dateTo: '2026-11-01T16:59:59.999Z' }
    const saved = dateRangeToCalendarDays(vietnam, 'Asia/Ho_Chi_Minh')
    expect(saved).toEqual({ dateFrom: '2026-11-01', dateTo: '2026-11-01' })
    expect(resolveCalendarDateRange(saved, 'America/Los_Angeles')).toEqual({
      dateFrom: '2026-11-01T07:00:00.000Z',
      dateTo: '2026-11-02T07:59:59.999Z',
    })
    expect(resolveCalendarDateRange(vietnam, 'America/Los_Angeles')).toEqual(vietnam)
  })

  it('provides inclusive one, seven, and thirty-day presets', () => {
    const today = dayjs('2026-09-06T12:00:00')

    expect(getDateRangePreset(1, today).map((date) => date.format('YYYY-MM-DD'))).toEqual([
      '2026-09-06',
      '2026-09-06',
    ])
    expect(getDateRangePreset(7, today).map((date) => date.format('YYYY-MM-DD'))).toEqual([
      '2026-08-31',
      '2026-09-06',
    ])
    expect(getDateRangePreset(30, today).map((date) => date.format('YYYY-MM-DD'))).toEqual([
      '2026-08-08',
      '2026-09-06',
    ])
  })

  it('renders UTC filter boundaries as local calendar dates', async () => {
    await i18n.changeLanguage('en')
    render(
      <DateRangePicker
        aria-label="Created range"
        value={{
          dateFrom: dayjs('2026-07-05').startOf('day').toISOString(),
          dateTo: dayjs('2026-07-07').endOf('day').toISOString(),
        }}
      />,
    )

    expect(screen.getByPlaceholderText('Start date')).toHaveValue('05/07/2026')
    expect(screen.getByPlaceholderText('End date')).toHaveValue('07/07/2026')
  })

  it('serializes selected local days to inclusive UTC boundaries', () => {
    const result = serializeDateRange([dayjs('2026-07-05T12:00:00'), dayjs('2026-07-07T12:00:00')])

    expect(dayjs(result.dateFrom).format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-07-05 00:00:00.000')
    expect(dayjs(result.dateTo).format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-07-07 23:59:59.999')
  })

  it('provides default date range of 7 days (last 1 week)', () => {
    const today = dayjs('2026-09-06T12:00:00')
    const result = getDefaultDateRange(7, today)

    expect(dayjs(result.dateFrom).format('YYYY-MM-DD')).toBe('2026-08-31')
    expect(dayjs(result.dateTo).format('YYYY-MM-DD')).toBe('2026-09-06')
    expect(dayjs(result.dateTo).diff(dayjs(result.dateFrom), 'day')).toBe(6)
  })
})
