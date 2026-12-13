import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ConfigProvider } from 'antd'

import { ExtensionLogsPage } from '@/features/portal/extensions/pages/ExtensionLogs/ExtensionLogsPage'
import {
  getFinanceImportBatch,
  getSettlement,
  listImportBatches,
  listImportedFinanceData,
  type ImportBatch,
} from '@/features/portal/finance/api/financeApi'
import {
  type ExtensionCommand,
  type ExtensionManagementAgent,
  getAmazonCommandTrackingResult,
  getImportJobProgress,
  listExtensionAgents,
  listExtensionCommands,
  listExtensionFinanceSchedules,
  listExtensionManagementAgents,
  listExtensionOrderSchedules,
  listExtensionTrackingSchedules,
  listJobRawRecords,
} from '@/features/portal/integrations/api/integrationApi'
import { listAllActiveShops } from '@/features/portal/shops/api/loadActiveShops'
import type { Shop } from '@/features/portal/shops/api/shopApi'
import i18n from '@/shared/i18n/i18n'

const routeAccess = vi.hoisted(() => ({ permissions: [] as string[] }))

vi.mock('@/features/portal/finance/api/financeApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/finance/api/financeApi')>()),
  getFinanceImportBatch: vi.fn(),
  getSettlement: vi.fn(),
  listImportBatches: vi.fn(),
  listImportedFinanceData: vi.fn(),
}))

const financeBatch: ImportBatch = {
  id: 'batch-1',
  sourceType: 'ADS',
  shopId: 'shop-amz',
  originalFilename: 'ads-report.csv',
  dryRun: false,
  status: 'COMPLETED',
  processedRows: 1,
  validRows: 1,
  skippedRows: 0,
  unlinkedRows: 0,
  errorCount: 0,
  errors: [],
  recalculationStatus: 'NOT_REQUIRED',
  recalculationTotal: 0,
  recalculationCompleted: 0,
  recalculationFailed: 0,
  recalculationErrors: [],
  createdAt: '2026-11-25T03:00:25Z',
}

vi.mock('@/features/portal/integrations/api/integrationApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/integrations/api/integrationApi')>()),
  getAmazonCommandTrackingResult: vi.fn(),
  getImportJobProgress: vi.fn(),
  listJobRawRecords: vi.fn(),
  listExtensionAgents: vi.fn(),
  listExtensionManagementAgents: vi.fn(),
  listExtensionCommands: vi.fn(),
  listExtensionOrderSchedules: vi.fn(),
  listExtensionTrackingSchedules: vi.fn(),
  listExtensionFinanceSchedules: vi.fn(),
  createExtensionCommand: vi.fn(),
}))

