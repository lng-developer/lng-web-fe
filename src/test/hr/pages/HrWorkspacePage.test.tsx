import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import {
  type EmployeeProfile,
  loadAssignableRoles,
  loadEmployeeAvatar,
  loadEmployeeProfile,
  loadEmployeeProfiles,
  updateEmployeeProfile,
  uploadEmployeeAvatar,
} from '@/features/hr/api/hrApi'
import { HrWorkspacePage } from '@/features/hr/pages/HrWorkspacePage'
import { StaffEditorModal } from '@/features/hr/pages/StaffEditorModal'
import { setPermissions } from '@/shared/auth/session'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/features/hr/api/hrApi', () => ({
  deleteEmployeeProfile: vi.fn(),
  loadAssignableRoles: vi.fn(),
  loadEmployeeAvatar: vi.fn(),
  loadEmployeeProfile: vi.fn(),
  loadEmployeeProfiles: vi.fn(),
  provisionStaff: vi.fn(),
  restoreEmployeeProfile: vi.fn(),
  updateEmployeeProfile: vi.fn(),
  uploadEmployeeAvatar: vi.fn(),
}))

vi.mock('@/features/organization/api/organizationApi', () => ({
  loadDepartments: vi.fn().mockResolvedValue({ items: [] }),
  loadTeams: vi.fn().mockResolvedValue({ items: [] }),
}))

