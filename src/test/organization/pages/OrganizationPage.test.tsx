import { MemoryRouter, useLocation } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  createDepartment,
  loadDepartments,
  loadMemberCandidates,
  loadTeamMembers,
  loadTeams,
} from '@/features/organization/api/organizationApi'
import { OrganizationPage } from '@/features/organization/pages/OrganizationPage'
import { ApiError } from '@/shared/api/apiError'
import { setPermissions } from '@/shared/auth/session'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/organization/api/organizationApi', () => ({
  addTeamMember: vi.fn(),
  createDepartment: vi.fn(),
  createTeam: vi.fn(),
  deactivateDepartment: vi.fn(),
  deactivateTeam: vi.fn(),
  loadDepartments: vi.fn(),
  loadMemberCandidates: vi.fn(),
  loadTeamMembers: vi.fn(),
  loadTeams: vi.fn(),
  removeTeamMember: vi.fn(),
  updateDepartment: vi.fn(),
  updateTeam: vi.fn(),
}))

const pageOf = <T,>(items: T[]) => ({
  items,
  pagination: { limit: 100, page: 1, total: items.length, totalPages: 1 },
})

function LocationDisplay() {
  return <output data-testid="location">{useLocation().pathname}</output>
}

describe('OrganizationPage', () => {
  afterEach(() => {
    cleanup()
    useAuthStore.getState().reset()
    queryClient.clear()
  })

  it.each([
    ['DEPARTMENTS:LIST', 'Operations', loadTeams],
    ['TEAMS:LIST', 'Fulfillment', loadDepartments],
  ] as const)('loads only the authorized list with %s', async (permission, label, forbidden) => {
    vi.clearAllMocks()
    useAuthStore.getState().setAuthData({
      account: {
        id: 'actor',
        email: 'local@example.com',
        actionRbac: true,
        permissions: [permission],
      },
    })
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )
    expect((await screen.findAllByText(label))[0]).toBeVisible()
    expect(forbidden).not.toHaveBeenCalled()
  })

  beforeEach(async () => {
    await i18n.changeLanguage('en')
    setPermissions(['AUTH:WRITE', 'TEAMS:WRITE'])
    vi.mocked(loadDepartments).mockResolvedValue(
      pageOf([
        { code: 'OPS', id: 'department-1', name: 'Operations', status: 'active', teamCount: 1 },
      ]),
    )
    vi.mocked(loadTeams).mockResolvedValue(
      pageOf([
        {
          code: 'FULFILLMENT',
          departmentId: 'department-1',
          id: 'team-1',
          memberCount: 2,
          name: 'Fulfillment',
          status: 'active',
        },
      ]),
    )
    vi.mocked(loadTeamMembers).mockResolvedValue({
      leaders: [],
      members: [
        {
          accountId: 'account-1',
          email: 'member@lng.co',
          employeeCode: 'J2501',
          fullName: 'Member Nguyen',
          memberType: 'member',
          roles: [],
        },
      ],
      team: {
        code: 'FULFILLMENT',
        departmentId: 'department-1',
        id: 'team-1',
        memberCount: 2,
        name: 'Fulfillment',
        status: 'active',
      },
    })
    vi.mocked(loadMemberCandidates).mockResolvedValue({
      items: [
        {
          accountId: 'account-2',
          employeeCode: 'J2502',
          fullName: 'Candidate Tran',
          id: 'profile-2',
        },
      ],
      total: 1,
    })
    vi.mocked(createDepartment).mockResolvedValue({
      code: 'QC',
      id: 'department-2',
      name: 'Quality Control',
      status: 'active',
      teamCount: 0,
    })
  })

  it.each([loadDepartments, loadTeams])(
    'keeps an initial request error separate from empty results',
    async (load) => {
      vi.mocked(load).mockRejectedValueOnce(new ApiError('Unavailable', { status: 403 }))
      render(
        <MemoryRouter>
          <AppProviders>
            <OrganizationPage />
          </AppProviders>
        </MemoryRouter>,
      )
      expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('organization.unavailable'))
      expect(screen.queryByText(i18n.t('organization.noDepartmentsFound'))).toBeNull()
      expect(screen.queryByText(i18n.t('organization.noTeams'))).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: i18n.t('organization.retry') }))
      expect(await screen.findByText('Fulfillment')).toBeVisible()
    },
  )

  it('renders the directory with loaded organization data', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect((await screen.findAllByText('Operations'))[0]).toBeVisible()
  })

  it('shows departments and teams together without tabs', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect((await screen.findAllByText('Operations'))[0]).toBeVisible()
    expect(screen.getByText('Fulfillment')).toBeVisible()
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('creates a department from the active-tab action', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Add department' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Quality Control' } })
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'QC' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create department' })).not.toBeInTheDocument(),
    )
    expect(
      (await screen.findByText('Changes saved')).closest('.ant-notification-notice'),
    ).not.toBeNull()
  })

  it('searches and selects staff inline for a team', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open Fulfillment' }))
    fireEvent.change(await screen.findByPlaceholderText('Search staff'), {
      target: { value: 'J2502' },
    })

    expect(await screen.findByRole('checkbox', { name: 'Candidate Tran J2502' })).toBeEnabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Candidate Tran J2502' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.getByRole('checkbox', { name: 'Candidate Tran J2502' })).not.toBeChecked()
    expect(screen.getByText('Member Nguyen')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Member' })).toBeChecked()
    expect(await screen.findByRole('button', { name: 'Remove Member Nguyen' })).toBeInTheDocument()
  }, 15_000)

  it('lets an auth admin open a member scoped-access editor', async () => {
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
          <LocationDisplay />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open Fulfillment' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Manage access' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/auth/accounts/account-1/access')
  }, 15_000)

  it('does not expose member access management without AUTH:WRITE', async () => {
    setPermissions(['TEAMS:WRITE'])
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open Fulfillment' }))

    expect(screen.queryByRole('button', { name: 'Manage access' })).not.toBeInTheDocument()
  })

  it('keeps each team expansion independent from the organization tree', async () => {
    vi.mocked(loadTeams).mockResolvedValue(
      pageOf([
        {
          code: 'FULFILLMENT',
          departmentId: 'department-1',
          id: 'team-1',
          memberCount: 2,
          name: 'Fulfillment',
          status: 'active',
        },
        {
          code: 'QUALITY',
          departmentId: 'department-1',
          id: 'team-2',
          memberCount: 1,
          name: 'Quality',
          status: 'active',
        },
      ]),
    )
    render(
      <MemoryRouter>
        <AppProviders>
          <OrganizationPage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Open Fulfillment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open Quality' }))

    expect(await screen.findAllByPlaceholderText('Search staff')).toHaveLength(2)
  })
})
