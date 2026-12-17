import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/shared/auth/useAuthStore'

vi.mock('@/app/common/CoreDataTable', async () => ({
  CoreDataTable: (await import('@/test/mocks/CoreDataTable')).CoreDataTable,
}))

import { AppProviders } from '@/app/providers/AppProviders'
import {
  createDesignTask,
  listDesignTasks,
  getDesignSummary,
} from '@/features/portal/design/api/designApi'
import * as media from '@/shared/media'
import { ApiError } from '@/shared/api/apiError'
import { queryClient } from '@/shared/query/queryClient'
import { IdeaTasksPage } from '@/features/portal/design/pages/IdeaTasksPage'

let searchParams = new URLSearchParams()

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useSearchParams: () => [searchParams, vi.fn()],
  useParams: () => ({}),
  useRouteLoaderData: () => ({
    account: { id: '6a339b5a033e2ff7753522c3' },
    permissions: ['DESIGN:WRITE', 'DESIGN:WORK', 'DESIGN:REVIEW'],
    roles: [],
    scopes: [],
  }),
}))

vi.mock('@/features/portal/design/api/designApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/portal/design/api/designApi')>()
  return {
    ...actual,
    listDesignTasks: vi.fn().mockResolvedValue({
      items: [
        {
          id: 'idea-1',
          taskType: 'IDEA',
          status: 'REQUESTED',
          priority: 'NORMAL',
          title: 'New Idea T-Shirt',
          description: 'Use a vintage typeface',
          referenceLink: 'https://example.com/reference',
          productType: 'T-Shirt',
          seller: { id: 'seller-1', fullName: 'Demo Seller' },
          createdAt: '2026-09-18T10:00:00.000Z',
          updatedAt: '2026-09-18T10:00:00.000Z',
        },
      ],
      pagination: { total: 1, page: 1, limit: 10 },
    }),
    getDesignSummary: vi.fn().mockResolvedValue({
      total: 1,
      unassigned: 1,
      active: 1,
      byStatus: { REQUESTED: 1 },
      byTaskType: { IDEA: 1 },
    }),
    listDesignAssignees: vi.fn().mockResolvedValue([]),
    createDesignTask: vi.fn(),
    updateDesignTask: vi.fn(),
    deleteDesignTask: vi.fn(),
    startDesignTask: vi.fn(),
    approveDesignTask: vi.fn(),
    rejectDesignTask: vi.fn(),
    submitDesignTask: vi.fn(),
    uploadDesignAsset: vi.fn(),
  }
})