vi.mock('@/features/portal/shops/api/loadActiveShops', () => ({
  listAllActiveShops: vi.fn(),
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return {
    ...actual,
    useRouteLoaderData: () => ({
      id: 'acc-1',
      permissions: routeAccess.permissions,
      scopes: [],
    }),
  }
})

describe('ExtensionLogsPage', () => {
  let queryClient: QueryClient
  let commandResponse: Awaited<ReturnType<typeof listExtensionCommands>>

  beforeEach(async () => {
    await i18n.changeLanguage('en')
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
    vi.clearAllMocks()
    routeAccess.permissions = ['ORDERS:READ', 'ORDERS:WRITE', 'FINANCE:READ', 'FINANCE:WRITE']

    vi.mocked(listAllActiveShops).mockResolvedValue({
      items: [
        {
          id: 'shop-amz',
          name: 'Amazon US Store',
          salesChannelCode: 'AMAZON',
          status: 'ACTIVE',
        } as unknown as Shop,
        {
          id: 'shop-etsy',
          name: 'Etsy Gift Shop',
          salesChannelCode: 'ETSY',
          status: 'ACTIVE',
        } as unknown as Shop,
      ],
      pagination: { total: 2, page: 1, limit: 100 },
    })

    vi.mocked(listExtensionAgents).mockResolvedValue({ items: [] })
    vi.mocked(listExtensionManagementAgents).mockResolvedValue({
      items: [
        {
          id: 'agent-1',
          shopId: 'shop-amz',
          label: 'Amazon Bot 01',
          clientId: 'amz-01',
          status: 'ONLINE',
          provider: 'AMAZON',
        } as unknown as ExtensionManagementAgent,
        {
          id: 'agent-offline',
          shopId: 'shop-amz',
          label: 'Offline Bot',
          clientId: 'offline-client',
          status: 'OFFLINE',
        } as unknown as ExtensionManagementAgent,
      ],
    })

    commandResponse = {
      items: [
        {
          id: 'cmd-1',
          type: 'IMPORT_NEW_ORDERS',
          status: 'SUCCEEDED',
          provider: 'AMAZON',
          shopId: 'shop-amz',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          result: { importedCount: 15, failedCount: 0 },
        } as unknown as ExtensionCommand,
        {
          id: 'cmd-2',
          type: 'IMPORT_NEW_ORDERS',
          status: 'FAILED',
          provider: 'ETSY',
          shopId: 'shop-etsy',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          errorMessage: 'Auth session expired',
        } as unknown as ExtensionCommand,
        {
          id: 'cmd-offline',
          type: 'IMPORT_NEW_ORDERS',
          status: 'FAILED',
          shopId: 'shop-amz',
          agentId: 'agent-offline',
          createdAt: new Date().toISOString(),
          errorMessage: 'Offline worker command',
        } as unknown as ExtensionCommand,
      ],
      pagination: { total: 3, page: 1, limit: 50 },
    }
    vi.mocked(listExtensionCommands).mockResolvedValue(commandResponse)

    vi.mocked(listExtensionOrderSchedules).mockResolvedValue({ items: [] })
    vi.mocked(listExtensionTrackingSchedules).mockResolvedValue({ items: [] })
    vi.mocked(listExtensionFinanceSchedules).mockResolvedValue({ items: [] })
  })

  it('loads the next server page, with filtered worker counts and a full command total', async () => {
    vi.mocked(listExtensionCommands)
      .mockResolvedValueOnce({
        ...commandResponse,
        pagination: { total: 101, page: 1, limit: 100 },
      })
      .mockResolvedValueOnce({
        items: [{ ...commandResponse.items[1], errorMessage: 'Cancelled by operator' }],
        pagination: { total: 101, page: 2, limit: 100 },
      })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('101')).toBeVisible()
    expect(listExtensionCommands).toHaveBeenCalledWith({ page: 1, limit: 100 })
    expect(listExtensionOrderSchedules).not.toHaveBeenCalled()
    expect(listExtensionTrackingSchedules).not.toHaveBeenCalled()
    expect(listExtensionFinanceSchedules).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
    expect(await screen.findByText('Cancelled by operator')).toBeVisible()
    expect(listExtensionCommands).toHaveBeenCalledWith({ page: 2, limit: 100 })
    expect(screen.queryByText('Auth session expired')).not.toBeInTheDocument()
  })

  it('reports a failed load and retries instead of showing an empty log', async () => {
    vi.mocked(listExtensionCommands).mockRejectedValueOnce(new Error('unavailable'))
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load commands')
    expect(screen.queryByText('No matching results found')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Auth session expired')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('lists command logs of online workers across platforms', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Log Manager')).toBeInTheDocument()
    expect(await screen.findByText('Succeeded', { selector: 'td span' })).toBeInTheDocument()
    expect(screen.queryByText('Offline worker command')).not.toBeInTheDocument()
    expect(await screen.findByText('Failed', { selector: 'td span' })).toBeInTheDocument()
    expect(screen.getByText('Auth session expired')).toBeInTheDocument()
  })

  it('filters command logs by platform', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Succeeded', { selector: 'td span' })).toBeInTheDocument()
    expect(screen.getByText('Failed', { selector: 'td span' })).toBeInTheDocument()

    // Filter to Etsy
    const etsyFilterBtn = screen.getByRole('radio', { name: 'Etsy' })
    fireEvent.click(etsyFilterBtn)

    expect(screen.getByText('Failed', { selector: 'td span' })).toBeInTheDocument()
    expect(screen.queryByText('Succeeded', { selector: 'td span' })).not.toBeInTheDocument()
  })

  it('shows import outcomes, execution context and filterable row details in one dialog', async () => {
    const jobId = 'linked-job-1'
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: [
        {
          ...commandResponse.items[0],
          status: 'FAILED',
          importJobId: jobId,
          errorMessage: 'Auth session expired',
        },
      ],
    })
    const timestamp = '2026-11-25T03:00:00Z'
    const phase = { total: 15, completed: 15, failed: 0, skipped: 0, percentage: 100 }
    vi.mocked(getImportJobProgress).mockResolvedValue({
      job: {
        id: jobId,
        source: 'AMAZON_EXTENSION_REPORT',
        sourceType: 'EXTENSION_REPORT',
        shopId: 'shop-amz',
        shopConnectionId: null,
        salesChannelCode: 'AMAZON',
        marketplaceCode: 'US',
        externalAccountId: null,
        sourceFileId: null,
        status: 'COMPLETED',
        totalRecords: 15,
        parsedCount: 15,
        importedCount: 15,
        skippedCount: 12,
        failedCount: 0,
        startedAt: timestamp,
        finishedAt: timestamp,
        triggeredBy: null,
        errorCode: null,
        errorMessage: null,
        summary: null,
        resultSummary: { createdOrders: 2, updatedOrders: 1, openIssues: 0, addressIssues: 0 },
        createdAt: timestamp,
        updatedAt: timestamp,
      },
      phases: { parse: phase, import: phase, postImport: phase },
      issues: { total: 0, open: 0, ignored: 0, resolved: 0 },
      percentage: 100,
      isTerminal: true,
      updatedAt: timestamp,
    })
    vi.mocked(listJobRawRecords).mockResolvedValue({
      items: [
        {
          id: 'row-1',
          importJobId: jobId,
          source: 'AMAZON_EXTENSION_REPORT',
          rowNumber: 1,
          externalOrderId: 'amazon-order-1',
          externalItemId: null,
          asin: null,
          sku: 'SKU-1',
          normalizeStatus: 'NORMALIZED',
          importStatus: 'IMPORTED',
          postImportStatus: 'FAILED',
          postImportAttempts: 1,
          postImportQueuedAt: timestamp,
          postImportStartedAt: timestamp,
          postImportFinishedAt: timestamp,
          postImportErrorCode: 'MAPPING_NOT_FOUND',
          postImportErrorMessage: 'No mapping for SKU-1',
          orderId: 'order-1',
          orderItemId: 'item-1',
          errorCode: null,
          errorMessage: null,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
      pagination: { page: 1, limit: 10, total: 15 },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/portal/extensions/logs']}>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /details/i }))

    const detail = within(await screen.findByRole('dialog'))
    expect(await detail.findByRole('heading', { name: 'Import results' })).toBeVisible()
    expect(detail.getByText('Orders created')).toBeVisible()
    expect(detail.getByText('Rows skipped')).toBeVisible()
    expect(detail.getByText('Amazon US Store')).toBeVisible()
    expect(detail.getByText('Amazon Bot 01')).toBeVisible()
    expect(detail.getByText('Parse progress')).toBeVisible()
    expect(detail.getByText('Orders saved')).toBeVisible()
    expect(detail.getByText('Processing complete')).toBeVisible()
    expect(detail.getByText('Auth session expired')).toBeVisible()
    expect(getImportJobProgress).toHaveBeenCalledWith(jobId)
    expect(detail.getByRole('heading', { name: 'Row results' })).toBeVisible()
    expect(await detail.findByText('No mapping for SKU-1')).toBeVisible()
    fireEvent.click(detail.getByRole('button', { name: 'Last page' }))
    await waitFor(() =>
      expect(listJobRawRecords).toHaveBeenCalledWith(jobId, { page: 2, limit: 10 }),
    )
    fireEvent.mouseDown(detail.getByRole('combobox', { name: 'Filter row results' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Post-import failures' }))
    await waitFor(() =>
      expect(listJobRawRecords).toHaveBeenCalledWith(jobId, {
        page: 1,
        limit: 10,
        postImportStatus: 'FAILED',
      }),
    )
  })

  it('shows a compact summary for a failed order command without an import job', async () => {
    const timestamp = '2026-11-25T03:00:00Z'
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: [
        {
          ...commandResponse.items[1],
          maxOrders: 50,
          result: { importedCount: 0, failedCount: 0 },
          errorMessage: 'Cancelled by operator',
          claimedAt: timestamp,
          startedAt: timestamp,
          completedAt: timestamp,
        },
      ],
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /details/i }))

    const details = within(await screen.findByRole('dialog'))
    expect(details.getByText('Task details')).toBeVisible()
    expect(details.getByRole('alert')).toHaveTextContent('Cancelled by operator')
    expect(details.getByRole('heading', { name: 'Summary' })).toBeVisible()
    expect(details.getByText('Failed', { selector: 'dd span' })).toBeVisible()
    expect(details.getByText('Sync orders')).toBeVisible()
    expect(details.getByText('50')).toBeVisible()
    expect(details.getByText('Finished')).toBeVisible()
    expect(details.queryByText('IMPORT_NEW_ORDERS')).not.toBeInTheDocument()
    expect(details.queryByRole('button', { name: 'View raw records' })).not.toBeInTheDocument()
    expect(getImportJobProgress).not.toHaveBeenCalled()
  })

  it('shows Amazon tracking results and report errors in the corresponding row', async () => {
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: [{ ...commandResponse.items[0], type: 'UPLOAD_TRACKING' }],
    })
    vi.mocked(getAmazonCommandTrackingResult).mockResolvedValue({
      status: 'SUCCEEDED',
      batchId: 'amazon-batch',
      rowCount: 2,
      importedCount: 1,
      failedCount: 1,
      issues: [],
      rows: [
        {
          orderId: 'order-amz-1',
          itemId: null,
          trackingNumber: 'track-1',
          carrier: 'USPS',
          status: 'CONFIRMED',
          issues: [],
        },
        {
          orderId: 'order-amz-2',
          itemId: null,
          trackingNumber: 'track-2',
          carrier: 'UPS',
          status: 'FAILED',
          issues: [{ severity: 'ERROR', code: '12345', message: 'Invalid carrier code' }],
        },
      ],
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /details/i }))
    const details = within(await screen.findByRole('dialog'))
    expect(await details.findByRole('heading', { name: 'Tracking results' })).toBeVisible()
    expect(
      await details.findByRole('row', { name: /order-amz-1.*track-1.*Confirmed/ }),
    ).toBeVisible()
    expect(details.getByRole('row', { name: /order-amz-2.*track-2.*Failed/ })).toHaveTextContent(
      'Invalid carrier code',
    )
    expect(getAmazonCommandTrackingResult).toHaveBeenCalledWith('cmd-1', expect.any(AbortSignal))
  })

  it('shows the Etsy verification error on the corresponding tracking row', async () => {
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: [
        {
          ...commandResponse.items[1],
          type: 'UPLOAD_TRACKING',
          trackingResults: [
            {
              orderId: 'etsy-order',
              trackingNumber: 'etsy-track',
              etsyStatus: 'FAILED',
              errorMessage: 'Carrier not accepted by Etsy',
            },
          ],
        },
      ],
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /details/i }))
    const details = within(await screen.findByRole('dialog'))
    expect(
      await details.findByRole('row', { name: /etsy-order.*etsy-track.*Failed/ }),
    ).toHaveTextContent('Carrier not accepted by Etsy')
    expect(getAmazonCommandTrackingResult).not.toHaveBeenCalled()
  })

  it.each([
    ['IMPORT_NEW_ORDERS', 'FINANCE:READ'],
    ['IMPORT_TRANSACTIONS', 'ORDERS:READ'],
  ] as const)(
    'keeps %s command details available without report access',
    async (type, permission) => {
      routeAccess.permissions = [permission]
      vi.mocked(listExtensionCommands).mockResolvedValueOnce({
        ...commandResponse,
        items: [{ ...commandResponse.items[0], type, importJobId: 'restricted-job' }],
      })
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <ExtensionLogsPage />
          </MemoryRouter>
        </QueryClientProvider>,
      )

      fireEvent.click(await screen.findByRole('button', { name: /details/i }))

      expect(await screen.findByText('Task details')).toBeVisible()
      expect(screen.queryByRole('link', { name: 'restricted-job' })).not.toBeInTheDocument()
      expect(getImportJobProgress).not.toHaveBeenCalled()
      expect(getFinanceImportBatch).not.toHaveBeenCalled()
      expect(listImportBatches).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['IMPORT_TRANSACTIONS', 'TRANSACTIONS', 'transactions', 'Posted'],
    ['IMPORT_SETTLEMENTS', 'SETTLEMENTS', 'settlements', 'Deposit date'],
    ['IMPORT_ADS_SPEND', 'ADS', 'ads', 'Campaign'],
  ] as const)('opens the Finance table for %s', async (type, sourceType, source, column) => {
    routeAccess.permissions = ['FINANCE:READ']
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: [{ ...commandResponse.items[0], type, importJobId: financeBatch.id }],
    })
    vi.mocked(getFinanceImportBatch).mockResolvedValue({ ...financeBatch, sourceType })
    vi.mocked(listImportedFinanceData).mockResolvedValue({
      items: [],
      pagination: { page: 1, limit: 50, total: 0 },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /details/i }))

    expect(await screen.findByRole('columnheader', { name: column })).toBeVisible()
    expect(listImportedFinanceData).toHaveBeenCalledWith(
      source,
      expect.objectContaining({ importBatchId: financeBatch.id }),
    )
    expect(getImportJobProgress).not.toHaveBeenCalled()
  })

  it('opens settlement activity above the report and keeps the Log Manager URL', async () => {
    const path = '/portal/extensions/logs'
    const report = {
      ...financeBatch,
      sourceType: 'SETTLEMENTS',
      originalFilename: 'settlements.txt',
    }
    const ledgerSummary = {
      inflowAmount: 1000,
      outflowAmount: -200,
      netAmount: 800,
      payoutAmount: 800,
      ledgerNetAmount: 800,
      cashVarianceAmount: 0,
      lineCount: 0,
      linkedCount: 0,
      unlinkedCount: 0,
      linkCoverageBps: null,
    }
    const settlement = {
      id: 'settlement-record',
      settlementId: 'S-123',
      shopId: 'shop-amz',
      salesChannelCode: 'AMAZON',
      marketplaceCode: 'US',
      currency: 'USD',
      totalAmount: 800,
      ledgerSummary,
      importBatchId: report.id,
    }
    routeAccess.permissions = ['FINANCE:READ']
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: [{ ...commandResponse.items[0], type: 'IMPORT_SETTLEMENTS', importJobId: report.id }],
    })
    vi.mocked(getFinanceImportBatch).mockResolvedValue(report)
    vi.mocked(listImportedFinanceData).mockResolvedValue({
      items: [settlement],
      pagination: { page: 1, limit: 10, total: 1 },
    })
    vi.mocked(getSettlement).mockResolvedValue({
      settlement,
      ledger: { items: [], summary: ledgerSummary, pagination: { page: 1, limit: 10, total: 0 } },
    })

    function CurrentLocation() {
      const location = useLocation()
      return <output>{location.pathname + location.search}</output>
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <ConfigProvider theme={{ token: { motion: false } }}>
            <ExtensionLogsPage />
            <CurrentLocation />
          </ConfigProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /details/i }))
    const activityButton = await screen.findByText(
      'View settlement activity',
      { selector: 'button span' },
      { timeout: 5000 },
    )
    expect(getSettlement).not.toHaveBeenCalled()
    fireEvent.click(activityButton)

    expect(screen.getByText(path, { exact: true })).toBeInTheDocument()
    const activity = (await screen.findByText('Ledger movement')).closest<HTMLElement>(
      '[role="dialog"]',
    )!
    expect(within(activity).getByText('Settlement ID: S-123')).toBeInTheDocument()
    expect(within(activity).queryByText('Confirm bank receipt')).toBeNull()
    expect(getSettlement).toHaveBeenCalledWith('settlement-record', {
      page: 1,
      limit: 10,
      linkState: 'ALL',
    })

    const closeButton = activity.querySelector('button[aria-label="Close"]')!
    fireEvent.click(closeButton)
    await waitFor(() => expect(activity.isConnected).toBe(false), { timeout: 5000 })
    expect(screen.getByText('View settlement activity')).toBeInTheDocument()
    expect(screen.getByText('settlements.txt')).toBeInTheDocument()
    expect(screen.getByText(path, { exact: true })).toBeInTheDocument()
  }, 25_000)

  it.each([
    ['SUCCEEDED', 0, null, 'No records were imported in this run'],
    [
      'FAILED',
      1,
      'No closed settlement with Flat File V2 found in the requested range',
      'No report is linked to this task',
    ],
  ] as const)(
    'opens Finance details for a %s settlement without a batch',
    async (status, failedCount, errorMessage, emptyTitle) => {
      const timestamp = '2026-11-20T06:53:33Z'
      vi.mocked(listExtensionCommands).mockResolvedValueOnce({
        ...commandResponse,
        items: [
          {
            ...commandResponse.items[0],
            type: 'IMPORT_SETTLEMENTS',
            status,
            importJobId: null,
            errorMessage,
            startedAt: timestamp,
            completedAt: timestamp,
            result: { importedCount: 0, failedCount },
          },
        ],
      })
      vi.mocked(listImportBatches).mockResolvedValue({
        items: [],
        pagination: { page: 1, limit: 100, total: 0 },
      })

      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <ExtensionLogsPage />
          </MemoryRouter>
        </QueryClientProvider>,
      )
      fireEvent.click(await screen.findByRole('button', { name: /details/i }))

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Settlements', { exact: true })).toBeVisible()
      expect(await within(dialog).findByText(emptyTitle)).toBeVisible()
      expect(within(dialog).getByText('Imported: 0')).toBeVisible()
      expect(within(dialog).getByText(`Failed: ${failedCount}`)).toBeVisible()
      expect(within(dialog).getByText('Finished')).toBeVisible()
      if (errorMessage) expect(within(dialog).getByText(errorMessage)).toBeVisible()
      expect(
        within(dialog).queryByRole('columnheader', { name: 'Deposit date' }),
      ).not.toBeInTheDocument()
      expect(getFinanceImportBatch).not.toHaveBeenCalled()
      expect(listImportedFinanceData).not.toHaveBeenCalled()
    },
  )

  it.each([1, 2])(
    'finds %s Ads reports within the legacy command’s shop and run time',
    async (count) => {
      const startedAt = '2026-11-25T03:00:00Z'
      const completedAt = '2026-11-25T03:01:00Z'
      vi.mocked(listExtensionCommands).mockResolvedValueOnce({
        ...commandResponse,
        items: [
          {
            ...commandResponse.items[0],
            type: 'IMPORT_ADS_SPEND',
            importJobId: null,
            startedAt,
            completedAt,
          },
        ],
      })
      vi.mocked(listImportBatches).mockResolvedValue({
        items:
          count === 1
            ? [financeBatch]
            : [
                financeBatch,
                { ...financeBatch, id: 'batch-2', originalFilename: 'second-report.csv' },
              ],
        pagination: { page: 1, limit: 100, total: count },
      })
      vi.mocked(listImportedFinanceData).mockResolvedValue({
        items: [{ id: 'spend-1', campaignName: 'Example campaign', spendAmount: 170 }],
        pagination: { page: 1, limit: 50, total: 1 },
      })
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <ExtensionLogsPage />
          </MemoryRouter>
        </QueryClientProvider>,
      )

      fireEvent.click(await screen.findByRole('button', { name: /details/i }))

      if (count === 1) {
        await waitFor(() => expect(screen.getByText('Example campaign')).toBeVisible())
      } else {
        expect(await screen.findByRole('combobox', { name: 'Choose a report' })).toBeVisible()
        expect(listImportedFinanceData).not.toHaveBeenCalled()
      }
      expect(listImportBatches).toHaveBeenCalledWith(
        expect.objectContaining({
          shopId: 'shop-amz',
          sourceType: 'ADS',
          dateFrom: startedAt,
          dateTo: completedAt,
        }),
      )
    },
  )

  it('shows a readable Etsy warning in the table and details without the code', async () => {
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      items: [
        {
          id: 'etsy-review-command',
          type: 'IMPORT_NEW_ORDERS',
          status: 'FAILED',
          provider: 'ETSY',
          shopId: 'shop-etsy',
          agentId: 'agent-1',
          createdAt: new Date().toISOString(),
          errorMessage: 'ETSY_IMPORT_NEEDS_REVIEW',
        } as unknown as ExtensionCommand,
      ],
      pagination: { total: 1, page: 1, limit: 50 },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Etsy order import needs review')).toBeVisible()
    expect(screen.queryByText('ETSY_IMPORT_NEEDS_REVIEW')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /details/i }))

    const warning = within(await screen.findByRole('dialog')).getByRole('alert')
    expect(warning).toHaveClass('ant-alert-warning')
    expect(warning).toHaveTextContent('Etsy order import needs review')
    expect(screen.queryByText('ETSY_IMPORT_NEEDS_REVIEW')).not.toBeInTheDocument()
  })

  it('localizes the Vietnamese log and cancellation reason in details', async () => {
    await i18n.changeLanguage('vi')
    vi.mocked(listExtensionCommands).mockResolvedValueOnce({
      ...commandResponse,
      items: commandResponse.items.map((command) =>
        command.id === 'cmd-2' ? { ...command, errorMessage: 'Cancelled by operator' } : command,
      ),
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ExtensionLogsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const reason = await screen.findByText('Đã hủy bởi người vận hành')
    const failedRow = reason.closest('tr')
    if (!failedRow) throw new Error('Expected the cancellation reason in a table row')
    expect(within(failedRow).getByText('Thất bại')).toBeVisible()
    expect(within(failedRow).getByText('Đồng bộ đơn hàng')).toBeVisible()
    expect(
      screen.getByText((_, element) => element?.textContent === 'Đã nhập: 15', {
        selector: 'td div > span',
      }),
    ).toBeVisible()
    expect(screen.queryByText('IMPORT_NEW_ORDERS')).not.toBeInTheDocument()
    expect(screen.queryByText('Cancelled by operator')).not.toBeInTheDocument()

    fireEvent.click(within(failedRow).getByRole('button', { name: /Chi tiết/i }))

    const details = await screen.findByRole('dialog')
    expect(within(details).getByText('Chi tiết tác vụ')).toBeVisible()
    expect(within(details).getByText('Đã hủy bởi người vận hành')).toBeVisible()
    expect(within(details).queryByText('Cancelled by operator')).not.toBeInTheDocument()
  })
})
