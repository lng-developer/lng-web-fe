import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, test, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { HrOverviewPage } from '@/features/hr/pages/HrOverviewPage'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

const item = vi.hoisted(() => ({
  id: 'notice',
  title: 'Test announcement',
  content: 'News for staff',
  category: 'NEWS',
  priority: 'NORMAL',
  status: 'PUBLISHED',
  sendToAll: true,
}))

const profileQuery = vi.hoisted(() => vi.fn(() => ({})))
const loadDepartments = vi.hoisted(() => vi.fn(async () => ({ items: [] })))
const getAnnouncement = vi.hoisted(() => vi.fn(async () => ({ ...item, content: 'New content' })))

vi.mock('@/features/hr/api/hrTimeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hr/api/hrTimeApi')>()),
  getAnnouncement,
}))
vi.mock('@/features/organization/api/organizationApi', () => ({ loadDepartments }))
vi.mock('@/features/hr/hooks', () => ({
  useHrDashboardQuery: () => ({}),
  useHrAnnouncementsQuery: () => ({ data: { items: [item] } }),
  useEmployeeProfilesQuery: profileQuery,
}))

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
  queryClient.clear()
  vi.clearAllMocks()
})

test.each([false, true])(
  'opens a read-only announcement without update access (delete access %s)',
  async (canDelete) => {
    const permissions = ['HR_ANNOUNCEMENTS:READ', ...(canDelete ? ['HR_ANNOUNCEMENTS:DELETE'] : [])]
    useAuthStore.getState().setAuthData({
      account: { id: 'reader', email: 'reader@example.com', actionRbac: true, permissions },
    })
    render(
      <MemoryRouter>
        <AppProviders>
          <HrOverviewPage view="announcements" />
        </AppProviders>
      </MemoryRouter>,
    )
    fireEvent.click(await screen.findByText(item.title))
    expect(await screen.findByText('New content')).toBeVisible()
    expect(getAnnouncement).toHaveBeenCalledWith(item.id, expect.anything())
    expect(screen.getByRole('dialog').querySelector('input,textarea')).toBeNull()
    expect(
      screen.queryByRole('button', { name: i18n.t('hrOperations.overview.publish') }),
    ).toBeNull()
  },
)

test.each([
  ['PUBLISHED', false, false],
  ['SCHEDULED', false, false],
  ['DRAFT', false, true],
  ['PUBLISHED', true, true],
] as const)('editing %s with publish permission %s', async (status, publish, allowed) => {
  item.status = status
  const permissions = [
    'HR_ANNOUNCEMENTS:READ',
    'HR_ANNOUNCEMENTS:UPDATE',
    ...(publish ? ['HR_ANNOUNCEMENTS:PUBLISH'] : []),
  ]
  useAuthStore.getState().setAuthData({
    account: { id: 'actor', email: 'local@example.com', actionRbac: true, permissions },
  })
  render(
    <MemoryRouter>
      <AppProviders>
        <HrOverviewPage view="announcements" />
      </AppProviders>
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByText(item.title))
  const save = await screen.findByRole('button', { name: i18n.t('hrOperations.overview.publish') })
  expect(profileQuery).not.toHaveBeenCalledWith(false, { enabled: true })
  expect(loadDepartments).not.toHaveBeenCalled()
  if (allowed) expect(save).toBeEnabled()
  else expect(save).toBeDisabled()
})
