import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, expect, it, vi } from 'vitest'

import { hrKeys } from '@/features/hr/api/hrKeys'
import type { HrDashboard } from '@/features/hr/api/hrTimeApi'
import { HrOverviewPage } from '@/features/hr/pages/HrOverviewPage'

afterEach(() => {
  vi.restoreAllMocks()
})

it('shows the full day-first date in the attendance trend tooltip', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 800, 280),
  )

  const attendance = {
    records: 7,
    present: 7,
    late: 4,
    absent: 0,
    onLeave: 0,
    missingCheckOuts: 0,
    coverageRate: 100,
  }
  const queryClient = new QueryClient()
  queryClient.setQueryData<HrDashboard>(hrKeys.overviewDashboard(7), {
    date: '2026-12-08',
    employees: { total: 7, active: 7, probation: 0, onLeave: 0 },
    attendance: { ...attendance, expectedEmployees: 7 },
    approvals: {
      pendingLeaves: 0,
      pendingOvertimes: 0,
      totalPending: 0,
      approvedOvertimesToday: 0,
    },
    attendanceTrend: [{ ...attendance, date: '2026-12-02' }],
  })

  render(
    <QueryClientProvider client={queryClient}>
      <App>
        <HrOverviewPage />
      </App>
    </QueryClientProvider>,
  )

  const chart = screen.getByRole('application')
  expect(within(chart).getByText('02/12')).toBeVisible()
  fireEvent.focus(chart)
  expect(await screen.findByRole('status')).toHaveTextContent('02/12/2026')
})
