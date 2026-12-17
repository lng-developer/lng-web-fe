import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CurrentAccount } from '@/features/auth/api/authApi'

vi.mock('@/features/portal/integrations/api/integrationApi', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/portal/integrations/api/integrationApi')>()
  return {
    ...actual,
    getImportJob: vi.fn(),
    getImportJobProgress: vi.fn(),
    listJobRawRecords: vi.fn(),
    retryImportJob: vi.fn(),
    retryPostImportRawRecords: vi.fn(),
  }
})

import {
  getImportJob,
  getImportJobProgress,
  listJobRawRecords,
  retryImportJob,
  retryPostImportRawRecords,
} from '@/features/portal/integrations/api/integrationApi'
import { integrationKeys } from '@/features/portal/integrations/api/integrationKeys'
import { ImportJobPanel } from '@/features/portal/integrations/pages/ImportJobPanel'
import { setAccount, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'

const job = {
  id: 'job-1',
  source: 'MANUAL_EXCEL' as const,
  sourceType: 'FILE' as const,
  shopId: 'shop-1',
  shopConnectionId: null,
  salesChannelCode: 'AMAZON',
  marketplaceCode: 'AMAZON_US',
  externalAccountId: null,
  sourceFileId: null,
  status: 'FAILED' as const,
  totalRecords: 12,
  parsedCount: 11,
  importedCount: 8,
  skippedCount: 1,
  failedCount: 3,
  startedAt: '2026-07-31T00:00:00.000Z',
  finishedAt: '2026-07-31T00:01:00.000Z',
  triggeredBy: 'account-1',
  errorCode: 'ROW_ERROR',
  errorMessage: 'Three rows failed',
  summary: { postImport: { completed: 7, failed: 1, pending: 0 } },
  createdAt: '2026-07-31T00:00:00.000Z',
  updatedAt: '2026-07-31T00:01:00.000Z',
}

const progress = {
  job,
  phases: {
    parse: {
      total: 12,
      pending: 0,
      completed: 12,
      failed: 1,
      skipped: 0,
      percentage: 100,
    },
    import: {
      total: 12,
      pending: 0,
      completed: 12,
      imported: 8,
      failed: 3,
      skipped: 1,
      percentage: 100,
    },
    postImport: {
      total: 12,
      pending: 2,
      queued: 1,
      processing: 1,
      completed: 7,
      failed: 1,
      skipped: 0,
      percentage: 67,
    },
  },
  issues: { total: 1, open: 1, resolved: 0, ignored: 0 },
  percentage: 89,
  isTerminal: false,
  updatedAt: '2026-07-31T00:01:00.000Z',
}

const account = (
  permissions: string[] = ['ORDERS:READ'],
  scopes: CurrentAccount['scopes'] = [],
): CurrentAccount => ({
  account: { id: 'account-1', email: 'operator@example.com', mustChangePassword: false },
  roles: [],
  permissions,
  scopes,
  profileSetupRequired: false,
})

function renderPanel(
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  currentAccount = account(),
  commandError?: string,
) {
  const renderView = (jobId: string) => (
    <QueryClientProvider client={client}>
      <App>
        <ImportJobPanel
          account={currentAccount}
          jobId={jobId}
          status="FAILED"
          commandError={commandError}
          open
          onClose={vi.fn()}
        />
      </App>
    </QueryClientProvider>
  )
  const view = render(renderView('job-1'))
  return { client, renderView, ...view }
}

describe('ImportJobPanel', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    vi.mocked(getImportJobProgress).mockResolvedValue(progress)
    vi.mocked(listJobRawRecords).mockResolvedValue({
      items: [
        {
          id: 'raw-1',
          importJobId: 'job-1',
          source: 'MANUAL_EXCEL',
          rowNumber: 4,
          externalOrderId: 'ORDER-1',
          externalItemId: 'ITEM-1',
          asin: 'B001',
          sku: 'SKU-1',
          normalizeStatus: 'NORMALIZED',
          importStatus: 'FAILED',
          postImportStatus: 'PENDING',
          postImportAttempts: 0,
          postImportQueuedAt: null,
          postImportStartedAt: null,
          postImportFinishedAt: null,
          postImportErrorCode: null,
          postImportErrorMessage: null,
          orderId: null,
          orderItemId: null,
          errorCode: 'INVALID_ADDRESS',
          errorMessage: 'Postal code is missing',
          createdAt: '2026-07-31T00:00:00.000Z',
          updatedAt: '2026-07-31T00:00:00.000Z',
        },
      ],
      pagination: { total: 1, page: 1, limit: 10 },
    })
    vi.mocked(retryImportJob).mockResolvedValue({
      jobId: 'job-1',
      status: 'COMPLETED',
      replayedRawRecords: 1,
      requeuedPostImportJobs: 0,
      skippedCompletedRecords: 0,
    })
    vi.mocked(retryPostImportRawRecords).mockResolvedValue({
      requestedCount: 1,
      eligibleCount: 1,
      queuedCount: 1,
      items: [{ rawRecordId: 'raw-1', queued: true }],
    })
  })

  afterEach(() => {
    cleanup()
    setAccount(null)
    vi.useRealTimers()
  })

  it('loads job metadata without polling or raw data for a shop reader', async () => {
    setAccount({
      id: 'reader',
      email: 'reader@example.test',
      actionRbac: true,
      scopes: [
        {
          scopeType: 'shop',
          scopeId: 'shop-1',
          permissions: ['ORDER_IMPORTS:READ'],
          roles: [],
          resourceId: 'shop-1',
          assignmentId: 's',
        },
      ],
    })
    vi.mocked(getImportJob).mockResolvedValue(job)
    renderPanel()
    expect(await screen.findByText('Import status', { selector: 'dt' })).toBeVisible()
    expect(getImportJob).toHaveBeenCalledWith('job-1')
    expect(getImportJobProgress).not.toHaveBeenCalled()
    expect(listJobRawRecords).not.toHaveBeenCalled()
  })

  it.each(['command', 'import', 'both'])(
    'shows one Etsy review warning without the raw code when it comes from %s',
    async (source) => {
      const code = 'ETSY_IMPORT_NEEDS_REVIEW'
      vi.mocked(getImportJobProgress).mockResolvedValue({
        ...progress,
        job: {
          ...job,
          status: 'COMPLETED',
          errorCode: source !== 'command' ? code : null,
          errorMessage: null,
          salesChannelCode: 'ETSY',
          importOrigin: 'EXTENSION',
        },
        issues: { total: 0, open: 0, resolved: 0, ignored: 0 },
        isTerminal: true,
      })
      renderPanel(undefined, undefined, source !== 'import' ? code : undefined)

      const warning = await screen.findByRole('alert')
      expect(warning).toHaveClass('ant-alert-warning')
      expect(within(warning).getByText('Etsy order import needs review')).toBeVisible()
      expect(screen.queryByText(code)).not.toBeInTheDocument()
      const status = (await screen.findByText('Import status', { selector: 'dt' })).parentElement!
      expect(within(status).getByText('Completed')).toBeVisible()
      expect(screen.getAllByRole('alert')).toHaveLength(1)
    },
  )

  it('shows job summary before raw-record diagnostics', async () => {
    renderPanel()

    expect(
      await screen.findByText('8 rows processed / 1 rows skipped / 3 rows failed'),
    ).toBeVisible()
    expect(await screen.findByText('Parse progress')).toBeVisible()
    expect(await screen.findByText('Import progress')).toBeVisible()
    expect(await screen.findByText('Post-import progress')).toBeVisible()
    expect(await screen.findByText('Open issues')).toBeVisible()
    expect(
      (
        await screen.findAllByText(
          (_, element) =>
            element?.tagName === 'TD' && element.textContent?.includes('ORDER-1 / ITEM-1') === true,
        )
      ).length,
    ).toBeGreaterThan(0)
    const summary = screen.getByText('Summary')
    const rawRecords = screen.getByText('Raw records')
    expect(
      summary.compareDocumentPosition(rawRecords) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(screen.queryByText('Issues')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Retry import' })).not.toBeInTheDocument()
  })

  it('keeps scrolling contained in the raw records dialog body', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <App>
          <ImportJobPanel
            account={account()}
            jobId="job-1"
            status="FAILED"
            open
            onClose={vi.fn()}
            presentation="panel"
          />
        </App>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Summary')).toBeVisible()
    expect(screen.queryByText('Raw records')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View raw records' }))
    const rawTitle = await screen.findByText('Raw records')
    expect(rawTitle).toBeVisible()
    const body = rawTitle.closest('[role="dialog"]')?.querySelector<HTMLElement>('.ant-modal-body')
    expect(body?.style.overflowY).toBe('auto')
    expect(body?.style.overscrollBehaviorY).toBe('contain')
  })

  it('confirms retry and invalidates only the affected integration queries', async () => {
    setPermissions(['ORDERS:WRITE'])
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    renderPanel(client, account(['ORDERS:WRITE']))

    fireEvent.click(await screen.findByRole('button', { name: 'Retry import' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm retry' }))

    await waitFor(() => expect(retryImportJob).toHaveBeenCalledWith('job-1'))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: integrationKeys.jobProgress('job-1') })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: [...integrationKeys.all, 'jobs'] })
    expect(invalidate).toHaveBeenCalledTimes(2)
  })

  it('hides retry for a job outside the caller exact write scope', async () => {
    const scopedAccount = account(
      [],
      [
        {
          assignmentId: 'assignment-1',
          scopeType: 'shop',
          scopeId: 'shop-2',
          resourceId: 'shop-2',
          roles: [],
          permissions: ['ORDERS:WRITE'],
        },
      ],
    )

    renderPanel(undefined, scopedAccount)

    expect(
      await screen.findByText('8 rows processed / 1 rows skipped / 3 rows failed'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Retry import' })).not.toBeInTheDocument()
  })

  it('offers mapping retry only for an imported, linked record outside active processing', async () => {
    const page = await listJobRawRecords('job-1')
    const imported = {
      ...page.items[0],
      importStatus: 'IMPORTED' as const,
      postImportStatus: 'FAILED' as const,
      orderItemId: 'item-1',
    }
    vi.mocked(listJobRawRecords).mockResolvedValue({
      ...page,
      items: [
        page.items[0],
        { ...imported, id: 'unlinked', orderItemId: null },
        { ...imported, id: 'busy', postImportStatus: 'PROCESSING' },
        { ...imported, id: 'ready' },
      ],
    })
    renderPanel(undefined, account(['ORDERS:WRITE']))

    const retries = await screen.findAllByText('Retry mapping')
    expect(retries).toHaveLength(1)
    fireEvent.click(retries[0].closest('button')!)

    await waitFor(() => expect(retryPostImportRawRecords).toHaveBeenCalledWith('job-1', ['ready']))
  }, 10_000)

  it('refreshes raw records while post-import mapping is processing', async () => {
    vi.useFakeTimers()
    vi.mocked(listJobRawRecords).mockResolvedValue({
      items: [
        {
          id: 'raw-1',
          importJobId: 'job-1',
          source: 'MANUAL_EXCEL',
          rowNumber: 4,
          externalOrderId: 'ORDER-1',
          externalItemId: 'ITEM-1',
          asin: 'B001',
          sku: 'SKU-1',
          normalizeStatus: 'NORMALIZED',
          importStatus: 'IMPORTED',
          postImportStatus: 'PROCESSING',
          postImportAttempts: 1,
          postImportQueuedAt: null,
          postImportStartedAt: null,
          postImportFinishedAt: null,
          postImportErrorCode: null,
          postImportErrorMessage: null,
          orderId: 'order-1',
          orderItemId: 'item-1',
          errorCode: null,
          errorMessage: null,
          createdAt: '2026-07-31T00:00:00.000Z',
          updatedAt: '2026-07-31T00:00:00.000Z',
        },
      ],
      pagination: { total: 1, page: 1, limit: 10 },
    })

    renderPanel()
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(listJobRawRecords).toHaveBeenCalledTimes(1)

    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(listJobRawRecords).toHaveBeenCalledTimes(2)
  })

  it('updates the diagnostics page size and resets pagination when selecting another job', async () => {
    vi.mocked(listJobRawRecords).mockResolvedValue({
      items: [],
      pagination: { total: 100, page: 1, limit: 10 },
    })
    const { rerender, renderView } = renderPanel()
    const pageButtons = await screen.findAllByTitle('2')
    fireEvent.click(pageButtons[0])
    await waitFor(() =>
      expect(listJobRawRecords).toHaveBeenCalledWith('job-1', { page: 2, limit: 10 }),
    )

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page' }))
    fireEvent.click((await screen.findAllByText('50')).at(-1)!)
    await waitFor(() =>
      expect(listJobRawRecords).toHaveBeenLastCalledWith('job-1', { page: 1, limit: 50 }),
    )

    rerender(renderView('job-2'))

    await waitFor(() =>
      expect(listJobRawRecords).toHaveBeenCalledWith('job-2', { page: 1, limit: 10 }),
    )
  })

  it('shows inline raw-record diagnostic errors with retry action', async () => {
    vi.mocked(listJobRawRecords).mockRejectedValue(new Error('Raw request failed'))
    renderPanel()

    expect(await screen.findByText('Raw records are unavailable')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Retry raw records' })).toBeVisible()
  })
})
