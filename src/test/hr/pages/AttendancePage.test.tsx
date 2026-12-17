import { useAuthStore } from '@/shared/auth/useAuthStore'
import { MemoryRouter } from 'react-router-dom'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { loadEmployeeProfiles } from '@/features/hr/api/hrApi'
import {
  listAttendance,
  listAttendanceMatrix,
  listLeaveBalances,
  listMyAttendance,
} from '@/features/hr/api/hrTimeApi'
import { AttendancePage } from '@/features/hr/pages/Attendance/AttendancePage'
import { setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/hrApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/hrApi')>()),
  loadEmployeeProfiles: vi.fn(),
}))

vi.mock('@/features/hr/api/hrTimeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/hrTimeApi')>()),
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
    useAuthStore.getState().reset()
    setPermissions([])
  })

  it('does not request profiles or leave balances for attendance readers', async () => {
    useAuthStore.getState().setAuthData({
      account: {
        id: 'reader',
        email: 'reader@example.com',
        actionRbac: true,
        permissions: ['HR_ATTENDANCE:READ'],
      },
    })
    vi.mocked(loadEmployeeProfiles).mockClear()
    vi.mocked(listLeaveBalances).mockClear()
    render(
      <MemoryRouter>
        <AppProviders>
          <AttendancePage workspace="operations" />
        </AppProviders>
      </MemoryRouter>,
    )
    await waitFor(() => expect(listAttendance).toHaveBeenCalled())
    expect(loadEmployeeProfiles).not.toHaveBeenCalled()
    expect(listLeaveBalances).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Adjust Attendance/ })).not.toBeInTheDocument()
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
