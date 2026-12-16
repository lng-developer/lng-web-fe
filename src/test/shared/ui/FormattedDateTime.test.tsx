import { render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DEFAULT_REPORT_TIMEZONE, useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { FormattedDateTime } from '@/shared/ui/FormattedDateTime'

afterEach(() => useReportTimeZone.getState().setTimeZone(DEFAULT_REPORT_TIMEZONE))

it('shows a marketplace calendar day without inventing a time or relative age', () => {
  useReportTimeZone.getState().setTimeZone('America/Los_Angeles')
  const { container } = render(<FormattedDateTime value="2026-12-05" format="YYYY-MM-DD" />)
  expect(container.textContent).toBe('2026-12-05')
})

it('converts an actual timestamp to the selected zone', () => {
  useReportTimeZone.getState().setTimeZone('America/Los_Angeles')
  render(<FormattedDateTime value="2026-12-05T00:00:00Z" format="YYYY-MM-DD HH:mm" />)
  expect(screen.getByText('2026-12-04 16:00')).toBeInTheDocument()
})
