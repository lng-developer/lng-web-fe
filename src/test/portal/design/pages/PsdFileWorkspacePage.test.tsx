import { cleanup, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/app/common/CoreDataTable', async () => ({
  CoreDataTable: (await import('@/test/mocks/CoreDataTable')).CoreDataTable,
}))

vi.mock('@/features/portal/design/api/designApi', () => ({
  listPsdFiles: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
  downloadDesignFilesCsv: vi.fn().mockResolvedValue(undefined),
  listDesignAssignees: vi.fn().mockResolvedValue([
    {
      id: 'designer-1',
      fullName: 'Designer One',
      avatarUrl: '/api/hr/employee-profiles/profile-1/avatar',
    },
  ]),
  listDesignFiles: vi.fn().mockResolvedValue({
    items: [
      {
        rowKey: 'image',
        role: 'REFERENCE',
        linkedAt: null,
        asset: {
          id: 'asset-1',
          originalFilename: 'reference.png',
          mimeType: 'image/png',
          size: 1,
          downloadUrl: '/api/media/assets/asset-1/download',
        },
        task: { id: 'task-1', taskType: 'PSD_TEMPLATE', status: 'OPEN' },
        listing: { id: 'listing-1', code: 'SKU-1', title: 'Shirt' },
        designer: { id: null, name: null },
        submission: { id: null, version: null, submittedAt: null },
      },
      {
        rowKey: 'psd',
        role: 'APPROVED',
        linkedAt: null,
        asset: {
          id: 'asset-2',
          originalFilename: 'master.psd',
          mimeType: 'application/octet-stream',
          size: 2,
          downloadUrl: '/api/media/assets/asset-2/download',
        },
        task: { id: 'task-2', taskType: 'PSD_TEMPLATE', status: 'APPROVED' },
        listing: { id: 'listing-2', code: 'SKU-2', title: 'Hoodie' },
        designer: { id: 'designer-1', name: 'Designer One' },
        submission: {
          id: 'submission-1',
          version: 2,
          submittedAt: '2026-08-03T05:00:00Z',
          submitter: { id: 'u1', name: 'Alex Chen' },
        },
      },
    ],
    total: 2,
    byRole: { APPROVED: 1, REFERENCE: 1 },
    page: 1,
    limit: 20,
  }),
}))

vi.mock('@/shared/media', () => ({
  AuthenticatedMediaImage: ({ alt }: { alt: string }) => <img alt={alt} />,
  downloadMediaAsset: vi.fn().mockResolvedValue(undefined),
  useAuthenticatedMediaUrl: (downloadUrl?: string) => ({ url: downloadUrl }),
}))

import { PsdFileWorkspacePage } from '@/features/portal/design/pages/PsdFileWorkspacePage'
import {
  downloadDesignFilesCsv,
  listDesignAssignees,
  listDesignFiles,
  listPsdFiles,
} from '@/features/portal/design/api/designApi'
import { canOpenActionPage } from '@/shared/auth/pageAccess'
import i18n from '@/shared/i18n/i18n'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import { downloadMediaAsset } from '@/shared/media'
import { renderWithTestProviders } from '@/test/helpers/testProviders'

