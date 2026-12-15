import { fireEvent, render, screen, within } from '@testing-library/react'
import dayjs from 'dayjs'
import { expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { AdminAttendanceAdjustmentModal } from '@/features/hr/pages/Attendance/AdminAttendanceAdjustmentModal'

it('names the missing punch in the current record and day status fields', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 12))
  render(
    <AppProviders>
      <AdminAttendanceAdjustmentModal
        open
        currentMonth={dayjs('2026-12-01')}
        profiles={[
          {
            id: 'profile-1',
            employeeCode: 'EMP-1',
            fullName: 'Jane Nguyen',
            departmentId: null,
            teamId: null,
            status: 'ACTIVE',
            onboardingStatus: 'READY',
            isDeleted: false,
          },
        ]}
        existingAttendanceRecords={[
          {
            id: 'attendance-1',
            profileId: 'profile-1',
            workDateKey: '2026-12-09',
            status: 'ERROR',
            workDayValue: 0,
            checkInAt: new Date(2026, 11, 9, 7, 53).toISOString(),
            checkOutAt: null,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            workedMinutes: 0,
          },
        ]}
        onClose={() => undefined}
      />
    </AppProviders>,
  )

  const modal = within(await screen.findByRole('dialog'))
  fireEvent.click(modal.getByRole('tab', { name: /work & leave days/i }))

  expect(await modal.findAllByText('Missing check-out')).toHaveLength(2)
  expect(modal.queryByText('ERROR')).not.toBeInTheDocument()
})
