import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', () => ({
  apiClient: { delete: vi.fn(), get: vi.fn(), patch: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

import {
  approveLeaveRequest,
  approveOvertimeRequest,
  checkIn,
  createLeaveRequest,
  createOvertimeRequest,
  finalizePayroll,
  getHrDashboard,
  getMyHrWorkspace,
  getTeamHrWorkspace,
  listAnnouncements,
  listAttendance,
  listAttendanceMatrix,
  listLeaveBalances,
  listLeaveRequests,
  listMyAttendance,
  listMyPayrolls,
  listMyLeaveBalances,
  listOvertimeRequests,
  listPayrollAdjustments,
  listPayrollResults,
  listPayrolls,
  markPayrollPaid,
  markPayrollPeriodPaid,
  runPayroll,
  updateLeaveRequest,
  updateOvertimeRequest,
} from '@/features/hr/api/hrTimeApi'
import { apiClient } from '@/shared/api'

describe('HR time and payroll API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(apiClient.get).mockResolvedValue({ data: { items: [] } })
    vi.mocked(apiClient.post).mockResolvedValue({ data: {} })
    vi.mocked(apiClient.patch).mockResolvedValue({ data: {} })
  })

  it.each([
    ['/api/hr/attendance', listAttendance],
    ['/api/hr/attendance/month-matrix', listAttendanceMatrix],
    ['/api/hr/attendance/me', listMyAttendance],
    ['/api/hr/leave-balances', listLeaveBalances],
    ['/api/hr/payrolls', listPayrolls],
    ['/api/hr/payrolls/me', listMyPayrolls],
    ['/api/hr/payrolls/results', listPayrollResults],
    ['/api/hr/payroll-adjustments', listPayrollAdjustments],
  ] as const)('forwards cancellation to %s', async (path, request) => {
    const { signal } = new AbortController()
    const params = { month: 8, year: 2026 }

    await request(params, signal)

    expect(apiClient.get).toHaveBeenCalledWith(path, { params, signal })
  })

  it('maps attendance, leave and overtime lifecycle endpoints', async () => {
    await listAttendanceMatrix({ month: 8, year: 2026 })
    await listMyAttendance({ month: 8, year: 2026 })
    await checkIn({ occurredAt: '2026-08-01T01:00:00.000Z' })
    await listMyLeaveBalances()
    await listLeaveRequests({ status: 'PENDING' })
    await createLeaveRequest({ leaveType: 'ANNUAL' })
    await updateLeaveRequest('leave-1', { leaveType: 'SICK' })
    await approveLeaveRequest('leave-1', { comment: 'Approved' })
    await listOvertimeRequests({ status: 'PENDING' })
    await createOvertimeRequest({ workDateKey: '2026-08-01' })
    await updateOvertimeRequest('ot-1', { workDateKey: '2026-08-02' })
    await approveOvertimeRequest('ot-1', { approvedMinutes: 120 })

    expect(apiClient.get).toHaveBeenCalledWith('/api/hr/attendance/month-matrix', {
      params: { month: 8, year: 2026 },
    })
    expect(apiClient.post).toHaveBeenCalledWith('/api/hr/attendance/check-in', {
      occurredAt: '2026-08-01T01:00:00.000Z',
    })
    expect(apiClient.get).toHaveBeenCalledWith('/api/hr/leave-balances/me', {
      params: { year: new Date().getFullYear() },
    })
    expect(apiClient.post).toHaveBeenCalledWith('/api/hr/leave-requests/leave-1/approve', {
      comment: 'Approved',
    })
    expect(apiClient.patch).toHaveBeenCalledWith('/api/hr/leave-requests/leave-1', {
      leaveType: 'SICK',
    })
    expect(apiClient.post).toHaveBeenCalledWith('/api/hr/overtime-requests/ot-1/approve', {
      approvedMinutes: 120,
    })
    expect(apiClient.patch).toHaveBeenCalledWith('/api/hr/overtime-requests/ot-1', {
      workDateKey: '2026-08-02',
    })
  })

  it('marks the full payroll period paid by result version in batches of at most 500', async () => {
    const row = { status: 'FINALIZED', version: 2 }
    const ids = Array.from({ length: 501 }, (_, n) => String(n))
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        version: 7,
        capabilities: { markPaid: true },
        resultCount: 503,
        results: [
          ...ids.map((id) => ({ ...row, id })),
          { id: 'paid', status: 'PAID', version: 3 },
          { ...row, id: 'other', version: 4 },
        ],
      },
    })
    vi.mocked(apiClient.post)
      .mockResolvedValueOnce({ data: { matchedCount: 500 } })
      .mockResolvedValue({ data: { matchedCount: 1 } })
    await markPayrollPeriodPaid({ id: 'r1', version: 7 })
    const url = '/api/hr/payrolls/r1/mark-paid'
    expect(vi.mocked(apiClient.post).mock.calls).toEqual([
      [url, { payrollResultIds: ids.slice(0, 500), expectedVersion: 2 }],
      [url, { payrollResultIds: ['500'], expectedVersion: 2 }],
      [url, { payrollResultIds: ['other'], expectedVersion: 4 }],
    ])
  })

  it('skips payment when the results are incomplete', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      data: {
        version: 7,
        capabilities: { markPaid: true },
        resultCount: 2,
        results: [{ id: 'r', version: 2, status: 'FINALIZED' }],
      },
    })
    await expect(markPayrollPeriodPaid({ id: 'r1', version: 7 })).rejects.toThrow()
    expect(apiClient.post).not.toHaveBeenCalled()
  })

  it('maps payroll and overview endpoints', async () => {
    await listPayrolls({ year: 2026 })
    await runPayroll({ month: 8, year: 2026 })
    await finalizePayroll('run-1', 2)
    await markPayrollPaid('run-1', ['result-1'], 3)
    await listAnnouncements({ status: 'PUBLISHED' })
    await getHrDashboard('2026-08-01')

    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/hr/payrolls/run',
      { month: 8, year: 2026 },
      { timeout: 120_000 },
    )
    expect(apiClient.post).toHaveBeenCalledWith('/api/hr/payrolls/run-1/finalize', {
      expectedVersion: 2,
    })
    expect(apiClient.post).toHaveBeenCalledWith('/api/hr/payrolls/run-1/mark-paid', {
      payrollResultIds: ['result-1'],
      expectedVersion: 3,
    })
    expect(apiClient.get).toHaveBeenCalledWith('/api/hr/announcements', {
      params: { status: 'PUBLISHED' },
    })
    expect(apiClient.get).toHaveBeenCalledWith('/api/hr/dashboard', {
      params: { dateKey: '2026-08-01' },
    })
  })

  it('loads aggregated personal and scoped team workspaces', async () => {
    const params = { dateKey: '2026-08-01', month: 8, year: 2026 }
    await getMyHrWorkspace(params)
    await getTeamHrWorkspace({ ...params, teamId: 'team-1' })

    expect(apiClient.get).toHaveBeenCalledWith('/api/hr/workspace/me', { params })
    expect(apiClient.get).toHaveBeenCalledWith('/api/hr/workspace/team', {
      params: { ...params, teamId: 'team-1' },
    })
  })
})
