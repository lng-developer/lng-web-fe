import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, expect, it, vi } from 'vitest'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { ExtensionManagementAgent } from '@/features/portal/integrations/api/integrationApi'
import * as api from '@/features/portal/integrations/listing-images/api/listingImageApi'
import ListingImageSyncPanel from '@/features/portal/integrations/listing-images/components/ListingImageSyncPanel'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import i18n from '@/shared/i18n/i18n'

vi.mock('@/features/portal/integrations/listing-images/api/listingImageApi', () => ({
  listImageSchedules: vi.fn(),
  listImageJobs: vi.fn(),
  getImageJobDetails: vi.fn(),
  saveImageSchedule: vi.fn(),
  createImageJob: vi.fn(),
  actOnImageJob: vi.fn(),
}))
const agent = {
  id: 'agent',
  shopId: 'shop',
  clientId: 'client',
  label: 'RDC',
  version: 'test',
  apiBaseUrl: null,
  lastSeenAt: '',
  status: 'ONLINE' as const,
  token: null,
  listingImageSync: true,
}
const account: CurrentAccount = {
  account: { id: 'u', email: 'test@example.test', mustChangePassword: false },
  roles: [],
  permissions: ['CATALOG:READ', 'CATALOG:WRITE'],
  scopes: [],
  profileSetupRequired: false,
}
const job = {
  id: 'job',
  shopId: 'shop',
  agentId: 'agent',
  status: 'RUNNING' as const,
  total: 3000,
  processed: 25,
  updated: 20,
  unchanged: 3,
  skipped: 1,
  failed: 1,
  createdAt: '2026-09-17T00:00:00Z',
  updatedAt: '2026-09-17T00:00:00Z',
  errorMessage: null,
}
beforeEach(async () => {
  vi.resetAllMocks()
  await i18n.changeLanguage('en')
  vi.mocked(api.listImageSchedules).mockResolvedValue({ items: [] })
  vi.mocked(api.listImageJobs).mockResolvedValue({ items: [job], total: 1, page: 1, limit: 10 })
})
function show(
  agents: ExtensionManagementAgent[] = [agent],
  operator = account,
  onlineAgentsOnly = false,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  })
  return render(
    <QueryClientProvider client={client}>
      <ListingImageSyncPanel
        account={operator}
        agents={agents}
        shopNames={new Map([['shop', 'LLC']])}
        onlineAgentsOnly={onlineAgentsOnly}
      />
    </QueryClientProvider>,
  )
}
it('selects an online worker even when an offline worker appears first', async () => {
  show(
    [{ ...agent, id: 'offline-agent', label: 'Disconnected', status: 'OFFLINE' }, agent],
    account,
    true,
  )

  expect(await screen.findByText('LLC / RDC')).toBeVisible()
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Image sync extension' }))
  expect(screen.queryByText(/Disconnected/)).not.toBeInTheDocument()
})

