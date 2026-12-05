import { cleanup, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/app/common/CoreDataTable', async () => ({
  CoreDataTable: (await import('@/test/mocks/CoreDataTable')).CoreDataTable,
}))

vi.mock('@/features/portal/design/api/designApi', () => ({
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
        submission: { id: 'submission-1', version: 2, submittedAt: null },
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
import { downloadDesignFilesCsv, listDesignFiles } from '@/features/portal/design/api/designApi'
import i18n from '@/shared/i18n/i18n'
import { downloadMediaAsset } from '@/shared/media'
import { renderWithTestProviders } from '@/test/helpers/testProviders'

describe('PsdFileWorkspacePage', () => {
  afterEach(cleanup)
  beforeEach(async () => {
    window.localStorage.setItem('lng.language', 'en')
    await i18n.changeLanguage('en')
  })

  it('uses authenticated media actions and only previews image files', async () => {
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)

    expect(await view.findByText('reference.png')).toBeVisible()
    expect(view.getByAltText('reference.png')).toBeVisible()
    expect(view.getByText('master.psd')).toBeVisible()
    expect(view.getByText('SKU-1')).toBeVisible()
    expect(view.getByText('Shirt')).toBeVisible()
    expect(view.getByPlaceholderText('Search file or SKU')).toBeVisible()
    fireEvent.click(view.getByRole('button', { name: 'Download master.psd' }))
    expect(downloadMediaAsset).toHaveBeenCalledWith(
      '/api/media/assets/asset-2/download',
      'master.psd',
    )
  }, 15_000)

  it('exports the active filename search without the current page limit', async () => {
    const view = renderWithTestProviders(<PsdFileWorkspacePage />)
    fireEvent.change(view.getByPlaceholderText('Search file or SKU'), {
      target: { value: 'master' },
    })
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
