import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import { listMediaAssets } from '@/features/portal/media/api/mediaApi'
import { MediaWorkspacePage } from '@/features/portal/media/pages/MediaWorkspacePage'
import i18n from '@/shared/i18n/i18n'
import { useReportTimeZone } from '@/shared/theme/useReportTimeZone'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'
import { copyText } from '@/shared/ui/copyText'

vi.mock('@/shared/ui/copyText', () => ({ copyText: vi.fn().mockResolvedValue(true) }))

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => ({ permissions: ['MEDIA:READ'], scopes: [] }),
}))
vi.mock('@/features/portal/media/api/mediaApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/media/api/mediaApi')>()),
  listMediaAssets: vi.fn().mockResolvedValue({
    items: [
      {
        id: '660000000000000000000902',
        originalFilename: 'design.png',
        mimeType: 'image/png',
        size: 1048576,
        provider: 'local',
        resourceType: 'image',
        ownerType: 'ORDER_ITEM',
        status: 'ACTIVE',
        downloadUrl: null,
        createdAt: '2026-08-03T00:00:00.000Z',
      },
    ],
    pagination: { total: 1, page: 1, limit: 20 },
  }),
}))

describe('MediaWorkspacePage', () => {
  beforeEach(async () => {
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
    await i18n.changeLanguage('en')
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('refetches the default week for the active timezone across the Pacific DST boundary', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-09T03:00:00Z'))
    render(
      <AppProviders>
        <MediaWorkspacePage />
      </AppProviders>,
    )
    await waitFor(() =>
      expect(vi.mocked(listMediaAssets).mock.lastCall?.[0]).toMatchObject({
        dateFrom: '2026-03-02T17:00:00.000Z',
        dateTo: '2026-03-09T16:59:59.999Z',
      }),
    )
    act(() => useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' }))
    await waitFor(() =>
      expect(vi.mocked(listMediaAssets).mock.lastCall?.[0]).toMatchObject({
        dateFrom: '2026-03-02T08:00:00.000Z',
        dateTo: '2026-03-09T06:59:59.999Z',
      }),
    )
    expect(screen.getByPlaceholderText('End date')).toHaveValue('08/03/2026')
  })

  it('resets the media search and default date range together', async () => {
    const slot = document.createElement('div')
    render(
      <AppProviders>
        <WorkspaceRefreshContext.Provider value={slot}>
          <MediaWorkspacePage />
        </WorkspaceRefreshContext.Provider>
      </AppProviders>,
    )
    expect(await screen.findByText('design.png')).toBeVisible()
    const refresh = within(slot).getByRole('button', { name: 'Refresh page data' })
    expect(screen.queryByLabelText('Refresh')).not.toBeInTheDocument()
    expect(screen.getByRole('search', { name: 'Media filters' })).toBeVisible()
    const search = screen.getByPlaceholderText('Search filename')
    fireEvent.click(screen.getByLabelText('Clear'))
    fireEvent.change(search, { target: { value: 'draft' } })
    expect(refresh).toBeDisabled()
    await waitFor(() => {
      const params = vi.mocked(listMediaAssets).mock.lastCall?.[0]
      expect(params?.q).toBe('draft')
      expect(params?.dateFrom).toBeUndefined()
    })
    fireEvent.click(screen.getByText('Reset'))
    expect(search).toHaveValue('')
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Start date')).not.toHaveValue('')
      expect(refresh).toBeEnabled()
    })
    const initialRequests = vi.mocked(listMediaAssets).mock.calls.length
    fireEvent.click(refresh)
    await waitFor(() => {
      expect(listMediaAssets).toHaveBeenCalledTimes(initialRequests + 1)
      expect(vi.mocked(listMediaAssets).mock.lastCall?.[0]).toMatchObject({
        q: undefined,
        page: 1,
        dateFrom: expect.any(String),
        dateTo: expect.any(String),
      })
    })
  })

  it('shows useful asset metadata without ObjectIDs or write actions', async () => {
    render(
      <AppProviders>
        <MediaWorkspacePage />
      </AppProviders>,
    )
    expect(await screen.findByText('design.png')).toBeVisible()
    const file = screen.getByText('design.png').closest('td')
    expect(file).toHaveTextContent('image/png · 1.00 MB')
    expect(file?.parentElement?.querySelectorAll('td')).toHaveLength(5)
    expect(screen.getByText('ORDER_ITEM').closest('td')).toHaveTextContent('local · image')
    const copy = screen.getByLabelText('Copy link')
    const open = screen.getByLabelText('Open image in new tab')
    expect(copy.closest('td')).toBe(open.closest('td'))
    expect(open).toHaveAttribute('target', '_blank')
    fireEvent.click(copy)
    expect(copyText).toHaveBeenCalledWith(open.getAttribute('href'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('660000000000000000000902')).not.toBeInTheDocument()
    expect(screen.queryByText('Upload file')).not.toBeInTheDocument()
  })
})