it('keeps job history visible when no image sync worker is online', async () => {
  show([{ ...agent, status: 'OFFLINE' }], account, true)

  expect(await screen.findByText('25 / 3000')).toBeVisible()
  expect(screen.queryByRole('combobox', { name: 'Image sync extension' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Request image sync now' })).not.toBeInTheDocument()
})

it('shows parent job progress and pauses the correct job', async () => {
  vi.mocked(api.actOnImageJob).mockResolvedValue({ ...job, status: 'PAUSED' })
  show()
  expect(await screen.findByText('25 / 3000')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
  await waitFor(() => expect(api.actOnImageJob).toHaveBeenCalledWith('job', 'pause'))
}, 15_000)
it('request now confirms the seven-day bypass before creating a job', async () => {
  vi.mocked(api.listImageJobs).mockResolvedValue({ items: [], total: 0, page: 1, limit: 10 })
  vi.mocked(api.createImageJob).mockResolvedValue(job)
  show()
  const button = await screen.findByRole('button', { name: 'Request image sync now' })
  await waitFor(() => expect(button).toBeEnabled())
  fireEvent.click(button)
  expect(api.createImageJob).not.toHaveBeenCalled()
  expect(await screen.findByText(/including listings less than 7 days old/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Start sync' }))
  await waitFor(() =>
    expect(vi.mocked(api.createImageJob).mock.calls[0]?.[0]).toEqual({
      agentId: 'agent',
      shopId: 'shop',
    }),
  )
}, 15_000)
it('blocks requests for unsupported extensions and hides cross-shop write controls', async () => {
  show([{ ...agent, listingImageSync: false }])
  expect(await screen.findByRole('button', { name: 'Request image sync now' })).toBeDisabled()
  expect(screen.getByText(/Update and reload/)).toBeVisible()
})
it('read-only catalog users cannot schedule, request or pause jobs', async () => {
  show([agent], { ...account, permissions: ['CATALOG:READ'] })
  expect(await screen.findByText('25 / 3000')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Request image sync now' })).not.toBeInTheDocument()
})

it('shows live per-ASIN progress and server-paged failures to a shop reader', async () => {
  const item = {
    id: 'first',
    listingId: 'listing',
    asin: 'B012345678',
    marketplaceCode: 'US',
    status: 'PENDING' as const,
    startedAt: null,
    completedAt: null,
    errorCode: null,
    errorMessage: null,
  }
  const detail = {
    job,
    items: [item],
    total: DEFAULT_PAGE_SIZE + 1,
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
  }
  vi.mocked(api.getImageJobDetails)
    .mockResolvedValueOnce(detail)
    .mockResolvedValueOnce({
      ...detail,
      items: [{ ...item, status: 'IN_PROGRESS', startedAt: '2026-09-17T00:00:00Z' }],
    })
    .mockResolvedValue({
      ...detail,
      job: { ...job, status: 'COMPLETED_WITH_ERRORS' },
      page: 2,
      items: [
        {
          ...item,
          id: 'second',
          asin: 'B098765432',
          status: 'FAILED',
          errorCode: 'MAIN_IMAGE_NOT_FOUND',
          errorMessage: 'Amazon returned no MAIN image.',
        },
      ],
    })
  show([agent], {
    ...account,
    permissions: [],
    scopes: [
      {
        assignmentId: 'read-shop',
        scopeType: 'shop',
        scopeId: 'shop',
        resourceId: 'shop',
        roles: [],
        permissions: ['CATALOG:READ'],
      },
    ],
  })
  const detailsButton = await screen.findByRole('button', { name: 'Details' })
  expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
  expect(api.getImageJobDetails).not.toHaveBeenCalled()

  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  try {
    fireEvent.click(detailsButton)
    await act(async () => vi.advanceTimersByTimeAsync(1))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('Image sync job details')).toBeVisible()
    expect(dialog.getByText(item.asin)).toBeVisible()
    expect(dialog.getByText('Pending')).toBeVisible()

    await act(async () => vi.advanceTimersByTimeAsync(3_001))
    expect(dialog.getByText('In progress')).toBeVisible()

    fireEvent.click(dialog.getByRole('button', { name: 'Last page' }))
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(api.getImageJobDetails).toHaveBeenLastCalledWith('job', 2, expect.any(AbortSignal))
    expect(dialog.getByText('B098765432')).toBeVisible()
    expect(dialog.getByText('MAIN_IMAGE_NOT_FOUND')).toBeVisible()
    expect(dialog.getByText('Amazon returned no MAIN image.')).toBeVisible()

    await act(async () => vi.advanceTimersByTimeAsync(6_000))
    expect(api.getImageJobDetails).toHaveBeenCalledTimes(3)

    vi.mocked(api.getImageJobDetails).mockResolvedValueOnce(detail)
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }))
    fireEvent.click(detailsButton)
    await act(async () => vi.advanceTimersByTimeAsync(1))
    expect(api.getImageJobDetails).toHaveBeenLastCalledWith('job', 1, expect.any(AbortSignal))

    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    await act(async () => vi.advanceTimersByTimeAsync(6_000))
    expect(api.getImageJobDetails).toHaveBeenCalledTimes(4)
  } finally {
    vi.useRealTimers()
  }
}, 30_000)

it('saves the daily schedule without creating a manual job', async () => {
  vi.mocked(api.saveImageSchedule).mockResolvedValue({
    id: 's',
    agentId: 'agent',
    shopId: 'shop',
    enabled: true,
    nextRunAt: '2026-09-18T00:00:00Z',
    lastError: null,
  })
  show()
  const toggle = await screen.findByRole('switch', { name: 'Daily eligibility check' })
  await waitFor(() => expect(toggle).toBeEnabled())
  fireEvent.click(toggle)
  await waitFor(() => expect(api.saveImageSchedule).toHaveBeenCalledWith('agent', true))
  expect(api.createImageJob).not.toHaveBeenCalled()
})
it('resumes a paused parent and retries failed items without creating a replacement job', async () => {
  vi.mocked(api.listImageJobs).mockResolvedValue({
    items: [{ ...job, status: 'PAUSED' }],
    total: 1,
    page: 1,
    limit: 10,
  })
  vi.mocked(api.actOnImageJob).mockResolvedValue(job)
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Resume' }))
  await waitFor(() => expect(api.actOnImageJob).toHaveBeenCalledWith('job', 'resume'))
  const retry = screen.getByRole('button', { name: 'Retry failed' })
  await waitFor(() => expect(retry).toBeEnabled())
  fireEvent.click(retry)
  await waitFor(() => expect(api.actOnImageJob).toHaveBeenCalledWith('job', 'retry'))
  expect(api.createImageJob).not.toHaveBeenCalled()
}, 15_000)
it('resumes a paused unassigned job when the shop has a capable online extension', async () => {
  const pausedJob = { ...job, agentId: null, status: 'PAUSED' as const, failed: 0 }
  vi.mocked(api.listImageJobs).mockResolvedValue({
    items: [pausedJob],
    total: 1,
    page: 1,
    limit: 10,
  })
  vi.mocked(api.actOnImageJob).mockResolvedValue({ ...pausedJob, status: 'QUEUED' })
  show()

  const resume = await screen.findByRole('button', { name: 'Resume' })
  expect(resume).toBeEnabled()
  fireEvent.click(resume)
  await waitFor(() => expect(api.actOnImageJob).toHaveBeenCalledWith('job', 'resume'))
}, 15_000)
it('blocks unassigned job resume when only another shop has a capable online extension', async () => {
  vi.mocked(api.listImageJobs).mockResolvedValue({
    items: [{ ...job, agentId: null, status: 'PAUSED', failed: 0 }],
    total: 1,
    page: 1,
    limit: 10,
  })
  show([
    { ...agent, status: 'OFFLINE' },
    { ...agent, id: 'other-agent', shopId: 'other' },
  ])

  expect(await screen.findByRole('button', { name: 'Resume' })).toBeDisabled()
}, 15_000)
it('resumes and retries an automatic job using another capable extension in the shop', async () => {
  const pausedJob = { ...job, status: 'PAUSED' as const, autoAssign: true }
  vi.mocked(api.listImageJobs).mockResolvedValue({
    items: [pausedJob],
    total: 1,
    page: 1,
    limit: 10,
  })
  vi.mocked(api.actOnImageJob).mockResolvedValue({ ...pausedJob, status: 'QUEUED' })
  show([
    { ...agent, status: 'OFFLINE' },
    { ...agent, id: 'replacement-agent' },
  ])

  const resume = await screen.findByRole('button', { name: 'Resume' })
  expect(resume).toBeEnabled()
  fireEvent.click(resume)
  await waitFor(() => expect(api.actOnImageJob).toHaveBeenCalledWith('job', 'resume'))

  const retry = screen.getByRole('button', { name: 'Retry failed' })
  await waitFor(() => expect(retry).toBeEnabled())
  fireEvent.click(retry)
  await waitFor(() => expect(api.actOnImageJob).toHaveBeenCalledWith('job', 'retry'))
}, 15_000)
it('never grants write actions to a catalog writer scoped to another shop', async () => {
  show([agent], {
    ...account,
    permissions: ['CATALOG:READ'],
    scopes: [
      {
        assignmentId: 'assignment',
        scopeType: 'shop',
        scopeId: 'other',
        resourceId: 'other',
        roles: [],
        permissions: ['CATALOG:WRITE'],
      },
    ],
  })
  expect(await screen.findByText('25 / 3000')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
  expect(screen.queryByRole('switch')).not.toBeInTheDocument()
})
