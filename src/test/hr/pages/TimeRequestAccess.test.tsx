import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  createLeaveRequest,
  listMyLeaveRequests,
  listOvertimeRequests,
  previewLeaveRequest,
} from '@/features/hr/api/hrTimeApi'
import { TimeRequestEditorModal } from '@/features/hr/pages/TimeRequestEditorModal'
import { TimeRequestsPage } from '@/features/hr/pages/TimeRequests/TimeRequestsPage'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/hrTimeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/hrTimeApi')>()),
  previewLeaveRequest: vi.fn(),
  createLeaveRequest: vi.fn(),
  listMyLeaveRequests: vi.fn(),
  listOvertimeRequests: vi.fn(),
}))

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
  queryClient.clear()
  vi.clearAllMocks()
})

function grant(...permissions: string[]) {
  useAuthStore.getState().setAuthData({
    account: { id: 'actor', email: 'local@example.com', actionRbac: true, permissions },
  })
}

test.each([false, true])(
  'only previews a leave request with preview access (%s)',
  async (preview) => {
    grant('HR_LEAVE:CREATE_SELF', ...(preview ? ['HR_LEAVE:PREVIEW_SELF'] : []))
    render(
      <MemoryRouter>
        <AppProviders>
          <TimeRequestEditorModal kind="leave" dateKey="2026-12-17" onClose={vi.fn()} />
        </AppProviders>
      </MemoryRouter>,
    )
    fireEvent.change(
      await screen.findByRole('textbox', { name: i18n.t('hrOperations.common.reason') }),
      {
        target: { value: 'Vacation' },
      },
    )
    fireEvent.click(screen.getByRole('button', { name: i18n.t('hrOperations.common.submit') }))
    await waitFor(() => expect(createLeaveRequest).toHaveBeenCalledOnce())
    expect(previewLeaveRequest).toHaveBeenCalledTimes(preview ? 1 : 0)
  },
)

test.each(['leave', 'overtime&review=1'])(
  'does not fetch an unauthorized notification target %s',
  async (kind) => {
    grant('HR_LEAVE:CREATE_SELF')
    render(
      <MemoryRouter initialEntries={['/hr/me/requests?resourceId=123&kind=' + kind]}>
        <AppProviders>
          <TimeRequestsPage workspace="personal" />
        </AppProviders>
      </MemoryRouter>,
    )
    expect(await screen.findByText(i18n.t('notifications.resourceUnavailable'))).toBeVisible()
    expect(listMyLeaveRequests).not.toHaveBeenCalled()
    expect(listOvertimeRequests).not.toHaveBeenCalled()
  },
)