describe('PsdFileWorkspacePage', () => {
  afterEach(cleanup)
  afterEach(() => useAuthStore.getState().reset())
  beforeEach(async () => {
    vi.clearAllMocks()
    window.localStorage.setItem('lng.language', 'en')
    await i18n.changeLanguage('en')
  })

  it('lets PSD-only accounts browse the restricted collection without requesting all files', async () => {
    const permissions = ['DESIGN:LIST_PSD']
    useAuthStore.setState({
      account: { id: 'psd', email: 'psd@example.test', actionRbac: true, permissions },
    })
    expect(canOpenActionPage('/portal/design/files', new Set(permissions))).toBe(true)
    expect(canOpenActionPage('/portal/design/files', new Set(['DESIGN:LIST']))).toBe(false)
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    await waitFor(() => expect(listPsdFiles).toHaveBeenCalled())
    expect(vi.mocked(listPsdFiles).mock.calls[0][0]).not.toHaveProperty('taskType')
    expect(listDesignFiles).not.toHaveBeenCalled()
    expect(listDesignAssignees).not.toHaveBeenCalled()
    expect(view.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    expect(view.getByLabelText(i18n.t('portal.design.fileTaskType'))).toBeDisabled()
  })

  it('keeps the file list usable without media download or assignee access', async () => {
    useAuthStore.setState({
      account: {
        id: 'viewer',
        email: 'viewer@example.test',
        actionRbac: true,
        permissions: ['DESIGN:LIST_FILES'],
      },
    })
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    expect(await view.findByText('reference.png')).toBeVisible()
    expect(view.queryByAltText('reference.png')).not.toBeInTheDocument()
    expect(view.queryByRole('button', { name: 'Download master.psd' })).not.toBeInTheDocument()
    expect(listDesignAssignees).not.toHaveBeenCalled()
  })

  it('uses authenticated media actions and only previews image files', async () => {
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)

    expect(await view.findByText('reference.png')).toBeVisible()
    expect(view.getByAltText('reference.png')).toBeVisible()
    const file = view.getByText('master.psd').closest('td')
    expect(file).toHaveTextContent('Approved · v2 · 2 B')
    expect(view.getByText('Alex Chen').closest('td')).toHaveTextContent('Aug 2, 2026')
    expect(file?.parentElement?.querySelectorAll('td')).toHaveLength(6)
    expect(view.getByText('SKU-1')).toBeVisible()
    expect(view.getByText('Shirt')).toBeVisible()
    expect(view.getByPlaceholderText('Search file or SKU')).toBeVisible()
    fireEvent.click(view.getByRole('button', { name: 'Download master.psd' }))
    expect(downloadMediaAsset).toHaveBeenCalledWith(
      '/api/media/assets/asset-2/download',
      'master.psd',
    )
  }, 15_000)

  it('shows a recoverable error instead of empty results or old files when loading fails', async () => {
    vi.mocked(listDesignFiles).mockRejectedValueOnce(new Error('network'))
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    expect(await view.findByRole('alert')).toHaveTextContent('Unable to load design files.')
    expect(view.queryByText('No matching design files.')).not.toBeInTheDocument()
    expect(view.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    fireEvent.click(view.getByRole('button', { name: 'Retry' }))
    expect(await view.findByText('reference.png')).toBeVisible()
    expect(view.queryByRole('alert')).not.toBeInTheDocument()
    expect(view.getByRole('button', { name: 'Export CSV' })).toBeEnabled()
  })

  it('keeps results available when only the designer list failed and retries just that list', async () => {
    vi.mocked(listDesignAssignees).mockRejectedValueOnce(new Error('network'))
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    expect(await view.findByRole('alert')).toHaveTextContent('Unable to load designers.')
    expect(await view.findByText('reference.png')).toBeVisible()
    fireEvent.click(view.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(view.queryByRole('alert')).not.toBeInTheDocument())
    expect(listDesignFiles).toHaveBeenCalledTimes(1)
    expect(listDesignAssignees).toHaveBeenCalledTimes(2)
  })

  it('does not export over 5,000 links and resets to page one and the default dates', async () => {
    vi.mocked(listDesignFiles).mockResolvedValueOnce({ items: [], total: 5001, page: 1, limit: 10 })
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    expect(await view.findByText('No matching design files.')).toBeVisible()
    expect(view.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    const initial = vi.mocked(listDesignFiles).mock.calls[0][0]
    fireEvent.click(view.getByLabelText('Clear'))
    await waitFor(() =>
      expect(vi.mocked(listDesignFiles).mock.lastCall?.[0].dateFrom).toBeUndefined(),
    )
    fireEvent.click(view.getByRole('button', { name: 'Page 2' }))
    await waitFor(() => expect(vi.mocked(listDesignFiles).mock.lastCall?.[0].page).toBe(2))
    fireEvent.click(view.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(view.getByText('No matching design files.')).toBeVisible())
    expect(view.getByPlaceholderText('Start date')).not.toHaveValue('')
    expect(initial.page).toBe(1)
    expect(initial.dateFrom).toBeDefined()
  })

  it('exports the active filename search without the current page limit', async () => {
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    expect(await view.findByRole('search', { name: 'Design filters' })).toBeVisible()
    expect(await view.findByText('reference.png')).toBeVisible()
    const exportButton = view.getByRole('button', { name: 'Export CSV' })
    fireEvent.change(view.getByPlaceholderText('Search file or SKU'), {
      target: { value: 'master' },
    })
    expect(exportButton).toBeDisabled()
    await waitFor(() => {
      expect(vi.mocked(listDesignFiles).mock.lastCall?.[0]).toMatchObject({ search: 'master' })
      expect(view.getByRole('button', { name: 'Export CSV' })).toBeEnabled()
    })
    fireEvent.click(view.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() =>
      expect(vi.mocked(downloadDesignFilesCsv).mock.calls[0]?.[0]).toMatchObject({
        search: 'master',
      }),
    )
    expect(vi.mocked(downloadDesignFilesCsv).mock.calls[0][0]).not.toHaveProperty('page')
    expect(vi.mocked(downloadDesignFilesCsv).mock.calls[0][0]).not.toHaveProperty('limit')
  }, 15_000)
})