describe('IdeaTasksPage', () => {
  afterEach(() => useAuthStore.getState().reset())

  it.each([
    ['DESIGN:CREATE', true, false],
    ['DESIGN:DELETE', false, true],
    ['DESIGN:LIST', false, false],
  ] as const)('separates creation and deletion for %s', async (permission, create, remove) => {
    useAuthStore.setState({
      account: {
        id: 'actor',
        email: 'actor@example.test',
        actionRbac: true,
        permissions: [permission],
      },
    })
    renderPage()
    await screen.findByText('New Idea T-Shirt')
    expect(Boolean(screen.queryByText('Create Idea Task'))).toBe(create)
    expect(Boolean(screen.queryByRole('button', { name: 'Delete' }))).toBe(remove)
    expect(screen.queryByRole('button', { name: 'Edit task' })).not.toBeInTheDocument()
  })
  beforeEach(() => {
    queryClient.clear()
    searchParams = new URLSearchParams()
    vi.clearAllMocks()
  })

  function renderPage() {
    render(
      <AppProviders>
        <IdeaTasksPage />
      </AppProviders>,
    )
  }

  it('creates an idea with the required listing and only fields supported by the API', async () => {
    useAuthStore.setState({
      account: {
        id: 'actor',
        email: 'actor@example.test',
        actionRbac: true,
        permissions: ['DESIGN:CREATE'],
      },
    })
    renderPage()
    fireEvent.click(await screen.findByText('Create Idea Task'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByPlaceholderText('Enter title'), {
      target: { value: '  New idea ' },
    })
    fireEvent.change(dialog.getByPlaceholderText('Enter description'), {
      target: { value: 'Details' },
    })
    fireEvent.click(dialog.getByText('Create'))
    expect(await dialog.findByText('Select a listing')).toBeInTheDocument()
    expect(createDesignTask).not.toHaveBeenCalled()
    const listingId = '6a339b5a033e2ff7753522c3'
    fireEvent.change(dialog.getByLabelText('Listing ID'), { target: { value: listingId } })
    fireEvent.click(dialog.getByText('Create'))
    await waitFor(() =>
      expect(createDesignTask).toHaveBeenCalledWith({
        listingId,
        taskType: 'IDEA',
        brief: 'New idea',
        note: 'Details',
      }),
    )
  })

  it('does not drop paginated server results without a listing and resets filters within the active channel and tab', async () => {
    searchParams.set('salesChannelCode', 'etsy')
    renderPage()
    expect(await screen.findByText('New Idea T-Shirt')).toBeInTheDocument()
    expect(listDesignTasks).toHaveBeenCalledWith(
      expect.objectContaining({ taskType: 'IDEA', salesChannelCode: 'ETSY' }),
      expect.anything(),
    )
    expect(getDesignSummary).toHaveBeenCalledWith(
      expect.objectContaining({ taskType: 'IDEA', salesChannelCode: 'ETSY' }),
      expect.anything(),
    )
    const bar = within(screen.getByRole('search', { name: 'Design filters' }))
    fireEvent.click(screen.getByRole('tab', { name: /^New/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }))
    fireEvent.change(bar.getByPlaceholderText('Search'), { target: { value: 'Tee' } })
    await waitFor(() =>
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          search: 'Tee',
          status: 'REQUESTED',
          salesChannelCode: 'ETSY',
        }),
        expect.anything(),
      ),
    )
    fireEvent.click(bar.getByRole('button', { name: 'Reset' }))
    expect(bar.getByPlaceholderText('Search')).toHaveValue('')
    await waitFor(() =>
      expect(listDesignTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          page: 1,
          salesChannelCode: 'ETSY',
          status: 'REQUESTED',
          search: undefined,
          dateFrom: undefined,
          dateTo: undefined,
        }),
        expect.anything(),
      ),
    )
  })

  it('uses the public listing fallback when private media is unavailable to the designer', async () => {
    useAuthStore.setState({
      account: {
        id: 'actor',
        email: 'actor@example.test',
        actionRbac: true,
        permissions: ['DESIGN:LIST', 'DESIGN:READ'],
      },
    })
    const thumbnail = '/api/media/assets/thumbnail/download'
    const fallback = 'https://example.test/product.jpg'
    const preview = vi.spyOn(media, 'useAuthenticatedMediaUrl')
    try {
      vi.mocked(listDesignTasks).mockResolvedValueOnce({
        items: [
          {
            id: 'idea-thumbnail',
            title: 'Protected idea',
            taskType: 'IDEA',
            status: 'REQUESTED',
            image: thumbnail,
            thumbnailAsset: { downloadUrl: thumbnail },
            listing: { productImageUrl: fallback },
          },
        ],
        pagination: { total: 1, page: 1, limit: 10 },
      } as Awaited<ReturnType<typeof listDesignTasks>>)
      renderPage()
      expect(await screen.findByAltText('Protected idea')).toHaveAttribute('src', fallback)
      expect(preview).not.toHaveBeenCalledWith(thumbnail)
    } finally {
      preview.mockRestore()
    }
  })

  it('renders a protected task thumbnail through the authenticated preview URL', async () => {
    const thumbnail = '/api/media/assets/thumbnail/download'
    const preview = vi.spyOn(media, 'useAuthenticatedMediaUrl').mockReturnValue({
      url: 'blob:thumbnail',
      loading: false,
      error: null,
    })
    try {
      vi.mocked(listDesignTasks).mockResolvedValueOnce({
        items: [
          {
            id: 'idea-thumbnail',
            title: 'Protected idea',
            taskType: 'IDEA',
            status: 'REQUESTED',
            thumbnailAsset: { downloadUrl: thumbnail },
          },
        ],
        pagination: { total: 1, page: 1, limit: 10 },
      } as Awaited<ReturnType<typeof listDesignTasks>>)
      renderPage()
      expect(await screen.findByAltText('Protected idea')).toHaveAttribute('src', 'blob:thumbnail')
      expect(preview).toHaveBeenCalledWith(thumbnail)
    } finally {
      preview.mockRestore()
    }
  })

  it('only offers work to the assigned designer and protects approved results', async () => {
    const task = { taskType: 'IDEA', priority: 'NORMAL', productType: 'T-Shirt' }
    vi.mocked(listDesignTasks).mockResolvedValueOnce({
      items: [
        {
          ...task,
          id: 'other',
          status: 'ASSIGNED',
          assignedDesignerId: 'someone-else',
          title: 'Assigned elsewhere',
        },
        {
          ...task,
          id: 'working',
          status: 'IN_PROGRESS',
          assignedDesignerId: 'someone-else',
          title: 'In progress elsewhere',
        },
        {
          ...task,
          id: 'approved',
          status: 'APPROVED',
          approvedAssetId: 'asset-1',
          title: 'Approved artwork',
        },
      ],
      pagination: { total: 3, page: 1, limit: 10 },
    } as Awaited<ReturnType<typeof listDesignTasks>>)
    renderPage()
    await screen.findByText('Approved artwork')
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Upload Finished PSD' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Assign designer' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Delete' })).toHaveLength(2)
  })

  it.each([{ submittedBy: 'actor' }, { submittedByMe: true }])(
    'hides self-approval without hiding rejection for %o',
    async (submission) => {
      useAuthStore.setState({
        account: {
          id: 'actor',
          email: 'actor@example.test',
          actionRbac: true,
          permissions: ['DESIGN:APPROVE', 'DESIGN:REJECT'],
        },
      })
      vi.mocked(listDesignTasks).mockResolvedValueOnce({
        items: [
          {
            id: 'task-submitted',
            taskType: 'IDEA',
            title: 'My submission',
            status: 'SUBMITTED',
            latestSubmission: { ...submission, assets: [{ id: 'asset-1' }] },
          },
        ],
        pagination: { total: 1, page: 1, limit: 10 },
      } as Awaited<ReturnType<typeof listDesignTasks>>)
      renderPage()
      expect(await screen.findByRole('button', { name: 'QC Reject' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'QC Pass' })).not.toBeInTheDocument()
    },
  )

  it('keeps review actions visible and moves edit and delete into the overflow menu', async () => {
    vi.mocked(listDesignTasks).mockResolvedValueOnce({
      items: [
        {
          id: 'submitted',
          taskType: 'IDEA',
          title: 'Ready for review',
          status: 'SUBMITTED',
          latestSubmission: { assets: [{ id: 'asset-1', downloadUrl: '/download' }] },
        },
      ],
      pagination: { total: 1, page: 1, limit: 10 },
    } as Awaited<ReturnType<typeof listDesignTasks>>)
    renderPage()
    await screen.findByText('Ready for review')
    expect(screen.getByRole('button', { name: 'QC Pass' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'QC Reject' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    expect(await screen.findByText('Edit task')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Delete'))
    expect(await screen.findByText('Delete task?')).toBeInTheDocument()
  })

  it('distinguishes a failed list from no results and retries', async () => {
    vi.mocked(listDesignTasks).mockRejectedValueOnce(new ApiError('Failed', { status: 403 }))
    renderPage()
    expect(await screen.findByText('Unable to load design tasks.')).toBeInTheDocument()
    expect(screen.queryByText('No matching design tasks.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('New Idea T-Shirt')).toBeInTheDocument()
  })

  it('keeps results available without showing fake zeroes when counts fail', async () => {
    vi.mocked(getDesignSummary).mockRejectedValueOnce(new ApiError('Failed', { status: 403 }))
    renderPage()
    expect(await screen.findByText('Unable to load task counts.')).toBeInTheDocument()
    expect(await screen.findByText('New Idea T-Shirt')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'All' })).toHaveTextContent(/^All$/)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: /^All/ })).toHaveTextContent(/1/))
    expect(listDesignTasks).toHaveBeenCalledTimes(1)
  })

  it('renders IdeaTasksPage with search, create button, and task table', async () => {
    renderPage()
    expect(await screen.findByText('New Idea T-Shirt')).toBeInTheDocument()
    expect(screen.getByText('Create Idea Task')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Search/)).toBeInTheDocument()
    expect(screen.getByText('Demo Seller')).toBeInTheDocument()
    expect(screen.getByText('DS')).toBeInTheDocument()
    const cells = screen.getAllByRole('cell')
    expect(cells).toHaveLength(6)
    expect(cells[0]).toHaveTextContent('New Idea T-Shirt')
    expect(cells[0]).toHaveTextContent('T-Shirt')
    expect(cells[1]).toHaveTextContent('Use a vintage typeface')
    expect(within(cells[1]).getByRole('link')).toHaveAttribute(
      'href',
      'https://example.com/reference',
    )
    expect(within(cells[2]).getByRole('button', { name: 'Task history' })).toBeInTheDocument()
    expect(cells[2]).toHaveTextContent('Sep 18, 2026')
    expect(screen.queryByPlaceholderText('Shop')).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText('ASIN Type')).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Seller')).not.toBeInTheDocument()
  })
})
