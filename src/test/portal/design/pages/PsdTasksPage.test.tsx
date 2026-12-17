import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import { listShops } from '@/features/portal/shops/api/shopApi'

let useRealTable = false
vi.mock('@/app/common/CoreDataTable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/common/CoreDataTable')>()
  const mock = await import('@/test/mocks/CoreDataTable')
  return {
    CoreDataTable: (props: Parameters<typeof actual.CoreDataTable>[0]) =>
      useRealTable ? (
        <actual.CoreDataTable {...props} />
      ) : (
        <mock.CoreDataTable {...(props as Parameters<typeof mock.CoreDataTable>[0])} />
      ),
  }
})

import { AppProviders } from '@/app/providers/AppProviders'
import { PsdTasksPage } from '@/features/portal/design/pages/PsdTasksPage'
import { ApiError } from '@/shared/api/apiError'
import i18n from '@/shared/i18n/i18n'
import { downloadMediaAsset } from '@/shared/media'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('@/shared/media', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/media')>()),
  downloadMediaAsset: vi.fn().mockResolvedValue(undefined),
}))

let mockSearchParams = new URLSearchParams('')
let mockPermissions = ['DESIGN:WRITE', 'DESIGN:WORK', 'DESIGN:REVIEW']
let mockScaleFileSummary:
  | { totalFileCount: number; scaledFileCount: number; pendingFileCount: number }
  | undefined
let mockSalesChannelCode = 'AMAZON'
let mockHasAsin = true
let mockListingImages: { productImageUrl?: string; productImageFallbackUrl?: string } = {}
let mockTaskTotal = 1
let mockTaskStatus = 'REQUESTED'
let mockAssignedDesignerId: string | null = null
const currentAccountId = '6a339b5a033e2ff7753522c3'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useSearchParams: () => [mockSearchParams, vi.fn()],
  useParams: () => ({}),
  useRouteLoaderData: () => ({
    account: { id: currentAccountId },
    permissions: mockPermissions,
    roles: [],
    scopes: [],
  }),
}))

vi.mock('@/features/portal/shops/api/shopApi', () => ({
  listShops: vi.fn().mockResolvedValue({
    items: [{ id: 'shop-1', name: 'Evermood LLC', status: 'ACTIVE' }],
    pagination: { total: 1, page: 1, limit: 100 },
  }),
}))

vi.mock('@/features/portal/design/api/designApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/portal/design/api/designApi')>()
  return {
    ...actual,
    listDesignTasks: vi.fn().mockImplementation(async () => ({
      items: [
        {
          id: 'psd-1',
          scaleFileSummary: mockScaleFileSummary,
          taskType: 'PSD_TEMPLATE',
          status: mockTaskStatus,
          assignedDesignerId:
            mockAssignedDesignerId ??
            (['ASSIGNED', 'IN_PROGRESS', 'REJECTED'].includes(mockTaskStatus)
              ? currentAccountId
              : null),
          priority: 'HIGH',
          shop: { id: 'shop-1', name: 'Example studio' },
          listing: {
            sku: 'SKU-TEST-001',
            asin: mockSalesChannelCode === 'AMAZON' && mockHasAsin ? 'B001TESTASIN' : null,
            title: 'Personalized ornament',
            ...mockListingImages,
            etsyListingId: mockSalesChannelCode === 'ETSY' ? '1234567890' : null,
            salesChannelCode: mockSalesChannelCode,
            seller: { name: 'Nguyen Duc Son', employeeCode: 'J2504' },
          },
          createdAt: '2026-09-18T10:00:00.000Z',
          updatedAt: '2026-09-18T10:00:00.000Z',
          latestSubmission:
            mockTaskStatus === 'APPROVED'
              ? {
                  approvedAssetId: 'approved-asset',
                  assets: [
                    { id: 'draft-asset', downloadUrl: '/draft', originalFilename: 'draft.psd' },
                    {
                      id: 'approved-asset',
                      downloadUrl: '/approved',
                      originalFilename: 'approved.psd',
                    },
                  ],
                }
              : null,
        },
      ],
      pagination: { total: mockTaskTotal, page: 1, limit: 10 },
    })),
    getDesignSummary: vi.fn().mockResolvedValue({
      total: 1,
      unassigned: 1,
      active: 1,
      byStatus: { REQUESTED: 1 },
      byTaskType: { PSD_TEMPLATE: 1 },
    }),
    downloadPsdTasksXlsx: vi.fn().mockResolvedValue(undefined),
    getDesignTask: vi
      .fn()
      .mockResolvedValue({ history: [{ action: 'Created', at: '2026-09-18T10:00:00.000Z' }] }),
    listDesignAssignees: vi
      .fn()
      .mockResolvedValue([{ id: 'new-designer', fullName: 'New Designer' }]),
    assignDesignTask: vi.fn().mockResolvedValue({}),
    startDesignTask: vi.fn(),
    approveDesignTask: vi.fn(),
    rejectDesignTask: vi.fn(),
    reopenDesignTask: vi.fn(),
    submitDesignTask: vi.fn(),
    uploadDesignAsset: vi.fn(),
    deleteDesignTask: vi.fn(),
    updateDesignTask: vi.fn(),
    updateDesignTaskPriority: vi.fn(),
  }
})

