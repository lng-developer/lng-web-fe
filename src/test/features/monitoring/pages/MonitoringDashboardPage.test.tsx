import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/features/monitoring/api/monitoringApi', () => ({
  getSystemHealth: vi.fn(),
  getSystemLogs: vi.fn(),
  getMongoIndexUsageSnapshots: vi.fn(),
}))

import { AppProviders } from '@/app/providers/AppProviders'
import {
  getMongoIndexUsageSnapshots,
  getSystemHealth,
  getSystemLogs,
} from '@/features/monitoring/api/monitoringApi'
import { MonitoringDashboardPage } from '@/features/monitoring/pages/MonitoringDashboardPage'
import { setGlobalPermissions, setPermissions } from '@/shared/auth/session'
import i18n from '@/shared/i18n/i18n'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'
import { queryClient } from '@/shared/query/queryClient'
import { copyText } from '@/shared/ui/copyText'

vi.mock('@/shared/ui/copyText', () => ({ copyText: vi.fn() }))

describe('MonitoringDashboardPage', () => {
  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
    setPermissions(['AUDIT:READ'])
    setGlobalPermissions(['AUDIT:READ'])
    vi.mocked(getSystemHealth).mockResolvedValue({
      status: 'ok',
      generatedAt: '2026-08-12T00:00:00.000Z',
      uptimeSeconds: 12,
      nodeVersion: 'v22.0.0',
      memory: { heapUsedMb: 10, heapTotalMb: 20, rssMb: 30 },
      infrastructure: { mongo: 'CONNECTED', redis: 'CONNECTED', metrics: 'ENABLED' },
      realtime: {
        status: 'ok',
        connectedClients: 2,
        authenticatedUsers: 1,
        rooms: 3,
        connections: 4,
        disconnections: 2,
        authFailures: 0,
        eventFailures: 1,
        lastErrorAt: null,
        lastErrorMessage: null,
      },
      modules: [],
      workers: [
        {
          key: 'sync-worker',
          name: 'Sync Worker',
          process: 'embedded-api',
          queueName: 'sync-queue',
          status: 'running',
        },
      ],
      queues: [],
    })
    vi.mocked(getSystemLogs).mockResolvedValue({
      process: 'lng-web-be',
      stream: 'out',
      lines: 200,
      filename: 'lng-web-be-out.log',
      content: ['api started', 'request ok'],
      availableProcesses: [
        { key: 'lng-web-be', label: 'Backend API' },
        { key: 'lng-web-be-import-workers', label: 'Import Workers' },
      ],
      availableStreams: ['out', 'error'],
    })
    vi.mocked(getMongoIndexUsageSnapshots).mockResolvedValue([
      {
        capturedOn: '2026-08-25',
        capturedAt: '2026-08-25T01:00:00.000Z',
        database: 'lng_web_be',
        totals: { dataBytes: 10, storageBytes: 20, indexBytes: 30, collections: 2, indexes: 3 },
        collections: [
          {
            name: 'orders',
            documentCount: 12,
            dataBytes: 10,
            storageBytes: 20,
            indexBytes: 30,
            indexCount: 3,
            usageAvailable: true,
            indexes: [{ name: 'psdStatus_1', key: { psdStatus: 1 }, operations: 42 }],
            findings: [],
          },
        ],
      },
    ])
  })

  it('refreshes health and the visible log tab without refreshing the index tab', async () => {
    const slot = document.createElement('div')
    render(
      <AppProviders>
        <WorkspaceRefreshContext.Provider value={slot}>
          <MemoryRouter initialEntries={['/portal/monitoring?tab=logs']}>
            <MonitoringDashboardPage />
          </MemoryRouter>
        </WorkspaceRefreshContext.Provider>
      </AppProviders>,
    )
    await screen.findByText((text) => text.includes('api started'))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    vi.clearAllMocks()
    fireEvent.click(within(slot).getByRole('button', { name: 'Refresh page data' }))
    await waitFor(() => expect(getSystemLogs).toHaveBeenCalledTimes(1))
    expect(getSystemHealth).toHaveBeenCalledTimes(1)
    expect(getMongoIndexUsageSnapshots).not.toHaveBeenCalled()
  })

  it('loads and displays backend logs for global audit readers', async () => {
    const headerSlot = document.createElement('div')
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring']}>
          <WorkspaceRefreshContext.Provider value={headerSlot}>
            <MonitoringDashboardPage />
          </WorkspaceRefreshContext.Provider>
        </MemoryRouter>
      </AppProviders>,
    )

    fireEvent.click(await screen.findByRole('tab', { name: i18n.t('portal.monitoring.logs') }))
    expect(await screen.findByText(i18n.t('portal.monitoring.serverLogs'))).toBeVisible()
    expect(await screen.findByText((content) => content.includes('api started'))).toBeVisible()
    expect(screen.getByText((content) => content.includes('request ok'))).toBeVisible()
    await waitFor(() =>
      expect(getSystemLogs).toHaveBeenCalledWith({
        process: 'lng-web-be',
        stream: 'out',
        lines: 200,
      }),
    )

    const initialLogsRequests = vi.mocked(getSystemLogs).mock.calls.length
    const initialIndexRequests = vi.mocked(getMongoIndexUsageSnapshots).mock.calls.length
    fireEvent.click(within(headerSlot).getByRole('button', { name: 'Refresh page data' }))

    await waitFor(() => expect(getSystemLogs).toHaveBeenCalledTimes(initialLogsRequests + 1))
    expect(getSystemLogs).toHaveBeenLastCalledWith({
      process: 'lng-web-be',
      stream: 'out',
      lines: 200,
    })
    expect(getMongoIndexUsageSnapshots).toHaveBeenCalledTimes(initialIndexRequests)
    expect(
      screen.queryByRole('button', { name: i18n.t('portal.monitoring.refreshLogs') }),
    ).not.toBeInTheDocument()
  })

  it('shows realtime socket health', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    expect(await screen.findByText(i18n.t('portal.monitoring.realtimeSocket'))).toBeVisible()
    expect(screen.getByText(i18n.t('portal.monitoring.clients'))).toBeVisible()
    expect(screen.getByText(i18n.t('portal.monitoring.users'))).toBeVisible()
    expect(screen.getByText(i18n.t('portal.monitoring.eventFailed'))).toBeVisible()
  })

  it('shows the selected Mongo index snapshot', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    fireEvent.click(document.querySelector('[data-node-key="mongo-indexes"]') as HTMLElement)
    expect(await screen.findByText('psdStatus_1')).toBeVisible()
    expect(screen.getByText('42')).toBeVisible()
    expect(screen.getByText('KEEP')).toBeVisible()
    await waitFor(() => expect(getMongoIndexUsageSnapshots).toHaveBeenCalledWith(30))
  })

  it('sorts the full snapshot and pages the filtered rows', async () => {
    const [snapshot] = await getMongoIndexUsageSnapshots()
    const collection = snapshot.collections[0]
    collection.indexes = Array.from({ length: 25 }, (_, i) => ({
      name: `index_${String(i + 1).padStart(2, '0')}`,
      key: { foo: 1 },
      operations: 25 - i,
    }))
    const { container } = render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring?tab=mongo-indexes']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    const rows = () => container.querySelectorAll('tr[data-row-key]')
    expect(await screen.findByText('index_01')).toBeVisible()
    expect(rows()).toHaveLength(10)
    fireEvent.click(screen.getByTitle('2'))
    expect(screen.getByText('index_11')).toBeVisible()
    expect(rows()).toHaveLength(10)
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.pagination.lastPage') }))
    expect(rows()).toHaveLength(5)
    const table = rows()[0].closest('table')!
    fireEvent.click(
      within(table).getByRole('columnheader', {
        name: i18n.t('portal.monitoring.indexes.columns.operations'),
      }),
    )
    expect(rows()[0]).toHaveTextContent('index_25')
    expect(rows()).toHaveLength(10)
    fireEvent.change(
      screen.getByPlaceholderText(i18n.t('portal.monitoring.indexes.searchPlaceholder')),
      {
        target: { value: 'index_01' },
      },
    )
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toHaveTextContent('index_01')
  })

  it('filters log lines with client-side search', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    fireEvent.click(await screen.findByRole('tab', { name: i18n.t('portal.monitoring.logs') }))
    expect(await screen.findByText(i18n.t('portal.monitoring.serverLogs'))).toBeVisible()
    expect(screen.getByText((content) => content.includes('api started'))).toBeVisible()
    expect(screen.getByText((content) => content.includes('request ok'))).toBeVisible()

    const searchInput = screen.getByPlaceholderText(
      i18n.t('portal.monitoring.filterLogsPlaceholder'),
    )
    fireEvent.change(searchInput, { target: { value: 'started' } })

    expect(screen.getByText((content) => content.includes('api started'))).toBeVisible()
    expect(screen.queryByText((content) => content.includes('request ok'))).not.toBeInTheDocument()
    vi.mocked(copyText).mockResolvedValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: i18n.t('portal.monitoring.copyLogs') }))
    expect(copyText).toHaveBeenCalledWith('api started')
    expect(await screen.findByText(i18n.t('common.copyFailed'))).toBeInTheDocument()
  })

  it('filters indexes with search input', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    fireEvent.click(document.querySelector('[data-node-key="mongo-indexes"]') as HTMLElement)
    expect(await screen.findByText('psdStatus_1')).toBeVisible()

    const searchInput = screen.getByPlaceholderText(
      i18n.t('portal.monitoring.indexes.searchPlaceholder'),
    )
    fireEvent.change(searchInput, { target: { value: 'nonexistent_index' } })

    expect(screen.queryByText('psdStatus_1')).not.toBeInTheDocument()
  })

  it('synchronizes active tab with URL query parameter ?tab=workers', async () => {
    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring?tab=workers']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    expect(await screen.findByText('Sync Worker')).toBeVisible()
    expect(screen.getByText(i18n.t('portal.monitoring.workers'))).toBeVisible()
  })

  it('renders 403 when user lacks AUDIT:READ permission', async () => {
    setPermissions([])
    setGlobalPermissions([])

    render(
      <AppProviders>
        <MemoryRouter initialEntries={['/portal/monitoring']}>
          <MonitoringDashboardPage />
        </MemoryRouter>
      </AppProviders>,
    )

    expect(await screen.findByText('403')).toBeVisible()
  })
})
