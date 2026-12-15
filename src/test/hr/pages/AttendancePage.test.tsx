import { MemoryRouter } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { loadEmployeeProfiles } from '@/features/hr/api/hrApi'
import {
  adjustAttendance,
  type Attendance,
  listAttendance,
  listAttendanceMatrix,
  listLeaveBalances,
  listMyAttendance,
} from '@/features/hr/api/hrTimeApi'
import { AttendancePage } from '@/features/hr/pages/Attendance/AttendancePage'
import { setGlobalPermissions, setPermissions, setRoles } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/hrApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/hrApi')>()),
  loadEmployeeProfiles: vi.fn(),
}))

vi.mock('@/features/hr/api/hrTimeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/hrTimeApi')>()),
  adjustAttendance: vi.fn(),
  listAttendance: vi.fn(),
  listAttendanceMatrix: vi.fn(),
  listLeaveBalances: vi.fn(),
  listMyAttendance: vi.fn(),
}))

describe('AttendancePage', () => {
  beforeEach(async () => {
    queryClient.clear()
    vi.clearAllMocks()
    queryClient.setDefaultOptions({ queries: { retry: false } })
    setPermissions(['HR_ATTENDANCE:READ', 'HR_ATTENDANCE:WRITE'])
    await i18n.changeLanguage('en')
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 100, totalPages: 0 },
    })
    vi.mocked(listLeaveBalances).mockResolvedValue([])
    vi.mocked(listAttendanceMatrix).mockResolvedValue({})
    vi.mocked(listAttendance).mockResolvedValue({
      items: [],
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
    })
    vi.mocked(listMyAttendance).mockResolvedValue({
      items: [],
      capabilities: { checkIn: true, checkOut: false },
    })
  })

  afterEach(() => {
    cleanup()
    setPermissions([])
    setRoles([])
  })

  it('shows device controls only to a global attendance manager', async () => {
    setPermissions(['HR_ATTENDANCE:MANAGE'])
    setGlobalPermissions([])
    const view = render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: /Attendance device sync/ })).not.toBeInTheDocument()
    view.unmount()
    setGlobalPermissions(['HR_ATTENDANCE:MANAGE'])
    const allowed = render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('button', { name: /Attendance device sync/ })).toBeVisible()
    allowed.unmount()
    setGlobalPermissions([])
  })

  it('places check-in and check-out actions in the attendance table header', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const tableTitle = await screen.findByRole('heading', { name: 'My attendance' })
    const tableHeader = tableTitle.closest('.ant-card-head')

    expect(tableHeader).not.toBeNull()
    expect(
      within(tableHeader as HTMLElement).getByRole('button', { name: /Check in$/ }),
    ).toBeVisible()
    expect(
      within(tableHeader as HTMLElement).getByRole('button', { name: /Check out$/ }),
    ).toBeVisible()
  })

  it('formats durations and work-day values in the summary, table and day details', async () => {
    await i18n.changeLanguage('vi')
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [
        {
          id: 'prof-1',
          employeeCode: 'E001',
          fullName: 'Test employee',
          departmentId: null,
          teamId: null,
          status: 'ACTIVE',
          onboardingStatus: 'READY',
          isDeleted: false,
        },
      ],
      pagination: { total: 1, page: 1, limit: 100, totalPages: 1 },
    })
    vi.mocked(listAttendance).mockResolvedValue({
      items: [
        {
          id: 'att-1',
          profileId: 'prof-1',
          workDateKey: '2026-12-11',
          status: 'PRESENT',
          workDayValue: 0.9688,
          checkInAt: '2026-12-11T01:01:08Z',
          checkOutAt: '2026-12-11T10:33:42Z',
          lateMinutes: 438,
          earlyLeaveMinutes: 61,
          workedMinutes: 482,
        },
      ],
      pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByText('1 lần (7 giờ 18 phút)')).toBeVisible()

    fireEvent.click(screen.getByText('Bảng dòng'))
    const workDay = await screen.findByText('0.97 công')
    const attendanceRow = within(workDay.closest('tr')!)
    expect(attendanceRow.getByText('Muộn 7 giờ 18 phút')).toBeVisible()
    expect(attendanceRow.getByText('8 giờ 2 phút')).toBeVisible()
    fireEvent.click(workDay)
    const details = within(await screen.findByRole('dialog'))
    expect(details.getByText('0.97 công')).toBeVisible()
    expect(details.getByText('7 giờ 18 phút')).toBeVisible()
    expect(details.getByText('1 giờ 1 phút')).toBeVisible()
    expect(details.getByText('8 giờ 2 phút')).toBeVisible()
    expect(details.queryByRole('button', { name: /Điều chỉnh chấm công/ })).toBeNull()
  })

  it('keeps an edited check-in through the clock tick and opens the saved record outside the exception filter', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    setRoles(['SUPER_ADMIN'])
    const attendance = {
      id: 'att-1',
      profileId: 'prof-1',
      employee: { fullName: 'Jane Nguyen' },
      workDateKey: '2026-12-11',
      status: 'ERROR',
      workDayValue: 0,
      checkInAt: new Date(2026, 11, 11, 8, 1, 8).toISOString(),
      checkOutAt: null,
      lateMinutes: 1,
      earlyLeaveMinutes: 0,
      workedMinutes: 0,
      capabilities: { adjust: true },
    }
    let listedAttendance: Attendance = attendance
    vi.mocked(listAttendance).mockImplementation(async () => ({
      items: [listedAttendance],
      pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
    }))
    const correctedCheckIn = new Date(2026, 11, 11, 8, 0, 8).toISOString()
    const correctedCheckOut = new Date(2026, 11, 11, 17, 30).toISOString()
    vi.mocked(adjustAttendance).mockImplementation(async () => {
      listedAttendance = {
        ...attendance,
        status: 'PRESENT',
        lateMinutes: 0,
        checkInAt: correctedCheckIn,
        checkOutAt: correctedCheckOut,
      }
      return { ...listedAttendance, employee: null, capabilities: undefined }
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByText('Table', { exact: true }))
    fireEvent.click(screen.getByRole('button', { name: /filter exceptions/i }))
    fireEvent.click(await screen.findByRole('cell', { name: 'Missing check-out' }))
    const details = within(await screen.findByRole('dialog'))
    expect(details.getByText('Missing check-out')).toBeVisible()
    fireEvent.click(await screen.findByRole('button', { name: /Adjust attendance$/ }))

    const title = await screen.findByText('Adjust Attendance Log')
    const editor = within(title.closest<HTMLElement>('[role="dialog"]')!)
    const checkIn = editor.getByLabelText('Check-in time')
    expect(checkIn).toHaveValue('11/12/2026 08:01')
    fireEvent.click(checkIn)
    const confirm = await screen.findByRole('button', { name: /^ok$/i })
    const zeroMinute = confirm
      .closest('.ant-picker-panel-container')!
      .querySelector('[data-type="minute"] [data-value="0"]')!
    fireEvent.click(zeroMinute)
    expect(checkIn).toHaveValue('11/12/2026 08:00')

    act(() => vi.advanceTimersByTime(1000))

    expect(checkIn).toHaveValue('11/12/2026 08:00')
    fireEvent.click(confirm)
    const checkOut = editor.getByLabelText('Check-out time')
    expect(checkOut).toHaveValue('')
    fireEvent.focus(checkOut)
    fireEvent.change(checkOut, { target: { value: '11/12/2026 17:30' } })
    fireEvent.keyDown(checkOut, { key: 'Enter' })
    fireEvent.blur(checkOut)
    fireEvent.change(editor.getByLabelText('Adjustment reason'), {
      target: { value: 'Missing check-out confirmed' },
    })
    fireEvent.click(editor.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(adjustAttendance).toHaveBeenCalledWith(attendance.id, {
        checkInAt: correctedCheckIn,
        checkOutAt: correctedCheckOut,
        reason: 'Missing check-out confirmed',
      }),
    )
    const savedPunch = await screen.findByText('17:30:00')
    const savedDrawer = within(savedPunch.closest<HTMLElement>('[role="dialog"]')!)
    expect(savedDrawer.getByText(/Jane Nguyen.*11\/12\/2026/)).toBeVisible()
    expect(savedDrawer.getByText('Present')).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByRole('cell', { name: 'Missing check-out' })).toBeNull(),
    )
    fireEvent.click(savedDrawer.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'View last adjusted record' }))
    expect(await screen.findByText('17:30:00')).toBeVisible()
  }, 10_000)

  it('adjusts selected rows on their own dates and retries only the failed row', async () => {
    setRoles(['SUPER_ADMIN'])
    const selectedRecords: Attendance[] = [8, 9].map((day) => ({
      id: `attendance-${day}`,
      profileId: 'prof-1',
      employee: { fullName: 'Jane Nguyen' },
      workDateKey: `2026-12-0${day}`,
      status: 'ERROR',
      workDayValue: 0,
      checkInAt: new Date(2026, 11, day, 8, 4).toISOString(),
      checkOutAt: null,
      lateMinutes: 4,
      earlyLeaveMinutes: 0,
      workedMinutes: 0,
    }))
    vi.mocked(listAttendance).mockImplementation(async () => ({
      items: [...selectedRecords],
      pagination: { total: 2, page: 1, limit: 20, totalPages: 1 },
    }))
    let failSecondRecord = true
    vi.mocked(adjustAttendance).mockImplementation(async (id, input) => {
      if (id === 'attendance-9' && failSecondRecord) throw new Error('Attendance changed')
      const index = selectedRecords.findIndex((item) => item.id === id)
      const updated = { ...selectedRecords[index], ...input, status: 'PRESENT' }
      selectedRecords[index] = updated
      return updated
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByText('Table', { exact: true }))
    const firstRow = await screen.findByRole('row', { name: /08\/12\/2026/ })
    const secondRow = screen.getByRole('row', { name: /09\/12\/2026/ })
    fireEvent.click(within(firstRow).getByRole('checkbox'))
    fireEvent.click(within(secondRow).getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Bulk Adjust (2)' }))
    const title = await screen.findByText('Adjust selected attendance records')
    const editor = within(title.closest<HTMLElement>('[role="dialog"]')!)

    const checkOut = editor.getByLabelText('Check-out time')
    fireEvent.focus(checkOut)
    fireEvent.change(checkOut, { target: { value: '17:30' } })
    fireEvent.keyDown(checkOut, { key: 'Enter' })
    fireEvent.blur(checkOut)
    const reason = 'Confirmed missing check-outs'
    fireEvent.change(editor.getByLabelText('Adjustment Reason'), { target: { value: reason } })
    const button = editor.getByRole('button', { name: 'Save selected records' })
    fireEvent.click(button)

    expect(await editor.findByText('Saved 1/2 attendance records.')).toBeVisible()
    expect(adjustAttendance).toHaveBeenCalledWith('attendance-8', {
      checkOutAt: new Date(2026, 11, 8, 17, 30).toISOString(),
      reason,
    })
    expect(adjustAttendance).toHaveBeenCalledWith('attendance-9', {
      checkOutAt: new Date(2026, 11, 9, 17, 30).toISOString(),
      reason,
    })
    await waitFor(() => expect(within(firstRow).getByText('17:30:00')).toBeVisible())

    failSecondRecord = false
    fireEvent.click(button)

    await waitFor(() => expect(within(secondRow).getByText('17:30:00')).toBeVisible())
    expect(vi.mocked(adjustAttendance).mock.calls.map(([id]) => id)).toEqual([
      'attendance-8',
      'attendance-9',
      'attendance-9',
    ])
  }, 15_000)

  it("keeps Personal attendance on the employee's own records when they can read team attendance", async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage />
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(listMyAttendance).toHaveBeenCalledWith(
        expect.objectContaining({ dateFrom: expect.any(String), dateTo: expect.any(String) }),
        expect.any(AbortSignal),
      ),
    )

    expect(listAttendance).not.toHaveBeenCalled()
    expect(listAttendanceMatrix).not.toHaveBeenCalled()
    expect(listLeaveBalances).not.toHaveBeenCalled()
  })

  it('cancels the previous team requests when the selected team changes', async () => {
    const teamAttendance = vi.mocked(listAttendance)
    const teamMatrix = vi.mocked(listAttendanceMatrix)
    teamAttendance.mockImplementationOnce(() => new Promise(() => undefined))
    teamMatrix.mockImplementationOnce(() => new Promise(() => undefined))
    const attendanceView = (teamId: string) => (
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="team" teamId={teamId} />
        </AppProviders>
      </MemoryRouter>
    )

    const { rerender } = render(attendanceView('team-sales'))
    await waitFor(() => {
      expect(teamAttendance).toHaveBeenCalledWith(
        expect.objectContaining({ teamId: 'team-sales' }),
        expect.any(AbortSignal),
      )
      expect(teamMatrix).toHaveBeenCalledWith(
        expect.objectContaining({ teamId: 'team-sales' }),
        expect.any(AbortSignal),
      )
    })
    const firstAttendanceSignal = teamAttendance.mock.calls[0][1]
    const firstMatrixSignal = teamMatrix.mock.calls[0][1]

    rerender(attendanceView('team-ops'))
    await waitFor(() => {
      expect(teamAttendance).toHaveBeenLastCalledWith(
        expect.objectContaining({ teamId: 'team-ops' }),
        expect.any(AbortSignal),
      )
      expect(teamMatrix).toHaveBeenLastCalledWith(
        expect.objectContaining({ teamId: 'team-ops' }),
        expect.any(AbortSignal),
      )
    })

    expect(firstAttendanceSignal?.aborted).toBe(true)
    expect(firstMatrixSignal?.aborted).toBe(true)
    expect(listLeaveBalances).toHaveBeenCalledWith(
      { year: expect.any(Number) },
      expect.any(AbortSignal),
    )
  })

  it('displays dash for punctuality rate when records list is empty', async () => {
    vi.mocked(listMyAttendance).mockResolvedValue({
      items: [],
      capabilities: { checkIn: true, checkOut: false },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage />
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() => {
      const punctualityLabel = screen.getByText('On-time punctuality')
      const statItem = punctualityLabel.closest('div')
      expect(statItem).not.toBeNull()
      expect(within(statItem!).getByText('—')).toBeVisible()
    })
  })

  it('displays error alert with retry button when records fail to load', async () => {
    vi.mocked(listMyAttendance).mockRejectedValue(new Error('Network disconnected'))

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const alert = await screen.findByRole('alert')
    expect(alert).toBeVisible()
    expect(within(alert).getByText('Network disconnected')).toBeVisible()

    const retryBtn = within(alert).getByRole('button', { name: 'Retry' })
    expect(retryBtn).toBeVisible()

    await waitFor(() => {
      const punctualityLabel = screen.getByText('On-time punctuality')
      const statItem = punctualityLabel.closest('div')
      expect(within(statItem!).getByText('—')).toBeVisible()
    })
  })

  it('calculates punctuality rate correctly when attendance records exist', async () => {
    vi.mocked(listMyAttendance).mockResolvedValue({
      items: [
        {
          id: 'att-1',
          profileId: 'prof-1',
          workDateKey: '2026-11-01',
          status: 'PRESENT',
          lateMinutes: 0,
          checkInAt: '2026-11-01T08:30:00Z',
          checkOutAt: '2026-11-01T17:30:00Z',
        },
        {
          id: 'att-2',
          profileId: 'prof-1',
          workDateKey: '2026-11-02',
          status: 'PRESENT',
          lateMinutes: 15,
          checkInAt: '2026-11-02T08:45:00Z',
          checkOutAt: '2026-11-02T17:30:00Z',
        },
      ] as never,
      capabilities: { checkIn: false, checkOut: false },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage />
        </AppProviders>
      </MemoryRouter>,
    )

    await waitFor(() => {
      const punctualityLabel = screen.getByText('On-time punctuality')
      const statItem = punctualityLabel.closest('div')
      expect(within(statItem!).getByText('50%')).toBeVisible()
    })
  })
})
