import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import dayjs from 'dayjs'
import { AppProviders } from '@/app/providers/AppProviders'
import {
  getDeviceControl,
  requestDeviceSync,
  updateDeviceSchedule,
} from '@/features/hr/api/deviceAttendanceApi'
import { DeviceAttendanceControl } from '@/features/hr/pages/Attendance/DeviceAttendanceControl'
import { ApiError } from '@/shared/api'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/deviceAttendanceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/deviceAttendanceApi')>()),
  getDeviceControl: vi.fn(),
  updateDeviceSchedule: vi.fn(),
  requestDeviceSync: vi.fn(),
}))
const base = {
  enabled: true,
  time: '22:00',
  online: true,
  lastSeenAt: '2026-12-09T15:00:00Z',
  job: null,
  lastResult: null,
}

describe('device attendance control', () => {
  beforeEach(async () => {
    queryClient.clear()
    vi.clearAllMocks()
    queryClient.setDefaultOptions({ queries: { retry: false } })
    await i18n.changeLanguage('en')
    vi.mocked(getDeviceControl).mockResolvedValue(base)
    vi.mocked(updateDeviceSchedule).mockResolvedValue(base)
  })
  afterEach(cleanup)

  it('shows worker status and saves a changed schedule', async () => {
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    expect(await screen.findByText('Online')).toBeVisible()
    const save = screen.getByRole('button', { name: 'Save schedule' })
    expect(save.compareDocumentPosition(screen.getByPlaceholderText('Start date'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(screen.queryByRole('dialog', { name: 'Date range' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(save)
    await waitFor(() =>
      expect(updateDeviceSchedule).toHaveBeenCalledWith(
        { enabled: false, time: '22:00' },
        expect.anything(),
      ),
    )
  })

  it('shows the queued range and prevents a duplicate request without displaying employee errors', async () => {
    vi.mocked(getDeviceControl).mockResolvedValue({
      ...base,
      online: false,
      job: {
        id: 'job-1',
        type: 'MANUAL',
        fromDate: '2026-10-01',
        toDate: '2026-10-31',
        status: 'PENDING',
        retryAt: null,
      },
      lastResult: {
        status: 'FAILED',
        fromDate: '2026-09-22',
        toDate: '2026-09-30',
        count: 5,
        finishedAt: '2026-10-01T12:00:00Z',
        errorCode: 'UPLOAD_FAILED',
        failures: [
          { employeeCode: 'J2625', reason: 'SCHEDULE_UNRESOLVED' },
          { employeeCode: 'J2628', reason: 'PROFILE_NOT_FOUND' },
        ],
      },
    })
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    expect(await screen.findByText('Offline')).toBeVisible()
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    const calendar = within(await screen.findByRole('dialog', { name: 'Date range' }))
    fireEvent.click(
      calendar.getByRole('button', { name: dayjs().tz('Asia/Ho_Chi_Minh').format('DD/MM/YYYY') }),
    )
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(
      screen.getByText(/Waiting for the worker.*Range 01\/10\/2026 – 31\/10\/2026/),
    ).toBeVisible()
    expect(screen.queryByText(/J2625|J2628/)).not.toBeInTheDocument()
  })

  it.each(['PENDING', 'RUNNING', null] as const)(
    'shows the last completed result only when no run is pending or running (%s)',
    async (status) => {
      vi.mocked(getDeviceControl).mockResolvedValue({
        ...base,
        job: status && {
          id: 'new-job',
          type: 'MANUAL',
          fromDate: '2026-11-17',
          toDate: '2026-12-16',
          status,
          retryAt: null,
        },
        lastResult: {
          status: 'SUCCESS',
          fromDate: '2026-12-13',
          toDate: '2026-12-16',
          count: 45,
          finishedAt: '2026-12-16T07:25:00Z',
          errorCode: null,
        },
      })

      render(
        <AppProviders>
          <DeviceAttendanceControl open onClose={() => {}} />
        </AppProviders>,
      )
      await screen.findByText('Online')

      if (status) {
        expect(screen.queryByText('Completed: 45 punches')).not.toBeInTheDocument()
        expect(screen.getByText(/Range 17\/11\/2026 – 16\/12\/2026/)).toBeVisible()
      } else {
        expect(screen.getByText('Completed: 45 punches')).toBeVisible()
      }
    },
  )

  it('allows syncing a selected day while a failed job is waiting to retry', async () => {
    vi.mocked(getDeviceControl).mockResolvedValue({
      ...base,
      job: {
        id: 'retry-job',
        type: 'SCHEDULED',
        fromDate: '2026-10-01',
        toDate: '2026-10-01',
        status: 'PENDING',
        retryAt: '2026-10-01T12:00:00Z',
      },
    })
    vi.mocked(requestDeviceSync).mockResolvedValue(base)
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    await screen.findByText('Online')
    const today = dayjs().tz('Asia/Ho_Chi_Minh')
    const date = today.format('YYYY-MM-DD')
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    const calendar = within(await screen.findByRole('dialog', { name: 'Date range' }))
    fireEvent.click(calendar.getByRole('button', { name: today.format('DD/MM/YYYY') }))
    const sync = screen.getByRole('button', { name: 'Sync now' })
    expect(sync).toBeEnabled()
    fireEvent.click(sync)
    await waitFor(() =>
      expect(requestDeviceSync).toHaveBeenCalledWith(
        { fromDate: date, toDate: date },
        expect.anything(),
      ),
    )
  })

  it('shows that a selected day is already covered by a wider retry', async () => {
    const today = dayjs().tz('Asia/Ho_Chi_Minh')
    vi.mocked(getDeviceControl).mockResolvedValue({
      ...base,
      job: {
        id: 'wider-retry',
        type: 'MANUAL',
        fromDate: today.subtract(1, 'day').format('YYYY-MM-DD'),
        toDate: today.format('YYYY-MM-DD'),
        status: 'PENDING',
        retryAt: today.add(15, 'minute').toISOString(),
      },
    })
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    await screen.findByText('Online')
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    const calendar = within(await screen.findByRole('dialog', { name: 'Date range' }))
    fireEvent.click(calendar.getByRole('button', { name: today.format('DD/MM/YYYY') }))

    expect(screen.getByRole('button', { name: 'Sync now' })).toBeDisabled()
    expect(screen.getByText(/The selected dates are already included in this sync/)).toBeVisible()
    expect(requestDeviceSync).not.toHaveBeenCalled()
  })

  it('shows the latest queue status if the server reports a conflict after clicking sync', async () => {
    const today = dayjs().tz('Asia/Ho_Chi_Minh')
    vi.mocked(requestDeviceSync).mockRejectedValueOnce(
      new ApiError('This information conflicts with an existing record.', {
        status: 409,
        code: 'CONFLICT_ERROR',
      }),
    )
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    await screen.findByText('Online')
    vi.mocked(getDeviceControl).mockResolvedValue({
      ...base,
      job: {
        id: 'running-job',
        type: 'SCHEDULED',
        fromDate: today.subtract(1, 'day').format('YYYY-MM-DD'),
        toDate: today.subtract(1, 'day').format('YYYY-MM-DD'),
        status: 'RUNNING',
        retryAt: null,
      },
    })
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    const calendar = within(await screen.findByRole('dialog', { name: 'Date range' }))
    fireEvent.click(calendar.getByRole('button', { name: today.format('DD/MM/YYYY') }))
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))

    expect(await screen.findByText(/Syncing.*Range/)).toBeVisible()
    expect(screen.queryByText(/conflicts with an existing record/)).not.toBeInTheDocument()
  })

  it('requests one selected day without a second date or an apply step', async () => {
    vi.mocked(requestDeviceSync).mockResolvedValue(base)
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    await screen.findByText('Online')
    const today = dayjs().tz('Asia/Ho_Chi_Minh')
    const date = today.format('YYYY-MM-DD')
    const sync = screen.getByRole('button', { name: 'Sync now' })
    expect(sync).toBeDisabled()
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    const calendar = within(await screen.findByRole('dialog', { name: 'Date range' }))
    fireEvent.click(calendar.getByRole('button', { name: today.format('DD/MM/YYYY') }))
    expect(sync).toBeEnabled()
    fireEvent.click(sync)
    await waitFor(() =>
      expect(requestDeviceSync).toHaveBeenCalledWith(
        { fromDate: date, toDate: date },
        expect.anything(),
      ),
    )
  })

  it('accepts a wider dragged range that includes the queued manual run', async () => {
    const previousMonth = dayjs().tz('Asia/Ho_Chi_Minh').subtract(1, 'month').startOf('month')
    const from = previousMonth.date(12)
    const to = previousMonth.date(15)
    const queuedDate = to.format('YYYY-MM-DD')
    vi.mocked(getDeviceControl).mockResolvedValue({
      ...base,
      job: {
        id: 'queued-manual',
        type: 'MANUAL',
        status: 'PENDING',
        retryAt: null,
        fromDate: queuedDate,
        toDate: queuedDate,
      },
    })
    vi.mocked(requestDeviceSync).mockResolvedValue(base)
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    await screen.findByText('Online')
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    const calendar = within(await screen.findByRole('dialog', { name: 'Date range' }))
    fireEvent.click(calendar.getByRole('button', { name: 'Previous month' }))
    const first = calendar.getByRole('button', { name: from.format('DD/MM/YYYY') })
    const last = calendar.getByRole('button', { name: to.format('DD/MM/YYYY') })
    const pointer = { pointerId: 1, pointerType: 'mouse', isPrimary: true }
    fireEvent.pointerDown(last, { ...pointer, button: 0 })
    fireEvent.pointerMove(first, pointer)
    fireEvent.pointerUp(first, pointer)
    fireEvent.click(last, { detail: 1 })
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Start date')).toHaveValue(from.format('DD/MM/YYYY'))
      expect(screen.getByPlaceholderText('End date')).toHaveValue(to.format('DD/MM/YYYY'))
    })
    const sync = screen.getByRole('button', { name: 'Sync now' })
    expect(sync).toBeEnabled()
    fireEvent.click(sync)
    await waitFor(() =>
      expect(requestDeviceSync).toHaveBeenCalledWith(
        { fromDate: from.format('YYYY-MM-DD'), toDate: to.format('YYYY-MM-DD') },
        expect.anything(),
      ),
    )
  })
})
