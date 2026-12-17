import { useAuthStore } from '@/shared/auth/useAuthStore'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import dayjs from 'dayjs'
import { AppProviders } from '@/app/providers/AppProviders'
import {
  cancelDeviceSync,
  getDeviceControl,
  requestDeviceSync,
  updateDeviceSchedule,
} from '@/features/hr/api/deviceAttendanceApi'
import { DeviceAttendanceControl } from '@/features/hr/pages/Attendance/DeviceAttendanceControl'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/deviceAttendanceApi', () => ({
  getDeviceControl: vi.fn(),
  updateDeviceSchedule: vi.fn(),
  requestDeviceSync: vi.fn(),
  cancelDeviceSync: vi.fn(),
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
  afterEach(() => {
    cleanup()
    useAuthStore.getState().reset()
  })

  it('shows worker status and saves a changed schedule', async () => {
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    expect(await screen.findByText('Online')).toBeVisible()
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.click(screen.getByRole('button', { name: 'Save schedule' }))
    await waitFor(() =>
      expect(updateDeviceSchedule).toHaveBeenCalledWith(
        { enabled: false, time: '22:00' },
        expect.anything(),
      ),
    )
  })

  it('shows queued work and permits cancellation while offline', async () => {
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
    })
    vi.mocked(cancelDeviceSync).mockResolvedValue(base)
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    expect(await screen.findByText('Offline')).toBeVisible()
    expect(await screen.findByText('Range 2026-10-01 – 2026-10-31')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel request' }))
    await waitFor(() => expect(cancelDeviceSync).toHaveBeenCalledWith('job-1', expect.anything()))
  })
  it('requests a selected historical range', async () => {
    vi.mocked(requestDeviceSync).mockResolvedValue(base)
    render(
      <AppProviders>
        <DeviceAttendanceControl open onClose={() => {}} />
      </AppProviders>,
    )
    await screen.findByText('Online')
    const from = dayjs().subtract(2, 'day').format('YYYY-MM-DD')
    const to = dayjs().subtract(1, 'day').format('YYYY-MM-DD')
    fireEvent.click(screen.getByPlaceholderText('Start date'))
    if (!dayjs(from).isSame(dayjs(), 'month')) {
      fireEvent.click(await screen.findByLabelText('Previous month'))
    }
    fireEvent.click(await screen.findByLabelText(dayjs(from).format('DD/MM/YYYY')))
    fireEvent.click(screen.getByLabelText(dayjs(to).format('DD/MM/YYYY')))
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    await waitFor(() =>
      expect(requestDeviceSync).toHaveBeenCalledWith(
        { fromDate: from, toDate: to },
        expect.anything(),
      ),
    )
  })

  it.each(['READ_STATUS', 'RUN', 'UPDATE_SCHEDULE', 'CANCEL'])(
    'shows only %s device controls',
    async (grant) => {
      useAuthStore.getState().setAuthData({
        account: {
          id: 'actor',
          email: 'local@example.com',
          actionRbac: true,
          permissions: ['ATTENDANCE_DEVICES:READ_STATUS', 'ATTENDANCE_DEVICES:' + grant],
        },
      })
      vi.mocked(getDeviceControl).mockResolvedValue({
        ...base,
        job: {
          id: 'job',
          type: 'MANUAL',
          fromDate: '2026-01-01',
          toDate: '2026-01-02',
          status: 'PENDING',
          retryAt: null,
        },
      })
      render(
        <AppProviders>
          <DeviceAttendanceControl open onClose={() => {}} />
        </AppProviders>,
      )
      await screen.findByText('Online')
      expect(Boolean(screen.queryByRole('button', { name: 'Save schedule' }))).toBe(
        grant === 'UPDATE_SCHEDULE',
      )
      expect(Boolean(screen.queryByRole('button', { name: 'Sync now' }))).toBe(grant === 'RUN')
      expect(Boolean(screen.queryByRole('button', { name: 'Cancel request' }))).toBe(
        grant === 'CANCEL',
      )
    },
  )
})
