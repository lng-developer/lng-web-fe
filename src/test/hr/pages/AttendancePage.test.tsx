import { MemoryRouter } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import dayjs from 'dayjs'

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

  it('shows device controls only to a global attendance manager and omits SQL sync', async () => {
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
    expect(screen.queryByRole('button', { name: /Sync from SQL/ })).not.toBeInTheDocument()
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

  it('opens the company calendar for the selected profile only', async () => {
    const month = dayjs()
    const people = [
      { id: 'prof-1', fullName: 'An Nguyen', employeeCode: 'NV01' },
      { id: 'prof-2', fullName: 'Binh Nguyen', employeeCode: 'NV010' },
    ]
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: people.map((person) => ({
        ...person,
        departmentId: null,
        teamId: null,
        status: 'ACTIVE',
        onboardingStatus: 'READY',
        isDeleted: false,
      })),
      pagination: { total: 2, page: 1, limit: 100, totalPages: 1 },
    })
    vi.mocked(listAttendance).mockResolvedValue({
      items: people.map(({ id, ...employee }) => ({
        id: `attendance-${id}`,
        profileId: id,
        employee,
        workDateKey: month.date(10).format('YYYY-MM-DD'),
        status: 'PRESENT',
        workDayValue: 1,
        checkInAt: null,
        checkOutAt: null,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        workedMinutes: 480,
      })),
      pagination: { total: 2, page: 1, limit: 31, totalPages: 1 },
    })

    const attendanceView = (workspace: 'personal' | 'operations') => (
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace={workspace} />
        </AppProviders>
      </MemoryRouter>
    )
    const { rerender } = render(attendanceView('personal'))
    rerender(attendanceView('operations'))

    expect(screen.queryByText('Calendar', { exact: true })).not.toBeInTheDocument()
    const anRow = (await screen.findByText('An Nguyen')).closest('tr')!
    fireEvent.click(within(anRow).getByLabelText('View attendance calendar'))

    expect(screen.getByText('An Nguyen · NV01')).toBeVisible()
    expect(screen.getByLabelText('Month')).toHaveValue(month.format('MM/YYYY'))
    await waitFor(() =>
      expect(listAttendance).toHaveBeenCalledWith(
        expect.objectContaining({
          profileId: 'prof-1',
          dateFrom: month.startOf('month').format('YYYY-MM-DD'),
          dateTo: month.endOf('month').format('YYYY-MM-DD'),
        }),
        expect.any(AbortSignal),
      ),
    )
    await screen.findByText('1 days')
    fireEvent.click(screen.getByText('10', { exact: true }))
    const dayDetails = within(await screen.findByRole('dialog'))
    expect(dayDetails.getByText(/An Nguyen/)).toBeVisible()
    expect(dayDetails.queryByText(/Binh Nguyen/)).not.toBeInTheDocument()

    fireEvent.click(dayDetails.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByText('Back to summary', { exact: true }))
    expect(await screen.findByText('Binh Nguyen')).toBeVisible()
    expect(screen.getByText('Table', { exact: true })).toBeVisible()
  })

  it('filters the row view by work date, employee and exceptions from the first page', async () => {
    const monthlyRecord: Attendance = {
      id: 'monthly-1',
      profileId: 'prof-1',
      employee: { fullName: 'Monthly employee' },
      workDateKey: '2026-12-11',
      status: 'PRESENT',
      workDayValue: 1,
      checkInAt: null,
      checkOutAt: null,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workedMinutes: 480,
    }
    const monthly = Array.from({ length: 11 }, (_, index) => ({
      ...monthlyRecord,
      id: `monthly-${index}`,
      employee: { fullName: `Monthly employee ${index + 1}` },
    }))
    const workDateKey = '2026-11-12'
    const daily = [
      { id: 'daily-1', name: 'Jane Nguyen', lateMinutes: 0 },
      { id: 'daily-2', name: 'Jane Tran', lateMinutes: 15 },
      { id: 'daily-3', name: 'Minh Pham', lateMinutes: 15 },
    ].map(({ id, name, lateMinutes }) => ({
      ...monthlyRecord,
      id,
      employee: { fullName: name, employeeCode: `NV${id.slice(-1)}` },
      workDateKey,
      lateMinutes,
    }))
    vi.mocked(listAttendance).mockImplementation(async (params) => {
      if (params?.dateFrom === workDateKey && params.dateTo === workDateKey) {
        const page = params.page === 2 ? 2 : 1
        return {
          items: page === 1 ? daily.slice(0, 2) : daily.slice(2),
          pagination: { total: daily.length, page, limit: 2, totalPages: 2 },
        }
      }
      return {
        items: monthly,
        pagination: { total: monthly.length, page: 1, limit: 1000, totalPages: 1 },
      }
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(screen.queryByLabelText('Filter by date')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Table', { exact: true }))
    await screen.findByText('Monthly employee 1')
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
    expect(screen.getByText('Monthly employee 11')).toBeVisible()

    const dateInput = screen.getByLabelText('Filter by date')
    fireEvent.focus(dateInput)
    fireEvent.change(dateInput, { target: { value: '12/11/2026' } })
    fireEvent.keyDown(dateInput, { key: 'Enter' })
    fireEvent.blur(dateInput)
    expect(await screen.findByText('Minh Pham')).toBeVisible()
    expect(vi.mocked(listAttendance)).toHaveBeenCalledWith(
      expect.objectContaining({ dateFrom: workDateKey, dateTo: workDateKey, page: 2 }),
      expect.any(AbortSignal),
    )
    expect(screen.queryByText('Monthly employee 11')).not.toBeInTheDocument()

    const search = screen.getByPlaceholderText('Search by name, employee code...')
    fireEvent.change(search, { target: { value: 'nv3' } })
    expect(screen.getByText('Minh Pham')).toBeVisible()
    expect(screen.queryByText('Jane Tran')).not.toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'Jane' } })
    fireEvent.click(screen.getByText('Filter exceptions / errors'))
    expect(screen.getByText('Jane Tran')).toBeVisible()
    expect(screen.queryByText('Jane Nguyen')).not.toBeInTheDocument()
    expect(screen.queryByText('Minh Pham')).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByText('Filtering exceptions'))
    fireEvent.click(within(dateInput.parentElement!).getByRole('button', { name: 'Clear' }))
    expect(dateInput).toHaveValue('')
    expect(await screen.findByText('Monthly employee 1')).toBeVisible()
  })

  it('formats durations and work-day values in the summary, table and day details', async () => {
    await i18n.changeLanguage('vi')
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [
        {
          id: 'prof-1',
          employeeCode: 'E001',
          fullName: 'Lê Thị  Mỹ An',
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
          employee: { fullName: 'Lê Thị  Mỹ An', employeeCode: 'E001' },
          workDateKey: '2026-12-11',
          status: 'PRESENT',
          workDayValue: 0.9688,
          shift: {
            name: 'Ca hành chính',
            startTime: '08:00',
            endTime: '17:30',
            breakMinutes: 90,
          },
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

    const search = screen.getByPlaceholderText('Tìm tên, mã nhân viên...')
    fireEvent.change(search, { target: { value: 'le thi my an' } })
    expect(screen.getByText('Lê Thị Mỹ An')).toBeVisible()

    fireEvent.click(screen.getByText('Bảng dòng'))
    const workDay = await screen.findByText('0.97 công')
    const attendanceRow = within(workDay.closest('tr')!)
    expect(attendanceRow.getByText('E001')).toBeVisible()
    expect(attendanceRow.getByText('Thứ sáu')).toBeVisible()
    expect(attendanceRow.getByText('Muộn 7 giờ 18 phút')).toBeVisible()
    expect(attendanceRow.getByText('8 giờ 2 phút')).toBeVisible()
    fireEvent.click(workDay)
    const details = within(await screen.findByRole('dialog'))
    expect(details.getByText('0.97 công')).toBeVisible()
    expect(details.getByText('7 giờ 18 phút')).toBeVisible()
    expect(details.getByText('1 giờ 1 phút')).toBeVisible()
    expect(details.getByText('8 giờ 2 phút')).toBeVisible()
    expect(details.getByText(/08:00–11:30 \/ 13:00–17:30/)).toBeVisible()
    expect(details.queryByRole('button', { name: /Điều chỉnh chấm công/ })).toBeNull()
  })

  it('keeps today out of exception review while an older missing checkout still needs review', async () => {
    const today = dayjs().tz('Asia/Ho_Chi_Minh')
    const openAttendance: Attendance = {
      id: 'current-shift',
      profileId: 'current-employee',
      employee: { fullName: 'Still on shift' },
      workDateKey: today.format('YYYY-MM-DD'),
      status: 'ERROR',
      workDayValue: 0,
      checkInAt: today.startOf('day').add(8, 'hour').toISOString(),
      checkOutAt: null,
      lateMinutes: 10,
      earlyLeaveMinutes: 0,
      workedMinutes: 0,
    }
    vi.mocked(listAttendance).mockResolvedValue({
      items: [
        openAttendance,
        {
          ...openAttendance,
          id: 'previous-shift',
          profileId: 'previous-employee',
          employee: { fullName: 'Previous open shift' },
          workDateKey: today.subtract(1, 'day').format('YYYY-MM-DD'),
          checkInAt: today.startOf('day').subtract(16, 'hour').toISOString(),
          lateMinutes: 0,
        },
      ],
      pagination: { total: 2, page: 1, limit: 20, totalPages: 1 },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByText('Table', { exact: true }))
    const currentRow = within((await screen.findByText('Still on shift')).closest('tr')!)
    expect(currentRow.getByText('Checked in')).toBeVisible()
    expect(currentRow.queryByText('Missing check-out')).not.toBeInTheDocument()
    expect(screen.getByText(/Found 1 record/)).toBeVisible()
    fireEvent.click(screen.getByText('Filter exceptions / errors'))
    expect(screen.queryByText('Still on shift')).not.toBeInTheDocument()
    expect(screen.getByText('Previous open shift')).toBeVisible()
    expect(screen.getByText('Missing check-out')).toBeVisible()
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

  it('counts confirmed work shifts in the company punctuality and lateness totals', async () => {
    const date = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
    const complete: Attendance = {
      id: 'confirmed-on-time',
      profileId: 'prof-1',
      workDateKey: date,
      status: 'PRESENT',
      workDayValue: 1,
      checkInAt: `${date}T01:00:00Z`,
      checkOutAt: `${date}T10:30:00Z`,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workedMinutes: 480,
    }
    const records: Attendance[] = [
      complete,
      { ...complete, id: 'confirmed-morning', status: 'HALF_DAY', lateMinutes: 5 },
      { ...complete, id: 'confirmed-late', lateMinutes: 7 },
      { ...complete, id: 'worked-with-approved-leave', status: 'PAID_LEAVE' },
      { ...complete, id: 'missing-checkout', status: 'ERROR', checkOutAt: null, lateMinutes: 597 },
      { ...complete, id: 'needs-review', status: 'ERROR', lateMinutes: 36 },
      { ...complete, id: 'absent', status: 'ABSENT', checkInAt: null, checkOutAt: null },
      { ...complete, id: 'rest-day', status: 'REST_DAY', lateMinutes: 60 },
    ]
    vi.mocked(listAttendance).mockResolvedValue({
      items: records,
      pagination: { total: records.length, page: 1, limit: 1000, totalPages: 1 },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )

    const punctuality = (await screen.findByText('On-Time Rate')).closest('div')!
    expect(await within(punctuality).findByText('50%')).toBeVisible()
    expect(within(punctuality).getByText('2/4 check-in/out pairs')).toBeVisible()
    const lateness = screen.getByText('2 times', { exact: true }).parentElement!
    expect(within(lateness).getByText('12 minutes')).toBeVisible()
    expect(screen.getByText('1 missing checkout')).toBeVisible()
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