describe('PsdTasksPage', () => {
  afterEach(() => useAuthStore.getState().reset())

  it.each([null, 'SHOPS:LIST', 'SHOPS:LOOKUP'])(
    'only shows and fetches the shop filter when granted shop access (%s)',
    async (grant) => {
      useAuthStore.setState({
        account: {
          id: 'designer',
          email: 'designer@example.test',
          actionRbac: true,
          permissions: ['DESIGN:LIST_PSD', ...(grant ? [grant] : [])],
        },
      })
      render(
        <AppProviders>
          <PsdTasksPage />
        </AppProviders>,
      )
      await screen.findByText('B001TESTASIN')
      expect(listShops).toHaveBeenCalledTimes(grant ? 1 : 0)
      expect(Boolean(screen.queryByRole('combobox', { name: 'Shop' }))).toBe(Boolean(grant))
    },
  )

  it.each([
    [['DESIGN:LIST_PSD'], false],
    [['DESIGN:EXPORT_PSD'], false],
    [['DESIGN:LIST_PSD', 'DESIGN:EXPORT_PSD'], true],
  ] as const)('checks both grants before showing PSD export (%j)', async (permissions, visible) => {
    useAuthStore.setState({
      account: {
        id: 'designer',
        email: 'designer@example.test',
        actionRbac: true,
        permissions: [...permissions],
      },
    })
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(Boolean(screen.queryByRole('button', { name: 'Export Excel' }))).toBe(visible)
  })

  it.each(['APPROVED', 'CANCELLED'])(
    'keeps priority read-only for a %s task even with the priority grant',
    async (status) => {
      mockTaskStatus = status
      useAuthStore.setState({
        account: {
          id: currentAccountId,
          email: 'qc@example.test',
          actionRbac: true,
          permissions: ['DESIGN:LIST_PSD', 'DESIGN:UPDATE_PRIORITY'],
        },
      })
      render(
        <AppProviders>
          <PsdTasksPage />
        </AppProviders>,
      )
      await screen.findByText('B001TESTASIN')
      expect(screen.queryByRole('combobox', { name: 'Priority' })).not.toBeInTheDocument()
      expect(screen.getByText('High')).toBeInTheDocument()
    },
  )

  it.each(['shop-1', 'shop-2'])(
    'checks the task shop before allowing priority changes or QC for %s',
    async (shopId) => {
      mockTaskStatus = 'SUBMITTED'
      useAuthStore.setState({
        account: {
          id: currentAccountId,
          email: 'qc@example.test',
          actionRbac: true,
          scopes: [
            {
              scopeType: 'shop',
              scopeId: shopId,
              assignmentId: 'test',
              roles: [],
              resourceId: null,
              permissions: ['DESIGN:REJECT', 'DESIGN:UPDATE_PRIORITY'],
            },
          ],
        },
      })
      render(
        <AppProviders>
          <PsdTasksPage />
        </AppProviders>,
      )
      await screen.findByText('B001TESTASIN')
      expect(Boolean(screen.queryByRole('combobox', { name: 'Priority' }))).toBe(
        shopId === 'shop-1',
      )
      expect(Boolean(screen.queryByRole('button', { name: 'Reject' }))).toBe(shopId === 'shop-1')
      expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    },
  )
  it('distinguishes a list failure from an empty result and blocks export until retry succeeds', async () => {
    const api = await import('@/features/portal/design/api/designApi')
    vi.mocked(api.listDesignTasks).mockRejectedValueOnce(new ApiError('Failed', { status: 403 }))
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load design tasks.')
    expect(screen.queryByText('No matching design tasks.')).not.toBeInTheDocument()
    const exportButton = screen.getByRole('button', { name: 'Export Excel' })
    expect(exportButton).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByText('B001TESTASIN')
    expect(exportButton).toBeEnabled()
  })

  it('keeps results visible and avoids fake zero counts when the summary fails', async () => {
    const api = await import('@/features/portal/design/api/designApi')
    vi.mocked(api.getDesignSummary).mockRejectedValueOnce(new ApiError('Failed', { status: 403 }))
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load task counts.')
    expect(screen.getByRole('tab', { name: /^All/ })).toHaveTextContent(/^All$/)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /^All/ })).toHaveTextContent(/All\s*1/),
    )
    expect(api.listDesignTasks).toHaveBeenCalledTimes(1)
  })

  it('preserves server-paginated shop results and resets filters without losing the channel or status', async () => {
    mockSearchParams = new URLSearchParams('salesChannelCode=amazon')
    const api = await import('@/features/portal/design/api/designApi')
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('tab', { name: /Requested/ }))
    const filters = within(screen.getByRole('search', { name: 'PSD filters' }))
    expect(filters.queryByPlaceholderText('Listing ID')).not.toBeInTheDocument()
    fireEvent.mouseDown(filters.getByRole('combobox', { name: 'Shop' }))
    fireEvent.click(await screen.findByText('Evermood LLC'))
    await waitFor(() =>
      expect(api.listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          shopId: 'shop-1',
          status: 'REQUESTED',
          salesChannelCode: 'AMAZON',
        }),
        expect.anything(),
      ),
    )
    expect(screen.getByText('B001TESTASIN')).toBeInTheDocument()
    fireEvent.click(filters.getByRole('button', { name: 'Reset' }))
    expect(filters.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Requested/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('B001TESTASIN')).toBeInTheDocument()
  })

  it('groups the product, task and PSD statuses, and shop and seller into seven columns', async () => {
    useRealTable = true
    mockListingImages = { productImageUrl: 'https://example.com/product.jpg' }
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    const listing = await screen.findByText('B001TESTASIN')
    const cells = listing.closest('tr')!.cells
    expect(cells.length).toBe(7)
    expect(screen.getByRole('columnheader', { name: 'Product' })).toBeInTheDocument()
    expect(within(cells[0]).getByRole('link', { name: 'Open B001TESTASIN' })).toBeVisible()
    expect(within(cells[0]).getByRole('img', { name: 'Personalized ornament' })).toBeVisible()
    expect(cells[0]).toHaveTextContent('Normal')
    expect(cells[2]).toHaveTextContent('Requested')
    expect(cells[2]).toHaveTextContent('PSD unavailable')
    expect(within(cells[2]).getByLabelText('Task history')).toBeInTheDocument()
    expect(within(cells[4]).getByRole('combobox', { name: 'Priority' })).toBeEnabled()
    expect(cells[5]).toHaveTextContent('Example studio')
    expect(cells[5]).toHaveTextContent('J2504')
    fireEvent.click(screen.getByRole('tab', { name: /Requested/ }))
    expect(await screen.findByRole('columnheader', { name: 'Note' })).toBeInTheDocument()
  })

  it('keeps review actions visible and moves direct replacement and deletion to the overflow menu', async () => {
    mockTaskStatus = 'SUBMITTED'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled()
    expect(
      screen.queryByRole('button', { name: 'Upload / replace PSD directly' }),
    ).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    expect(await screen.findByRole('menuitem', { name: 'Delete task' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Upload / replace PSD directly' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Upload / replace PSD directly')
  })

  it('does not submit an empty approval or a whitespace-only rejection', async () => {
    mockTaskStatus = 'SUBMITTED'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    const dialog = within(screen.getByRole('dialog'))
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: '  ' } })
    expect(dialog.getByRole('button', { name: 'Reject' })).toBeDisabled()
  })

  it('renders tasks while auxiliary requests are pending and loads history only on demand', async () => {
    const api = await import('@/features/portal/design/api/designApi')
    vi.mocked(api.getDesignSummary).mockImplementationOnce(() => new Promise(() => {}))
    vi.mocked(api.listDesignAssignees).mockImplementationOnce(() => new Promise(() => {}))
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(api.listDesignAssignees).not.toHaveBeenCalled()
    expect(api.getDesignTask).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Task history' }))
    await waitFor(() => expect(api.getDesignTask).toHaveBeenCalledWith('psd-1'))
    await screen.findByText('Created')
    vi.mocked(api.listDesignAssignees)
      .mockReset()
      .mockResolvedValue([{ id: 'new-designer', fullName: 'New Designer' }])
  })
  it.each(['AMAZON', 'ETSY'])(
    'sorts %s total scale files on the server and restores urgency when cleared',
    async (channel) => {
      useRealTable = true
      mockTaskTotal = 130
      mockSalesChannelCode = channel
      mockSearchParams = new URLSearchParams({ salesChannelCode: channel.toLowerCase() })
      const { listDesignTasks } = await import('@/features/portal/design/api/designApi')
      render(
        <AppProviders>
          <PsdTasksPage />
        </AppProviders>,
      )
      await screen.findByText(channel === 'AMAZON' ? 'B001TESTASIN' : '1234567890')
      expect(screen.queryByRole('columnheader', { name: /Created at/i })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('tab', { name: /Unassigned/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
      await waitFor(() =>
        expect(listDesignTasks).toHaveBeenLastCalledWith(
          expect.objectContaining({ page: 13, limit: 10 }),
          expect.anything(),
        ),
      )
      for (const sortOrder of ['desc', 'asc', undefined]) {
        fireEvent.click(screen.getByRole('columnheader', { name: /Total scale files/ }))
        await waitFor(() =>
          expect(listDesignTasks).toHaveBeenLastCalledWith(
            expect.objectContaining({
              page: 1,
              sortBy: sortOrder ? 'totalFileCount' : 'urgency',
              sortOrder,
              unassigned: true,
              salesChannelCode: channel,
              taskType: 'PSD_TEMPLATE',
            }),
            expect.anything(),
          ),
        )
      }
    },
    15000,
  )

  it.each(['AMAZON', 'ETSY'])(
    'shows %s scale totals in task rows with a breakdown on hover',
    async (channel) => {
      mockSalesChannelCode = channel
      mockSearchParams = new URLSearchParams({ salesChannelCode: channel.toLowerCase() })
      useRealTable = true
      render(
        <AppProviders>
          <PsdTasksPage />
        </AppProviders>,
      )
      expect(await screen.findByText('14')).toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Total scale files' })).toBeInTheDocument()
      expect(screen.queryByRole('radio', { name: 'Group by ASIN' })).not.toBeInTheDocument()
      fireEvent.mouseEnter(screen.getByText('14'))
      const tooltip = await screen.findByRole('tooltip')
      expect(within(tooltip).getByText('Scaled files: 9')).toBeInTheDocument()
      expect(within(tooltip).getByText('Pending files: 5')).toBeInTheDocument()
    },
  )
  it('shows a dash instead of zero when scale totals are unavailable', async () => {
    useRealTable = true
    mockScaleFileSummary = undefined
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    const header = screen.getByRole('columnheader', { name: 'Total scale files' })
    const index = Array.from(header.parentElement!.children).indexOf(header)
    const row = screen.getByText('B001TESTASIN').closest('tr')!
    expect(row.children[index]).toHaveTextContent('-')
    expect(row.children[index]).not.toHaveTextContent('0')
  })
  it('Seller downloads the approved PSD and does not get QC controls', async () => {
    mockTaskStatus = 'APPROVED'
    mockPermissions = ['DESIGN:READ', 'DESIGN:PSD_REQUEST']
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('button', { name: /download/i }))
    expect(downloadMediaAsset).toHaveBeenCalledWith('/approved', 'approved.psd')
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument()
  })
  beforeEach(() => {
    useRealTable = false
    mockSalesChannelCode = 'AMAZON'
    mockHasAsin = true
    mockListingImages = {}
    mockTaskTotal = 1
    mockScaleFileSummary = { totalFileCount: 14, scaledFileCount: 9, pendingFileCount: 5 }
    vi.clearAllMocks()
    queryClient.clear()
    mockSearchParams = new URLSearchParams('')
    mockTaskStatus = 'REQUESTED'
    mockAssignedDesignerId = null
    mockPermissions = ['DESIGN:WRITE', 'DESIGN:WORK', 'DESIGN:REVIEW']
  })

  it('refreshes the selected tab and counts once from the header without resetting pagination', async () => {
    const { listDesignTasks, getDesignSummary } =
      await import('@/features/portal/design/api/designApi')
    const slot = document.createElement('div')
    mockTaskTotal = 32
    render(
      <AppProviders>
        <WorkspaceRefreshContext.Provider value={slot}>
          <PsdTasksPage />
        </WorkspaceRefreshContext.Provider>
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('tab', { name: /Requested/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    await waitFor(() =>
      expect(vi.mocked(listDesignTasks).mock.lastCall?.[0]).toMatchObject({
        page: 2,
        status: 'REQUESTED',
      }),
    )
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    const rows = vi.mocked(listDesignTasks).mock.calls.length
    const counts = vi.mocked(getDesignSummary).mock.calls.length
    expect(screen.queryByLabelText('Refresh')).not.toBeInTheDocument()
    fireEvent.click(within(slot).getByRole('button', { name: 'Refresh page data' }))
    await waitFor(() => expect(listDesignTasks).toHaveBeenCalledTimes(rows + 1))
    expect(getDesignSummary).toHaveBeenCalledTimes(counts + 1)
    expect(vi.mocked(listDesignTasks).mock.lastCall?.[0]).toMatchObject({
      page: 2,
      status: 'REQUESTED',
    })
  })

  it('keeps a single tab row and filters Unassigned without changing other counts', async () => {
    const { listDesignTasks, getDesignSummary } =
      await import('@/features/portal/design/api/designApi')
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(screen.queryByText('My tasks')).not.toBeInTheDocument()
    expect(screen.queryByText('All tasks')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Unassigned/ }))
    await waitFor(() =>
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ unassigned: true, page: 1, sortBy: 'urgency' }),
        expect.anything(),
      ),
    )
    expect(getDesignSummary).not.toHaveBeenCalledWith(expect.objectContaining({ unassigned: true }))
    fireEvent.click(screen.getByRole('tab', { name: /^All/ }))
    expect(screen.getByRole('tab', { name: /^All/ })).toHaveAttribute('aria-selected', 'true')
    expect(listDesignTasks).toHaveBeenCalledWith(
      expect.objectContaining({ unassigned: undefined }),
      expect.anything(),
    )
  })

  it('lets a manager change the recipient before the assigned task is claimed', async () => {
    mockTaskStatus = 'ASSIGNED'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('button', { name: 'Reassign designer' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Reassign designer')
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByRole('button', { name: 'Confirm' })).toBeDisabled()
    fireEvent.mouseDown(dialog.getByRole('combobox'))
    fireEvent.click(await screen.findByText('New Designer'))
    fireEvent.click(dialog.getByRole('button', { name: 'Confirm' }))
    const { assignDesignTask } = await import('@/features/portal/design/api/designApi')
    await waitFor(() => expect(assignDesignTask).toHaveBeenCalledWith('psd-1', 'new-designer'))
  })

  it('does not offer reassignment after work starts', async () => {
    mockTaskStatus = 'IN_PROGRESS'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(screen.queryByRole('button', { name: 'Reassign designer' })).not.toBeInTheDocument()
  })

  it('keeps Design work controls hidden for requester-only Sales access', async () => {
    mockPermissions = ['DESIGN:PSD_REQUEST']

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    expect(await screen.findByText('B001TESTASIN')).toBeInTheDocument()
    expect(screen.queryByLabelText('Assign designer')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('PSD file')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Priority')).toBeInTheDocument()
  })

  it('renders PsdTasksPage and displays listings and filters', async () => {
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    expect(await screen.findByText('B001TESTASIN')).toBeInTheDocument()
    expect(screen.getByText('All')).toBeInTheDocument()
    expect(screen.getAllByText('Requested').length).toBeGreaterThan(0)
    expect(screen.getByPlaceholderText(/Search/)).toBeInTheDocument()
    expect(screen.getAllByText('Shop').length).toBeGreaterThan(0)
    expect(screen.getByPlaceholderText(/Search.*Etsy Listing ID/)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('ASIN Type')).not.toBeInTheDocument()
  })

  it('localizes PSD row labels and priority choices in Vietnamese', async () => {
    useRealTable = true
    await i18n.changeLanguage('vi')
    const view = render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    try {
      const listing = await screen.findByText('B001TESTASIN')
      const row = within(listing.closest('tr')!)
      expect(screen.getByRole('columnheader', { name: 'Trạng thái tác vụ' })).toBeVisible()
      expect(row.getByText('Chưa có PSD')).toBeVisible()
      expect(row.getByText('Đã yêu cầu')).toBeVisible()
      expect(row.getByText('Cao')).toBeVisible()
      fireEvent.mouseDown(row.getByRole('combobox', { name: 'Độ ưu tiên' }))
      expect(await screen.findByText('Khẩn cấp')).toBeInTheDocument()
    } finally {
      view.unmount()
      await i18n.changeLanguage('en')
    }
  })

  it('filters the task list and status counts by the designer selected by name', async () => {
    mockSearchParams = new URLSearchParams('salesChannelCode=amazon')
    const { listDesignTasks, getDesignSummary, listDesignAssignees } =
      await import('@/features/portal/design/api/designApi')
    vi.mocked(listDesignAssignees).mockResolvedValueOnce([
      { id: 'new-designer', fullName: 'New Designer' },
      { id: 'other-designer', fullName: 'Other Designer' },
    ])

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    const designerFilter = screen.getByRole('combobox', { name: 'Filter by designer name' })
    fireEvent.mouseDown(designerFilter)
    await screen.findByText('Other Designer')
    fireEvent.change(designerFilter, { target: { value: 'New' } })
    expect(screen.queryByText('Other Designer')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('New Designer'))

    await waitFor(() => {
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ assignedDesignerId: 'new-designer', page: 1 }),
        expect.anything(),
      )
      expect(getDesignSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ assignedDesignerId: 'new-designer' }),
        expect.anything(),
      )
    })
  })

  it('exports all Amazon tasks matching the displayed filters, including from page two', async () => {
    mockSearchParams = new URLSearchParams('salesChannelCode=amazon')
    mockTaskTotal = 130
    const { listDesignTasks, downloadPsdTasksXlsx } =
      await import('@/features/portal/design/api/designApi')

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('tab', { name: /Requested/ }))
    fireEvent.change(screen.getByPlaceholderText('Search ASIN, SKU...'), {
      target: { value: 'B001' },
    })
    expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled()
    await waitFor(() =>
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'B001', status: 'REQUESTED' }),
        expect.anything(),
      ),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    const button = screen.getByRole('button', { name: 'Export Excel' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)

    await waitFor(() => expect(downloadPsdTasksXlsx).toHaveBeenCalledTimes(1))
    const [filters] = vi.mocked(downloadPsdTasksXlsx).mock.calls[0]
    expect(filters).toMatchObject({
      search: 'B001',
      salesChannelCode: 'AMAZON',
      requireAsin: true,
      status: 'REQUESTED',
      sortBy: 'urgency',
    })
    expect(filters).not.toHaveProperty('page')
    expect(filters).not.toHaveProperty('limit')
  })

  it('links the ASIN to the Amazon product page', async () => {
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    const asinLink = await screen.findByRole('link', { name: 'Open B001TESTASIN' })
    expect(asinLink).toHaveAttribute('href', 'https://www.amazon.com/dp/B001TESTASIN')
    expect(asinLink).toHaveAttribute('target', '_blank')
  })

  it('excludes tasks without an ASIN from the Amazon table and requests matching counts', async () => {
    mockSearchParams = new URLSearchParams('salesChannelCode=amazon')
    mockHasAsin = false
    const { listDesignTasks, getDesignSummary } =
      await import('@/features/portal/design/api/designApi')

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await waitFor(() => {
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ salesChannelCode: 'AMAZON', requireAsin: true }),
        expect.anything(),
      )
      expect(getDesignSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ salesChannelCode: 'AMAZON', requireAsin: true }),
        expect.anything(),
      )
    })
    await screen.findByText('Unable to load design tasks.')
    expect(screen.queryByLabelText('Delete task')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export Excel' })).toBeDisabled()
  })

  it('shows the original product image when the synchronized image fails to load', async () => {
    mockListingImages = {
      productImageUrl: 'https://res.cloudinary.com/shop/image/upload/item.jpg',
      productImageFallbackUrl: 'https://m.media-amazon.com/images/I/item.jpg',
    }

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    const image = await screen.findByRole('img', { name: 'Personalized ornament' })
    expect(image).toHaveAttribute('src', mockListingImages.productImageUrl)
    fireEvent.error(image)
    expect(screen.getByRole('img', { name: 'Personalized ornament' })).toHaveAttribute(
      'src',
      mockListingImages.productImageFallbackUrl,
    )
    fireEvent.error(screen.getByRole('img', { name: 'Personalized ornament' }))
    expect(screen.getByRole('img', { name: 'Image unavailable' })).toBeInTheDocument()
  })

  it('allows a writer to replace PSD on an approved task', async () => {
    mockPermissions = ['DESIGN:WRITE']
    mockTaskStatus = 'APPROVED'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(screen.queryByLabelText('Delete task')).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Upload / replace PSD directly'))
    expect(screen.getByRole('dialog')).toHaveTextContent('Upload / replace PSD directly')
  })

  it('lets a designer replace or remove the selected PSD before submitting', async () => {
    mockPermissions = ['DESIGN:WORK']
    mockTaskStatus = 'IN_PROGRESS'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByLabelText('PSD file'))
    const dialog = screen.getByRole('dialog')
    const submit = within(dialog).getByRole('button', { name: 'Submit' })
    expect(submit).toBeDisabled()
    const input = dialog.querySelector('input[type="file"]')
    expect(input).not.toBeNull()
    fireEvent.change(input!, {
      target: { files: [new File(['psd'], 'finished.psd', { type: 'image/vnd.adobe.photoshop' })] },
    })

    expect(await within(dialog).findByText('Replace finished.psd')).toBeInTheDocument()
    expect(submit).toBeEnabled()
    fireEvent.click(within(dialog).getByLabelText('delete'))
    await waitFor(() =>
      expect(within(dialog).queryByText('Replace finished.psd')).not.toBeInTheDocument(),
    )
    expect(submit).toBeDisabled()
  })

  it('hides PSD upload from designers who are not assigned to the task', async () => {
    mockTaskStatus = 'IN_PROGRESS'
    mockAssignedDesignerId = 'another-designer'

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await screen.findByText('B001TESTASIN')
    expect(screen.queryByLabelText('PSD file')).not.toBeInTheDocument()
  })

  it('lets a reviewer reopen a QC-passed task with a revision reason', async () => {
    mockTaskStatus = 'APPROVED'
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('button', { name: 'Reopen for revision' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Customer changed wording' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reopen' }))
    const { reopenDesignTask } = await import('@/features/portal/design/api/designApi')
    await waitFor(() =>
      expect(reopenDesignTask).toHaveBeenCalledWith('psd-1', 'Customer changed wording'),
    )
  })

  it('updates the PSD revision dialog when the language switches to Vietnamese', async () => {
    mockTaskStatus = 'APPROVED'
    const view = render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    try {
      await screen.findByText('B001TESTASIN')
      fireEvent.click(screen.getByRole('button', { name: 'Reopen for revision' }))
      const dialog = within(screen.getByRole('dialog'))

      await act(async () => {
        await i18n.changeLanguage('vi')
      })

      expect(dialog.getByText('Mở lại task PSD')).toBeVisible()
      expect(dialog.getByPlaceholderText('Mô tả nội dung cần chỉnh sửa...')).toBeVisible()
      expect(dialog.getByRole('button', { name: 'Mở lại' })).toBeVisible()
      expect(dialog.getByRole('button', { name: 'Hủy' })).toBeVisible()
    } finally {
      view.unmount()
      await i18n.changeLanguage('en')
    }
  })

  it('names the assigned PSD start action and its success feedback in Vietnamese', async () => {
    mockTaskStatus = 'ASSIGNED'
    const { startDesignTask } = await import('@/features/portal/design/api/designApi')
    await i18n.changeLanguage('vi')
    const view = render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    try {
      await screen.findByText('B001TESTASIN')
      fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu' }))

      await waitFor(() => expect(startDesignTask).toHaveBeenCalledWith('psd-1'))
      expect(await screen.findByText('Đã bắt đầu task')).toBeInTheDocument()
    } finally {
      view.unmount()
      await i18n.changeLanguage('en')
    }
  })

  it('deletes an unfinished task through the task delete endpoint', async () => {
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await screen.findByText('B001TESTASIN')
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete task' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const { deleteDesignTask } = await import('@/features/portal/design/api/designApi')
    await waitFor(() => expect(deleteDesignTask).toHaveBeenCalledWith('psd-1'))
  })

  it('filters by salesChannelCode when present in search params', async () => {
    mockSearchParams = new URLSearchParams('salesChannelCode=amazon')

    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    const { listDesignTasks, getDesignSummary } =
      await import('@/features/portal/design/api/designApi')
    expect(listDesignTasks).toHaveBeenCalledWith(
      expect.objectContaining({ salesChannelCode: 'AMAZON' }),
      expect.anything(),
    )
    expect(getDesignSummary).toHaveBeenCalledWith(
      expect.objectContaining({ salesChannelCode: 'AMAZON' }),
      expect.any(AbortSignal),
    )
  })

  it('renders seller using EmployeeIdentity with employee code in table', async () => {
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )
    await screen.findByText('B001TESTASIN')
    expect(screen.getByText('J2504')).toBeInTheDocument()
    expect(screen.getByText('DS')).toBeInTheDocument()
  })

  it('omits invalid NEW status tab and queries Requested tab with REQUESTED', async () => {
    const { listDesignTasks } = await import('@/features/portal/design/api/designApi')
    render(
      <AppProviders>
        <PsdTasksPage />
      </AppProviders>,
    )

    await screen.findByText('B001TESTASIN')
    expect(screen.queryByRole('tab', { name: /^New/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Requested/ }))
    await waitFor(() =>
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'REQUESTED', page: 1 }),
        expect.anything(),
      ),
    )
  })
})