describe('HrWorkspacePage', () => {
  beforeEach(() => {
    queryClient.clear()
    vi.clearAllMocks()
    setPermissions([])
    vi.mocked(loadAssignableRoles).mockResolvedValue([])
  })
  afterEach(() => {
    cleanup()
    setPermissions([])
  })

  it('validates and saves changes across profile tabs', async () => {
    setPermissions(['HR_EMPLOYEES:WRITE', 'HR_COMPENSATION:WRITE'])
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [
        {
          id: 'profile-1',
          employeeCode: 'J2501',
          fullName: 'Jane Nguyen',
          departmentId: 'dep-1',
          teamId: 'team-1',
          department: { id: 'dep-1', name: 'Operations' },
          team: { id: 'team-1', name: 'Fulfillment' },
          jobTitle: 'Operator',
          employmentType: 'FULL_TIME',
          workMode: 'ONSITE',
          status: 'ACTIVE',
          onboardingStatus: 'READY',
          isDeleted: false,
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })
    vi.mocked(loadEmployeeProfile).mockResolvedValue({
      id: 'profile-1',
      accountId: 'account-1',
      employeeCode: 'J2501',
      fullName: 'Jane Nguyen',
      workEmail: 'jane@lng.co',
      personalEmail: 'jane@gmail.com',
      phoneNumber: '0901000001',
      gender: 'FEMALE',
      birthDate: '2000-01-02T00:00:00.000Z',
      address: 'Da Nang',
      emergencyContact: { name: 'John Nguyen', phone: '0901000002', relation: 'Father' },
      departmentId: 'dep-1',
      teamId: 'team-1',
      jobTitle: 'Operator',
      jobLevel: 'L2',
      employmentType: 'FULL_TIME',
      workMode: 'ONSITE',
      startDate: '2026-01-01T00:00:00.000Z',
      probationEndDate: '2026-03-01T00:00:00.000Z',
      endDate: null,
      status: 'ACTIVE',
      contractType: 'LABOR',
      contractNumber: 'HD-001',
      contractStartDate: '2026-01-01T00:00:00.000Z',
      contractEndDate: null,
      promotionDate: null,
      transferDate: null,
      dependantDetails: [],
      dependants: 0,
      identityCard: '001200000001',
      taxIdentification: 'TAX-001',
      socialInsuranceNumber: 'SI-001',
      bankAccount: { bankName: 'VCB', accountNumber: '123456789' },
      baseCurrency: 'VND',
      baseSalary: 15000000,
      allowances: { lunch: 500000, fuel: 300000, other: 0 },
      responsibilityAllowance: 1000000,
      onboardingStatus: 'READY',
      isDeleted: false,
    })
    vi.mocked(updateEmployeeProfile).mockResolvedValue({
      id: 'profile-1',
      employeeCode: 'J2501',
      fullName: 'Jane Nguyen',
      departmentId: 'dep-1',
      teamId: 'team-1',
      status: 'ACTIVE',
      onboardingStatus: 'READY',
      isDeleted: false,
    })
    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Operations')).toBeVisible()
    expect(screen.getByText('Fulfillment')).toBeVisible()
    fireEvent.mouseEnter(screen.getByRole('button', { name: /edit jane nguyen|sửa jane nguyen/i }))
    await waitFor(() => expect(loadEmployeeProfile).toHaveBeenCalledWith('profile-1', true))
    fireEvent.click(screen.getByRole('button', { name: /open jane nguyen|mở jane nguyen/i }))
    const dialog = await screen.findByRole('dialog')
    const editor = within(dialog)
    const tabs = within(await editor.findByRole('tablist'))
    expect(tabs.getByRole('tab', { selected: true })).toHaveTextContent(
      /identity and account|định danh và tài khoản/i,
    )
    const personalTab = tabs.getByRole('tab', {
      name: /personal information|thông tin cá nhân/i,
    })
    const contractTab = tabs.getByRole('tab', {
      name: /contract information|thông tin hợp đồng/i,
    })
    const panel = () => within(editor.getByRole('tabpanel'))
    expect(tabs.getAllByRole('tab')).toHaveLength(7)
    expect(panel().getByLabelText(/employee code|mã nhân viên/i)).not.toBeRequired()
    expect(panel().queryByLabelText(/avatar url|url ảnh đại diện/i)).not.toBeInTheDocument()
    expect(panel().queryByRole('button', { name: /upload avatar|tải ảnh đại diện/i })).toBeNull()
    expect(editor.getByLabelText(/^(bank name|ngân hàng)$/i)).toHaveAttribute('role', 'combobox')
    expect(editor.getByLabelText(/^(start date|ngày bắt đầu)$/i)).not.toBeRequired()

    fireEvent.click(personalTab)
    const phoneNumber = panel().getByLabelText(/phone number|số điện thoại/i)
    expect(phoneNumber).toHaveValue('0901000001')
    await waitFor(() =>
      expect(panel().getByLabelText(/birth date|ngày sinh/i)).toHaveValue('02/01/2000'),
    )
    expect(
      panel()
        .getByLabelText(/birth date|ngày sinh/i)
        .closest('.ant-picker'),
    ).toHaveStyle({
      maxWidth: '100%',
    })
    fireEvent.change(phoneNumber, { target: { value: '0901000003' } })
    const personalEmail = panel().getByLabelText(/personal email|email cá nhân/i)
    fireEvent.change(personalEmail, { target: { value: 'invalid' } })

    fireEvent.click(contractTab)
    const contractNumber = panel().getByLabelText(/contract number|số hợp đồng/i)
    expect(contractNumber).toHaveValue('HD-001')
    fireEvent.change(contractNumber, { target: { value: 'HD-002' } })
    const save = editor.getByRole('button', { name: /save|lưu/i })
    fireEvent.click(save)
    await waitFor(() => expect(personalTab).toHaveAttribute('aria-selected', 'true'))
    expect(updateEmployeeProfile).not.toHaveBeenCalled()

    fireEvent.change(personalEmail, { target: { value: 'jane.new@gmail.com' } })
    fireEvent.click(tabs.getByRole('tab', { name: /dependants|người phụ thuộc/i }))
    const dependantPanel = panel()
    expect(
      dependantPanel.getByRole('spinbutton', { name: /number of dependants|số người phụ thuộc/i }),
    ).toHaveValue('0')
    fireEvent.click(
      dependantPanel.getByRole('button', { name: /add dependant|thêm người phụ thuộc/i }),
    )
    expect(dependantPanel.getByLabelText(/full name|họ và tên/i)).toBeVisible()
    fireEvent.click(
      dependantPanel.getByRole('button', { name: /remove dependant|xóa người phụ thuộc/i }),
    )
    expect(dependantPanel.queryByLabelText(/full name|họ và tên/i)).not.toBeInTheDocument()

    fireEvent.click(contractTab)
    expect(panel().getByLabelText(/contract number|số hợp đồng/i)).toHaveValue('HD-002')
    fireEvent.click(save)

    await waitFor(() =>
      expect(updateEmployeeProfile).toHaveBeenCalledWith(
        'profile-1',
        expect.objectContaining({
          baseSalary: 15000000,
          contractNumber: 'HD-002',
          dependantDetails: [],
          personalEmail: 'jane.new@gmail.com',
          phoneNumber: '0901000003',
        }),
      ),
    )
  }, 60_000)

  it.for([
    { photo: 'current', uploadName: 'avatar.png' },
    { photo: 'selected', uploadName: 'new-avatar.png' },
  ])(
    'crops and saves the $photo photo directly in the avatar editor',
    { timeout: 60_000 },
    async ({ photo, uploadName }, { onTestFinished }) => {
      setPermissions(['HR_EMPLOYEES:WRITE'])
      const profile: EmployeeProfile = {
        id: 'profile-1',
        employeeCode: 'J2501',
        fullName: 'Jane Nguyen',
        departmentId: null,
        teamId: null,
        status: 'ACTIVE',
        onboardingStatus: 'READY',
        isDeleted: false,
        avatarAssetId: 'asset-existing',
        avatarUrl: '/api/hr/employee-profiles/profile-1/avatar',
      }
      const currentAvatar = 'data:image/png;base64,b2xk'
      vi.mocked(loadEmployeeProfile).mockResolvedValue(profile)
      vi.mocked(loadEmployeeAvatar).mockResolvedValue(currentAvatar)
      vi.mocked(updateEmployeeProfile).mockResolvedValue(profile)
      const updated = { ...profile, avatarAssetId: null, avatarUrl: 'data:image/png;base64,bmV3' }
      vi.mocked(uploadEmployeeAvatar).mockImplementation(async () => {
        vi.mocked(loadEmployeeProfile).mockResolvedValue(updated)
        return updated
      })
      const onSaved = vi.fn()
      const image = document.createElement('img')
      Object.defineProperties(image, {
        naturalWidth: { value: 640 },
        naturalHeight: { value: 320 },
      })
      vi.stubGlobal(
        'Image',
        vi.fn(function () {
          return image
        }),
      )
      vi.stubGlobal(
        'URL',
        class extends URL {
          static createObjectURL = vi.fn(() => 'blob:http://localhost/avatar')
          static revokeObjectURL = vi.fn()
        },
      )
      const drawImage = vi.fn()
      const getContext = vi
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
      const toBlob = vi
        .spyOn(HTMLCanvasElement.prototype, 'toBlob')
        .mockImplementation((callback) => callback(new Blob(['crop'], { type: 'image/png' })))
      onTestFinished(() => {
        cleanup()
        toBlob.mockRestore()
        getContext.mockRestore()
        vi.unstubAllGlobals()
      })

      render(
        <MemoryRouter>
          <AppProviders>
            <StaffEditorModal editor={profile} onClose={vi.fn()} onSaved={onSaved} />
          </AppProviders>
        </MemoryRouter>,
      )

      const editor = within(await screen.findByRole('dialog'))
      if (photo === 'current') {
        fireEvent.change(await editor.findByLabelText(/full name|họ và tên/i), {
          target: { value: 'Jane Pending' },
        })
      }
      fireEvent.click(await editor.findByRole('tab', { name: /^(avatar|ảnh đại diện)$/i }))
      const tabPanel = editor.getByRole('tabpanel')
      const avatarImage = await within(tabPanel).findByRole('img', { name: 'Jane Nguyen' })
      expect(avatarImage).toHaveAttribute('src', currentAvatar)
      const avatarPanel = within(tabPanel)
      if (photo === 'selected') {
        const newAvatar = new File(['new'], 'new-avatar.jpg', { type: 'image/jpeg' })
        fireEvent.change(tabPanel.querySelector('input[type="file"]')!, {
          target: { files: [newAvatar] },
        })
        fireEvent.load(image)
      } else {
        fireEvent.click(
          avatarPanel.getByLabelText(/^(avatar preview|xem trước ảnh đại diện)$/i, {
            selector: 'button',
          }),
        )
      }
      const cropTitle = await screen.findByText(/^(edit photo|chỉnh sửa ảnh)$/i, {
        selector: '.ant-modal-title',
      })
      const cropDialog = cropTitle.closest<HTMLElement>('[role="dialog"]')!
      const preview = within(cropDialog)
      if (photo === 'current') fireEvent.load(image)

      const zoomIn = preview.getByLabelText(/zoom in|phóng to/i, { selector: 'button' })
      const slider = preview.getByRole('slider', { name: /zoom|thu phóng/i })
      const frame = preview.getByLabelText(/avatar crop area|khung cắt ảnh đại diện/i)
      const [photoContext, frameImage] = Array.from(frame.querySelectorAll('img'))
      expect(photoContext).toHaveAttribute(
        'src',
        photo === 'current' ? currentAvatar : 'blob:http://localhost/avatar',
      )
      expect(photoContext.parentElement).toBe(frameImage.parentElement?.parentElement)
      fireEvent.click(zoomIn)
      fireEvent.click(zoomIn)
      fireEvent.keyDown(slider, { key: 'ArrowRight', keyCode: 39 })
      expect(slider).toHaveAttribute('aria-valuetext', '125%')
      expect(frameImage).toHaveStyle({ left: '-75%', width: '250%' })
      expect(photoContext.style.cssText).toBe(frameImage.style.cssText)
      Object.defineProperty(frame, 'setPointerCapture', { value: vi.fn() })
      vi.spyOn(photoContext.parentElement!, 'getBoundingClientRect').mockReturnValue({
        width: 200,
      } as DOMRect)
      fireEvent.pointerDown(frame, { pointerId: 1, button: 0, clientX: 100 })
      fireEvent.pointerMove(frame, { pointerId: 1, clientX: 110 })
      expect(Number.parseFloat(frameImage.style.left)).toBeCloseTo(-70)
      fireEvent.click(preview.getByText(/^(save photo|lưu ảnh)$/i, { selector: 'span' }))

      await waitFor(() =>
        expect(avatarPanel.getByAltText('Jane Nguyen')).toHaveAttribute('src', updated.avatarUrl),
      )
      expect(onSaved).not.toHaveBeenCalled()
      expect(updateEmployeeProfile).not.toHaveBeenCalled()
      expect(drawImage).toHaveBeenCalledOnce()
      const [source, left, top, width, height] = drawImage.mock.calls[0]
      expect(source).toBe(image)
      expect(left).toBeCloseTo(-358.4)
      expect([top, width, height]).toEqual([-64, 1280, 640])
      expect(uploadEmployeeAvatar).toHaveBeenCalledWith(
        'profile-1',
        expect.objectContaining({ name: uploadName, size: 4, type: 'image/png' }),
      )
      if (photo === 'current') {
        fireEvent.click(
          editor.getByRole('tab', { name: /identity and account|định danh và tài khoản/i }),
        )
        expect(editor.getByLabelText(/full name|họ và tên/i)).toHaveValue('Jane Pending')
      }
    },
  )

  it('opens profile tabs with disabled fields and hides compensation without permission', async () => {
    const profile: EmployeeProfile = {
      id: 'profile-1',
      employeeCode: 'J2501',
      fullName: 'Jane Nguyen',
      departmentId: null,
      teamId: null,
      status: 'ACTIVE',
      onboardingStatus: 'READY',
      isDeleted: false,
      contractNumber: 'HD-001',
      avatarUrl: 'data:image/png;base64,b2xk',
    }
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [profile],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })
    vi.mocked(loadEmployeeProfile).mockResolvedValue(profile)

    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /open jane nguyen|mở jane nguyen/i }))
    const detail = within(await screen.findByRole('dialog'))
    fireEvent.click(
      await detail.findByRole('tab', { name: /contract information|thông tin hợp đồng/i }),
    )
    const contract = within(detail.getByRole('tabpanel')).getByLabelText(
      /contract number|số hợp đồng/i,
    )
    expect(contract).toHaveValue('HD-001')
    expect(contract).toBeDisabled()
    expect(detail.queryByRole('tab', { name: /compensation|lương và phụ cấp/i })).toBeNull()
    expect(detail.queryByRole('button', { name: /save|lưu/i })).toBeNull()
    fireEvent.click(detail.getByRole('tab', { name: /^(avatar|ảnh đại diện)$/i }))
    expect(detail.getByRole('tabpanel').querySelector('input[type="file"]')).toBeNull()
    fireEvent.click(
      detail.getByLabelText(/^(avatar preview|xem trước ảnh đại diện)$/i, {
        selector: 'button',
      }),
    )
    const previewTitle = await screen.findByText(/^(avatar preview|xem trước ảnh đại diện)$/i, {
      selector: '.ant-modal-title',
    })
    const preview = within(previewTitle.closest<HTMLElement>('[role="dialog"]')!)
    expect(preview.getByAltText(/avatar preview|xem trước ảnh đại diện/i)).toHaveAttribute(
      'src',
      profile.avatarUrl,
    )
    expect(preview.queryByText(/^(edit photo|chỉnh sửa ảnh)$/i)).toBeNull()
    fireEvent.click(preview.getByText(/^(close|đóng)$/i, { selector: 'span' }))
    fireEvent.click(detail.getByText(/^(close|đóng)$/i, { selector: 'span' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the staff provisioning form for HR writers', async () => {
    setPermissions(['HR_EMPLOYEES:WRITE'])
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 100, total: 0, totalPages: 0 },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /add staff|thêm nhân viên/i }))

    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByLabelText(/employee code|mã nhân viên/i)).not.toBeInTheDocument()
    expect(await screen.findByLabelText(/employee code|mã nhân viên/i)).toBeInTheDocument()
    expect(screen.getByRole('dialog').closest('.ant-modal')).toHaveStyle({ width: '1180px' })
    expect(screen.getAllByText(/add staff|thêm nhân viên/i).length).toBeGreaterThan(0)
    expect(screen.getByLabelText(/employee code|mã nhân viên/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/base salary|lương cơ bản/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/employee code|mã nhân viên/i)).toBeRequired()
    expect(screen.getByLabelText(/full name|họ và tên/i)).toBeRequired()
    expect(screen.getByLabelText(/work email|email công việc/i)).toBeRequired()
    expect(
      within(screen.getByRole('dialog')).getByLabelText(/department|phòng ban/i),
    ).not.toBeRequired()
    expect(screen.getByLabelText(/^(start date|ngày bắt đầu)$/i)).not.toBeRequired()
    expect(screen.getByLabelText(/base salary|lương cơ bản/i)).not.toBeRequired()
  })

  it('loads a protected staff avatar through the authenticated API client', async () => {
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [
        {
          id: 'profile-test',
          employeeCode: 'TEST',
          fullName: 'Test Employee',
          avatarAssetId: 'asset-test',
          avatarUrl: '/api/hr/employee-profiles/profile-test/avatar',
          departmentId: null,
          teamId: null,
          status: 'ACTIVE',
          onboardingStatus: 'READY',
          isDeleted: false,
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })
    vi.mocked(loadEmployeeAvatar).mockResolvedValue('data:image/png;base64,dGVzdA==')

    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('button', { name: /test employee/i })).toBeVisible()
    await waitFor(() =>
      expect(
        document.querySelector('img[src="data:image/png;base64,dGVzdA=="]'),
      ).toBeInTheDocument(),
    )
  })

  it('filters the directory to incomplete profiles when the metric is selected', async () => {
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [
        {
          id: 'profile-incomplete',
          employeeCode: 'INC001',
          fullName: 'Incomplete Employee',
          departmentId: null,
          teamId: null,
          status: 'ACTIVE',
          onboardingStatus: 'PROFILE_INCOMPLETE',
          isDeleted: false,
        },
        {
          id: 'profile-ready',
          employeeCode: 'READY001',
          fullName: 'Ready Employee',
          departmentId: null,
          teamId: null,
          status: 'ACTIVE',
          onboardingStatus: 'READY',
          isDeleted: false,
        },
      ],
      pagination: { page: 1, limit: 100, total: 2, totalPages: 1 },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    await screen.findByRole('button', { name: /incomplete employee/i })
    fireEvent.click(screen.getByRole('button', { name: /profile incomplete|chưa hoàn tất hồ sơ/i }))

    expect(screen.getByRole('button', { name: /incomplete employee/i })).toBeVisible()
    expect(screen.queryByRole('button', { name: /ready employee/i })).not.toBeInTheDocument()
  })

  it('combines directory filters across API pages and clears them together', async () => {
    const operations = { id: 'operations', name: 'Operations' }
    const design = { id: 'design', name: 'Design' }
    const shipping = { id: 'shipping', name: 'Shipping' }
    const packing = { id: 'packing', name: 'Packing' }
    const studio = { id: 'studio', name: 'Studio' }
    const staff: EmployeeProfile[] = [
      {
        id: 'alex',
        fullName: 'Alex Nguyen',
        employeeCode: 'STAFF-01',
        department: operations,
        departmentId: operations.id,
        team: shipping,
        teamId: shipping.id,
        status: 'ACTIVE',
        onboardingStatus: 'READY',
        isDeleted: false,
      },
      {
        id: 'bao',
        fullName: 'Bao Nguyen',
        employeeCode: 'STAFF-02',
        department: operations,
        departmentId: operations.id,
        team: packing,
        teamId: packing.id,
        status: 'PROBATION',
        onboardingStatus: 'PROFILE_INCOMPLETE',
        isDeleted: false,
      },
      {
        id: 'casey',
        fullName: 'Casey Nguyen',
        employeeCode: 'STAFF-03',
        department: design,
        departmentId: design.id,
        team: studio,
        teamId: studio.id,
        jobTitle: 'Illustrator',
        status: 'ACTIVE',
        onboardingStatus: 'READY',
        isDeleted: false,
      },
    ]
    vi.mocked(loadEmployeeProfiles).mockImplementation(async (_, __, page = 1) => ({
      items: page === 1 ? staff.slice(0, 2) : staff.slice(2),
      pagination: { page, limit: 2, total: 3, totalPages: 2 },
    }))

    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    const row = (name: string) => screen.queryByText(name, { exact: true })?.closest('tr') ?? null
    const select = async (label: string, option: string) => {
      fireEvent.mouseDown(screen.getByLabelText(label))
      fireEvent.click((await screen.findAllByText(option, { exact: true })).at(-1)!)
    }

    expect((await screen.findByText('Casey Nguyen')).closest('tr')).toBeVisible()
    expect(loadEmployeeProfiles).toHaveBeenCalledWith(false, expect.any(AbortSignal), 2)
    await select('Department', 'Operations')
    expect(row('Casey Nguyen')).not.toBeInTheDocument()
    expect(row('Bao Nguyen')).toBeVisible()

    await select('Team', 'Packing')
    expect(row('Alex Nguyen')).not.toBeInTheDocument()
    expect(row('Bao Nguyen')).toBeVisible()

    await select('Department', 'Design')
    expect(row('Casey Nguyen')).toBeVisible()
    await select('Status', 'On leave')
    expect(row('Casey Nguyen')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await select('Profile status', 'Profile incomplete')
    expect(row('Bao Nguyen')).toBeVisible()
    expect(row('Alex Nguyen')).not.toBeInTheDocument()

    const search = screen.getByRole('textbox', { name: 'Search staff' })
    fireEvent.change(search, { target: { value: 'illustrator' } })
    expect(row('Casey Nguyen')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(search).toHaveValue('')
    fireEvent.change(search, { target: { value: 'illustrator' } })
    expect(row('Casey Nguyen')).toBeVisible()
    expect(row('Alex Nguyen')).not.toBeInTheDocument()
    expect(loadEmployeeProfiles).toHaveBeenCalledTimes(2)
  })

  it('does not load profile details when scrolling moves a staff row under the pointer', async () => {
    vi.mocked(loadEmployeeProfiles).mockResolvedValue({
      items: [
        {
          id: 'profile-test',
          employeeCode: 'TEST',
          fullName: 'Test Employee',
          departmentId: null,
          teamId: null,
          status: 'ACTIVE',
          onboardingStatus: 'READY',
          isDeleted: false,
        },
      ],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    })

    render(
      <MemoryRouter>
        <AppProviders>
          <HrWorkspacePage />
        </AppProviders>
      </MemoryRouter>,
    )

    fireEvent.mouseEnter(await screen.findByRole('button', { name: /test employee/i }))

    expect(loadEmployeeProfile).not.toHaveBeenCalled()
  })
})
