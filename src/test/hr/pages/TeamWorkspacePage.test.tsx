import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { getTeamHrWorkspace, rejectLeaveRequest } from '@/features/hr/api/hrTimeApi'
import { TeamWorkspacePage } from '@/features/hr/pages/TeamWorkspace/TeamWorkspacePage'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/hrTimeApi', () => ({
  getTeamHrWorkspace: vi.fn(),
  approveLeaveRequest: vi.fn(),
  rejectLeaveRequest: vi.fn(),
  approveOvertimeRequest: vi.fn(),
  rejectOvertimeRequest: vi.fn(),
}))

describe('TeamWorkspacePage', () => {
  beforeEach(() => {
    queryClient.clear()
    vi.mocked(getTeamHrWorkspace).mockResolvedValue({
      dateKey: '2026-07-31',
      profiles: {
        items: [
          {
            id: 'profile-1',
            employeeCode: 'J001',
            fullName: 'Jane Nguyen',
            jobTitle: 'Developer',
            status: 'ACTIVE',
          },
        ],
      },
      attendance: {
        items: [
          {
            id: 'attendance-1',
            profileId: 'profile-1',
            employee: { fullName: 'Jane Nguyen', employeeCode: 'J001' },
            workDateKey: '2026-07-31',
            status: 'PRESENT',
            workDayValue: 1,
            checkInAt: '2026-07-31T01:00:00Z',
            checkOutAt: null,
            lateMinutes: 0,
            earlyLeaveMinutes: 0,
            workedMinutes: 0,
          },
        ],
      },
      pendingLeaves: {
        items: [
          {
            id: 'leave-1',
            profileId: 'profile-1',
            employee: { fullName: 'Jane Nguyen' },
            leaveType: 'ANNUAL',
            portion: 'FULL_DAY',
            startDateKey: '2026-08-01',
            endDateKey: '2026-08-01',
            requestedUnits: 1,
            reason: 'Family',
            status: 'PENDING',
          },
        ],
      },
      pendingOvertime: { items: [] },
      assignments: { items: [] },
    })
  })
  afterEach(() => {
    cleanup()
    useAuthStore.getState().reset()
  })

  it('honors separate leave approval and rejection permissions on the team dashboard', async () => {
    useAuthStore.getState().setAuthData({
      account: {
        id: 'reviewer',
        email: 'reviewer@example.com',
        actionRbac: true,
        permissions: ['HR_LEAVE:READ', 'HR_LEAVE:REJECT'],
      },
    })
    render(
      <MemoryRouter>
        <AppProviders>
          <TeamWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )
    expect(await screen.findByLabelText(i18n.t('hrOperations.team.reject'))).toBeVisible()
    expect(screen.queryByLabelText(i18n.t('hrOperations.team.approve'))).toBeNull()
  })

  it('requires and submits the manager’s rejection reason', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <TeamWorkspacePage view="approvals" />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByLabelText(i18n.t('hrOperations.team.reject')))
    const dialog = within(await screen.findByRole('dialog'))
    const confirm = dialog.getByText(i18n.t('hrOperations.requests.confirmReject'))
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(dialog.getByText(i18n.t('hrOperations.requests.reasonRequired'))).toBeVisible(),
    )
    expect(rejectLeaveRequest).not.toHaveBeenCalled()
    fireEvent.change(
      dialog.getByPlaceholderText(i18n.t('hrOperations.requests.decisionReasonPlaceholder')),
      { target: { value: '  Missing documents  ' } },
    )
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(rejectLeaveRequest).toHaveBeenCalledWith('leave-1', { reason: 'Missing documents' }),
    )
  })

  it('groups team health, attendance, approvals and members on one screen', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <TeamWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findAllByText('Jane Nguyen')).not.toHaveLength(0)
    expect(screen.getByText('ANNUAL')).toBeVisible()
    expect(screen.getByText('J001')).toBeVisible()
  })
})
