import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const navigateMock = vi.hoisted(() => vi.fn())

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigateMock,
}))

vi.mock('@/features/hr/api/hrApi', () => ({
  loadEmployeeAvatar: vi.fn(),
  loadMyEmployeeProfile: vi.fn(),
  updateMyPersonalProfile: vi.fn(),
  uploadMyEmployeeAvatar: vi.fn(),
}))

import { ProfileSetupPage } from '@/features/auth/setup/pages/ProfileSetupPage'
import {
  loadEmployeeAvatar,
  loadMyEmployeeProfile,
  updateMyPersonalProfile,
  uploadMyEmployeeAvatar,
} from '@/features/hr/api/hrApi'
import { ApiError } from '@/shared/api'
import { setAccount } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { hrKeys } from '@/features/hr/api/hrKeys'

describe('ProfileSetupPage', () => {
  afterEach(cleanup)

  beforeEach(async () => {
    vi.clearAllMocks()
    setAccount(null)
    navigateMock.mockReset()
    await i18n.changeLanguage('en')
    vi.mocked(loadMyEmployeeProfile).mockResolvedValue({
      id: 'profile-1',
      employeeCode: 'J2601',
      fullName: 'Jane Nguyen',
      departmentId: 'department-1',
      teamId: 'team-1',
      department: { id: 'department-1', name: 'Production' },
      team: { id: 'team-1', name: 'Team A' },
      status: 'ACTIVE',
      onboardingStatus: 'PROFILE_INCOMPLETE',
      isDeleted: false,
    })
  })

  it('does not request HR data when setup is required for an order-only account', () => {
    setAccount({
      id: 'account-1',
      email: 'reader@example.com',
      actionRbac: true,
      permissions: ['ORDERS:LIST'],
    })
    renderProfileSetup()
    expect(screen.getByText(/contact your administrator/i)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible()
    expect(loadMyEmployeeProfile).not.toHaveBeenCalled()
    expect(loadEmployeeAvatar).not.toHaveBeenCalled()
  })

  it('limits a self reader to granted data without avatar or save actions', async () => {
    setAccount({
      id: 'account-1',
      email: 'reader@example.com',
      actionRbac: true,
      permissions: ['HR_EMPLOYEES:READ_SELF'],
    })
    renderProfileSetup()
    expect(await screen.findByText('Jane Nguyen')).toBeVisible()
    expect(screen.getByText(/contact your administrator/i)).toBeVisible()
    expect(screen.queryByRole('button', { name: /Upload avatar/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Complete setup/i })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('tab', { name: /Compensation|Legal information/i }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Phone number')).toBeDisabled()
  })

  it('includes emergency details when saving from the personal tab alone', async () => {
    setAccount({
      id: 'account-1',
      email: 'writer@example.com',
      actionRbac: true,
      permissions: ['HR_EMPLOYEES:READ_SELF', 'HR_EMPLOYEES:UPDATE_PERSONAL_SELF'],
    })
    const emergencyContact = { name: 'Parent', phone: '0911111111', relation: 'PARENT' }
    const profile = {
      ...(await loadMyEmployeeProfile()),
      phoneNumber: '0900000000',
      personalEmail: 'writer@example.com',
      address: 'Office',
      emergencyContact,
    }
    vi.mocked(loadMyEmployeeProfile).mockResolvedValue(profile)
    vi.mocked(updateMyPersonalProfile).mockResolvedValue(profile)
    renderProfileSetup()
    await screen.findByDisplayValue('Office')
    fireEvent.click(screen.getByRole('button', { name: /Complete setup/ }))
    await waitFor(() =>
      expect(updateMyPersonalProfile).toHaveBeenCalledWith(
        expect.objectContaining({ emergencyContact }),
      ),
    )
  })

  it.each([false, true])(
    'submits profile and routes correctly (initial password required: %s)',
    async (passwordSetupRequired) => {
      setAccount({ id: 'account-1', email: 'jane@lngwork.co', passwordSetupRequired })
      vi.mocked(updateMyPersonalProfile).mockResolvedValue({
        id: 'profile-1',
        employeeCode: 'J2601',
        fullName: 'Jane Nguyen',
        departmentId: 'department-1',
        teamId: 'team-1',
        status: 'ACTIVE',
        onboardingStatus: 'READY',
        isDeleted: false,
      })

      renderProfileSetup()

      expect(await screen.findByText('Jane Nguyen')).toBeVisible()
      fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '0900000000' } })
      fireEvent.change(screen.getByLabelText('Personal email'), {
        target: { value: 'jane@example.com' },
      })
      fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Ha Noi' } })
      fireEvent.click(screen.getByRole('tab', { name: /Emergency contact/i }))
      fireEvent.change(screen.getByLabelText('Emergency contact', { selector: 'input' }), {
        target: { value: 'Parent' },
      })
      fireEvent.change(screen.getByLabelText('Emergency phone'), {
        target: { value: '0911111111' },
      })
      await selectRelationship('Parent')
      fireEvent.click(
        screen.getByRole('button', { name: passwordSetupRequired ? /Continue/ : /Complete setup/ }),
      )

      await waitFor(() =>
        expect(updateMyPersonalProfile).toHaveBeenCalledWith(
          expect.objectContaining({
            phoneNumber: '0900000000',
            personalEmail: 'jane@example.com',
            address: 'Ha Noi',
            emergencyContact: { name: 'Parent', phone: '0911111111', relation: 'PARENT' },
          }),
        ),
      )
      expect(navigateMock).toHaveBeenCalledWith(
        passwordSetupRequired ? '/setup/password' : '/operations-dashboard',
        { replace: true },
      )
      expect(updateMyPersonalProfile).not.toHaveBeenCalledWith(
        expect.objectContaining({ workEmail: expect.anything() }),
      )
      expect(uploadMyEmployeeAvatar).not.toHaveBeenCalled()
    },
  )

  it('saves an avatar from the HR profile without submitting or resetting the personal form', async () => {
    const avatarUrl = '/api/hr/employee-profiles/me/avatar'
    const image = 'data:image/png;base64,YXZhdGFy'
    const { queryClient } = renderProfileSetup(true)

    await screen.findByText('Jane Nguyen')
    const profile = queryClient.getQueryData<Awaited<ReturnType<typeof loadMyEmployeeProfile>>>(
      hrKeys.myProfile(),
    )!
    vi.mocked(uploadMyEmployeeAvatar).mockResolvedValueOnce({
      ...profile,
      avatarAssetId: 'new-asset',
      avatarUrl,
    })
    vi.mocked(loadEmployeeAvatar).mockResolvedValueOnce(image)

    const phone = screen.getByLabelText('Phone number')
    fireEvent.change(phone, { target: { value: '0900000000' } })
    const avatar = new File(['avatar'], 'avatar.png', { type: 'image/png' })
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [avatar] },
    })

    await waitFor(() => expect(vi.mocked(uploadMyEmployeeAvatar).mock.calls[0]?.[0]).toBe(avatar))
    expect(await screen.findByRole('img', { name: 'Jane Nguyen' })).toHaveAttribute('src', image)
    expect(await screen.findByText('Profile photo saved')).toBeInTheDocument()
    expect(queryClient.getQueryData(hrKeys.myProfile())).toMatchObject({
      avatarAssetId: 'new-asset',
    })
    expect(phone).toHaveValue('0900000000')
    expect(updateMyPersonalProfile).not.toHaveBeenCalled()
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('keeps the saved avatar when a replacement fails', async () => {
    const existing = await loadMyEmployeeProfile()
    vi.mocked(loadMyEmployeeProfile).mockResolvedValueOnce({
      ...existing,
      avatarAssetId: 'old-asset',
      avatarUrl: '/api/hr/employee-profiles/me/avatar',
    })
    const image = 'data:image/png;base64,b2xk'
    vi.mocked(loadEmployeeAvatar).mockResolvedValueOnce(image)
    vi.mocked(uploadMyEmployeeAvatar).mockRejectedValueOnce(new Error('Upload failed'))
    renderProfileSetup(true)

    await screen.findByRole('img', { name: 'Jane Nguyen' })
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [new File(['new'], 'new.png', { type: 'image/png' })] },
    })

    expect(await screen.findByText('Could not upload the profile photo. Try again.')).toBeVisible()
    expect(screen.getByRole('img', { name: 'Jane Nguyen' })).toHaveAttribute('src', image)
    expect(screen.getByRole('button', { name: /Upload avatar/ })).toBeEnabled()
  })

  it('shows the normalized submit error in the designed feedback toast', async () => {
    let rejectUpdate!: (cause: Error) => void
    vi.mocked(updateMyPersonalProfile).mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectUpdate = reject
        }),
    )
    renderProfileSetup()

    await screen.findByText('Jane Nguyen')
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '0900000000' } })
    fireEvent.change(screen.getByLabelText('Personal email'), {
      target: { value: 'duplicate@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'Ha Noi' } })
    fireEvent.click(screen.getByRole('tab', { name: /Emergency contact/i }))
    fireEvent.change(screen.getByLabelText('Emergency contact', { selector: 'input' }), {
      target: { value: 'Parent' },
    })
    fireEvent.change(screen.getByLabelText('Emergency phone'), { target: { value: '0911111111' } })
    await selectRelationship('Parent')
    fireEvent.click(screen.getByRole('button', { name: /Complete setup/ }))
    await waitFor(() => expect(updateMyPersonalProfile).toHaveBeenCalledOnce())

    fireEvent.click(screen.getByRole('tab', { name: /Personal information/i }))
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Personal email'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: '' } })
    rejectUpdate(
      new ApiError('Employee profile has duplicate fields', {
        code: 'CONFLICT_ERROR',
        status: 409,
        details: { field: 'personalEmail' },
      }),
    )

    const title = await screen.findByText('Information already in use')
    expect(title.closest('.ant-notification-notice')).not.toBeNull()
    expect(
      await screen.findAllByText('Personal email belongs to another employee profile'),
    ).toHaveLength(2)
    expect(screen.getByLabelText('Personal email')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Phone number')).toHaveValue('0900000000')
    expect(screen.getByLabelText('Personal email')).toHaveValue('duplicate@example.com')
    expect(screen.getByLabelText('Address')).toHaveValue('Ha Noi')
    fireEvent.click(screen.getByRole('tab', { name: /Emergency contact/i }))
    expect(screen.getByLabelText('Emergency contact', { selector: 'input' })).toHaveValue('Parent')
    expect(screen.getByLabelText('Emergency phone')).toHaveValue('0911111111')
    expect(screen.getByLabelText('Relationship').closest('.ant-select')).toHaveTextContent('Parent')
    expect(loadMyEmployeeProfile).toHaveBeenCalledTimes(1)
  })

  it('offers language switching during account setup', async () => {
    renderProfileSetup()

    await screen.findByText('Jane Nguyen')
    expect(screen.getByRole('button', { name: 'Language' })).toBeVisible()
  })
})

function renderProfileSetup(embedded = false) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return {
    queryClient,
    ...render(
      <AntdApp>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[embedded ? '/hr/me/profile' : '/setup/profile']}>
            <Routes>
              <Route path="/setup/profile" element={<ProfileSetupPage />} />
              <Route path="/hr/me/profile" element={<ProfileSetupPage embedded />} />
              <Route path="/operations-dashboard" element={<h1>Workspace reached</h1>} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </AntdApp>,
    ),
  }
}

async function selectRelationship(label: string) {
  const select = document.querySelector('#emergencyContact_relation')
  if (!select) throw new Error('Emergency contact relationship select was not rendered')
  fireEvent.mouseDown(select)
  const options = await screen.findAllByText(label)
  fireEvent.click(options.find((option) => option.closest('.ant-select-item-option'))!)
}
