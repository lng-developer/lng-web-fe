import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppProviders } from '@/app/providers/AppProviders'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  assignProductionTask,
  bulkAssignProductionTasks,
  bulkAssignCsTasks,
  exportProductionTasksCsv,
  getProductionTask,
  listCsAssignees,
  listScaleAssignees,
  listProductionTasks,
  summarizeProductionQueueCounts,
  summarizeProductionTasks,
} from '@/features/portal/production/api/productionApi'
import { isForbiddenProductionError } from '@/features/portal/production/pages/productionAuthorization'
import { ProductionWorkbenchPage } from '@/features/portal/production/pages/ProductionWorkbenchPage'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { useReportTimeZone } from '@/shared/theme/useReportTimeZone'

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => undefined,
}))

vi.mock('@/features/portal/production/api/productionApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/portal/production/api/productionApi')>()),
  bulkAssignCsTasks: vi.fn(),
  assignProductionTask: vi.fn(),
  bulkAssignProductionTasks: vi.fn(),
  exportProductionTasksCsv: vi.fn(),
  getProductionTask: vi.fn(),
  listCsAssignees: vi.fn(),
  listProductionTasks: vi.fn(),
  listScaleAssignees: vi.fn(),
  summarizeProductionQueueCounts: vi.fn(),
  summarizeProductionTasks: vi.fn(),
}))

const account: CurrentAccount = {
  account: {
    id: 'production-reader',
    email: 'production@lng.co',
    mustChangePassword: false,
  },
  roles: [],
  permissions: ['PRODUCTION:READ'],
  scopes: [],
  profileSetupRequired: false,
}

const scaleManagerAccount: CurrentAccount = {
  ...account,
  permissions: ['PRODUCTION:READ', 'PRODUCTION:WRITE'],
}

const scaleLeaderAccount: CurrentAccount = {
  ...account,
  permissions: ['PRODUCTION:READ', 'PRODUCTION:SCALE_ASSIGN'],
}

const blockedTask: Awaited<ReturnType<typeof listProductionTasks>>['items'][number] = {
  id: 'production-task-1',
  status: 'BLOCKED',
  qcStatus: 'NOT_READY',
  blockers: ['PSD_MISSING'],
  assignedDesignUserId: null,
  designNote: null,
  readyAt: null,
  updatedAt: '2026-08-27T00:00:00.000Z',
  orderItem: { externalOrderId: '113-2183249-0763446' },
  seller: {
    name: 'Nguyen Seller',
    employeeCode: 'J2523',
    avatarUrl: '/api/hr/employee-profiles/6ad097233d3775a03d8c4d13/avatar',
  },
  shop: undefined,
  qcPreviewFileChecks: undefined,
}

function LocationProbe() {
  const location = useLocation()
  return <output aria-label="Current location">{location.pathname + location.search}</output>
}

function renderPage(initialEntry = '/portal/production', accountProp = account) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AppProviders>
        <Routes>
          <Route
            path="/portal/production"
            element={<ProductionWorkbenchPage account={accountProp} />}
          />
          <Route
            path="/portal/production/:queue"
            element={<ProductionWorkbenchPage account={accountProp} />}
          />
        </Routes>
        <LocationProbe />
      </AppProviders>
    </MemoryRouter>,
  )
}

async function findBlockedQueueTab() {
  const matches = await screen.findAllByRole('button', { name: /Blocked/ })
  const tab = matches.find((button) => button.classList.contains('ant-btn'))
  if (!tab) throw new Error('Blocked queue tab is required')
  return tab
}

function keepTaskDetailsOffscreen() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
}

describe('ProductionWorkbenchPage', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
    useReportTimeZone.setState({ timeZone: 'Asia/Ho_Chi_Minh' })
  })

  it('keeps selected calendar days in the queue, counts and export when switching to Pacific time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-03-12T12:00:00Z'))
    vi.mocked(exportProductionTasksCsv).mockImplementation(() => new Promise(() => {}))
    renderPage('/portal/production/scale')
    const start = screen.getByPlaceholderText('Start date')
    expect(start).toHaveValue('')
    fireEvent.mouseDown(start)
    fireEvent.click(start)
    fireEvent.click(await screen.findByLabelText('08/03/2026'))
    fireEvent.click(screen.getByLabelText('09/03/2026'))
    fireEvent.click(screen.getByText('Apply'))
    await waitFor(() =>
      expect(vi.mocked(listProductionTasks).mock.lastCall?.[0]).toMatchObject({
        dateFrom: '2026-03-07T17:00:00.000Z',
        dateTo: '2026-03-09T16:59:59.999Z',
      }),
    )
    act(() => useReportTimeZone.setState({ timeZone: 'America/Los_Angeles' }))
    const bounds = { dateFrom: '2026-03-08T08:00:00.000Z', dateTo: '2026-03-10T06:59:59.999Z' }
    await waitFor(() => {
      expect(vi.mocked(listProductionTasks).mock.lastCall?.[0]).toMatchObject(bounds)
      expect(vi.mocked(summarizeProductionQueueCounts).mock.lastCall?.[0]).toMatchObject(bounds)
      expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled()
    })
    expect(start).toHaveValue('08/03/2026')
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() =>
      expect(vi.mocked(exportProductionTasksCsv).mock.lastCall?.[0]).toMatchObject(bounds),
    )
  })

  it('filters the existing task queue and exports matching output filenames', async () => {
    vi.mocked(exportProductionTasksCsv).mockImplementation(() => new Promise(() => {}))
    renderPage('/portal/production/scale?salesChannelCode=ETSY')

    expect(screen.queryByRole('button', { name: 'Output files' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Output filename' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'More filters' }))
    const filename = await screen.findByRole('textbox', { name: 'Output filename' })
    fireEvent.change(filename, {
      target: { value: 'front.png' },
    })
    expect(screen.getByRole('button', { name: 'More filters (1 active)' })).toBeVisible()
    await waitFor(() => {
      expect(vi.mocked(listProductionTasks).mock.lastCall?.[0]).toMatchObject({
        outputFilename: 'front.png',
        salesChannelCode: 'ETSY',
        page: 1,
      })
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled())
    const fileFiltersButton = screen.getByRole('button', { name: 'More filters (1 active)' })
    fireEvent.keyDown(filename, { key: 'Escape' })
    expect(fileFiltersButton).toHaveAttribute('aria-expanded', 'false')
    expect(fileFiltersButton).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => {
      expect(vi.mocked(exportProductionTasksCsv).mock.lastCall?.[0]).toMatchObject({
        outputFilename: 'front.png',
        salesChannelCode: 'ETSY',
      })
    })
  })

  beforeEach(async () => {
    vi.clearAllMocks()
    queryClient.clear()
    await i18n.changeLanguage('en')
    vi.mocked(listProductionTasks).mockImplementation(async (params) => ({
      items: [],
      total: 120,
      page: params.page,
      limit: params.limit,
    }))
    vi.mocked(summarizeProductionTasks).mockResolvedValue({
      total: 120,
      blocked: 0,
      needScale: 0,
      qcPending: 0,
      ready: 0,
      scaleQueue: 0,
      qcQueue: 0,
    })
    vi.mocked(summarizeProductionQueueCounts).mockResolvedValue({
      total: 120,
      blocked: 0,
      needScale: 0,
      qcPending: 0,
      qcRejected: 0,
      ready: 0,
      sent: 0,
      cancelled: 0,
      scaleQueue: 0,
      qcQueue: 0,
      unassigned: 0,
      unclassified: 0,
    })
    vi.mocked(listScaleAssignees).mockResolvedValue({ items: [] })
    vi.mocked(listCsAssignees).mockResolvedValue({
      items: [
        {
          id: 'cs-user-1',
          fullName: 'CS Staff 1',
          employeeCode: 'CS01',
        },
      ],
    })
    vi.mocked(bulkAssignCsTasks).mockResolvedValue({ assigned: [], failed: [] })
  })

  it('defers offscreen details while keeping order headers available', async () => {
    keepTaskDetailsOffscreen()
    vi.mocked(getProductionTask).mockResolvedValue(blockedTask)
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [{ ...blockedTask, detailProjection: 'summary' }],
      total: 1,
      page: 1,
      limit: 50,
    })
    renderPage()
    expect(await screen.findByText('113-2183249-0763446')).toBeVisible()
    expect(listProductionTasks).toHaveBeenCalledWith(
      expect.objectContaining({ projection: 'table' }),
      expect.any(AbortSignal),
    )
    expect(getProductionTask).not.toHaveBeenCalled()
    expect(screen.queryByText('Task context')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'Show task details' }))
    expect(await screen.findByText('Task context')).toBeVisible()
    expect(getProductionTask).toHaveBeenCalledWith(
      blockedTask.id,
      expect.any(AbortSignal),
      'summary',
    )
  }, 15000)

  it('keeps the table available during a background refresh', async () => {
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [blockedTask],
      total: 1,
      page: 1,
      limit: 50,
    })
    const { container } = renderPage()
    await screen.findByText('113-2183249-0763446')
    let finish!: (value: Awaited<ReturnType<typeof listProductionTasks>>) => void
    vi.mocked(listProductionTasks).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    act(() => {
      void queryClient.invalidateQueries({ queryKey: ['production'] })
    })
    expect(await screen.findByText('Updating tasks…')).toBeVisible()
    expect(container.querySelector('.ant-table-wrapper .ant-spin-spinning')).toBeNull()
    expect(screen.getByText('113-2183249-0763446')).toBeVisible()
    await act(async () => finish({ items: [blockedTask], total: 1, page: 1, limit: 50 }))
    await waitFor(() => expect(screen.queryByText('Updating tasks…')).not.toBeInTheDocument())
  })

  it.each([true, false])(
    'shows manual file upload only for the assigned Designer (assigned=%s)',
    async (assigned) => {
      keepTaskDetailsOffscreen()
      const designer: CurrentAccount = {
        ...account,
        permissions: [],
        scopes: [
          {
            assignmentId: 'assignment',
            resourceId: null,
            scopeType: 'team',
            scopeId: 'team-design',
            roles: ['DESIGNER'],
            permissions: ['DESIGN:WORK', 'PRODUCTION:READ'],
          },
        ],
      }
      vi.mocked(listProductionTasks).mockResolvedValue({
        items: [
          {
            ...blockedTask,
            status: 'NEED_SCALE',
            blockers: [],
            assignedDesignUserId: assigned ? account.account.id : 'another-designer',
            fileChecks: [
              {
                id: 'psd-source',
                slotKey: 'PSD_TEMPLATE',
                slotLabel: null,
                required: true,
                sourceType: 'PSD_TEMPLATE',
                qcStatus: 'NOT_READY',
                inputAssetDownloadUrl: null,
                outputAssetDownloadUrl: null,
                outputStatus: 'MISSING',
                note: null,
              },
            ],
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      })
      renderPage('/portal/production/scale', designer)
      await screen.findByText('113-2183249-0763446', undefined, { timeout: 4000 })
      expect(screen.getByText('Nguyen Seller')).toBeInTheDocument()
      for (const key of [
        'common.channel',
        'portal.production.columns.seller',
        'portal.production.columns.scaleDifficulty',
      ]) {
        expect(screen.getByRole('columnheader', { name: String(i18n.t(key)) })).toBeVisible()
      }
      expect(screen.getByText('J2523')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Show task details' }))
      await screen.findByText('Task context', undefined, { timeout: 4000 })
      expect(screen.getByText('No output files yet')).toBeInTheDocument()
      const label = String(i18n.t('portal.production.addManualSlot'))
      if (assigned) expect(screen.getByText(label)).toBeInTheDocument()
      else expect(screen.queryByText(label)).not.toBeInTheDocument()
    },
    15000,
  )

  it('refreshes a cached queue summary that predates the Unassigned count', async () => {
    queryClient.setQueryData(
      [
        'production',
        'queue-summary',
        {
          search: undefined,
          salesChannelCode: undefined,
          scaleDifficultyLevel: undefined,
          designType: undefined,
        },
      ],
      { total: 401 },
    )
    vi.mocked(summarizeProductionQueueCounts).mockResolvedValue({ total: 401, unassigned: 17 })
    renderPage('/portal/production/scale')
    await waitFor(() => expect(summarizeProductionQueueCounts).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Unassigned/ })).toHaveTextContent('17'),
    )
  })

  it('uses one tab row with Unassigned and preserves the other queue counts', async () => {
    renderPage('/portal/production/scale')
    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenCalledWith(
        expect.objectContaining({ sort: 'urgency' }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.queryByRole('radio', { name: 'My tasks' })).not.toBeInTheDocument()
    expect(screen.queryByText('All tasks')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Unassigned/ }))
    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ unassigned: true, status: 'NEED_SCALE,QC_REJECTED', page: 1 }),
        expect.any(AbortSignal),
      ),
    )
    expect(summarizeProductionQueueCounts).not.toHaveBeenCalledWith(
      expect.objectContaining({ unassigned: true }),
      expect.any(AbortSignal),
    )
    fireEvent.click(screen.getByRole('button', { name: /Need scale/ }))
    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ unassigned: undefined, status: 'NEED_SCALE' }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('stretches every table layer across the available width', async () => {
    renderPage()

    await waitFor(() => expect(listProductionTasks).toHaveBeenCalled())

    const tables = document.querySelectorAll<HTMLTableElement>('.ant-table-container table')
    expect(tables.length).toBeGreaterThan(0)
    tables.forEach((table) =>
      expect(table.style.width === '100%' || table.style.minWidth === '100%').toBe(true),
    )
  })

  it('applies scale difficulty to both task rows and queue counts', async () => {
    renderPage('/portal/production/scale')
    fireEvent.click(screen.getByRole('button', { name: 'More filters' }))
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Scale difficulty' }))
    fireEvent.click(await screen.findByText('Hard'))
    await waitFor(() => {
      expect(listProductionTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({ scaleDifficultyLevel: 'HARD' }),
        expect.any(AbortSignal),
      )
      expect(summarizeProductionQueueCounts).toHaveBeenLastCalledWith(
        expect.objectContaining({ scaleDifficultyLevel: 'HARD' }),
        expect.any(AbortSignal),
      )
    })
  })

  it('filters by assignee for read-only users and applies the same filter to queue counts and CSV', async () => {
    const id = '660000000000000000101001'
    vi.mocked(listScaleAssignees).mockResolvedValue({
      items: [{ id, fullName: 'Design Employee', employeeCode: 'D01' }],
    })
    vi.mocked(exportProductionTasksCsv).mockImplementation(() => new Promise(() => {}))
    renderPage('/portal/production/scale?salesChannelCode=ETSY')

    const picker = screen.getByRole('combobox', { name: 'Filter by assignee' })
    fireEvent.mouseDown(picker)
    fireEvent.click(await screen.findByText('Design Employee · D01'))
    await waitFor(() => {
      const filters = expect.objectContaining({
        assignedDesignUserId: id,
        salesChannelCode: 'ETSY',
      })
      expect(listProductionTasks).toHaveBeenLastCalledWith(filters, expect.any(AbortSignal))
      expect(summarizeProductionQueueCounts).toHaveBeenLastCalledWith(
        filters,
        expect.any(AbortSignal),
      )
    })
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() =>
      expect(vi.mocked(exportProductionTasksCsv).mock.lastCall?.[0]).toMatchObject({
        assignedDesignUserId: id,
      }),
    )
    expect(assignProductionTask).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^Unassigned/ }))
    await waitFor(() => {
      const query = vi.mocked(listProductionTasks).mock.lastCall?.[0]
      expect(query?.unassigned).toBe(true)
      expect(query).not.toHaveProperty('assignedDesignUserId')
    })
    expect(picker).toBeDisabled()
  }, 12000)

  it('loads the workbench with a single queue summary request', async () => {
    vi.mocked(summarizeProductionQueueCounts).mockResolvedValue({ total: 24, blocked: 7 })
    renderPage()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^All/ })).toHaveTextContent('24'),
    )
    expect(summarizeProductionQueueCounts).toHaveBeenCalledTimes(1)
    expect(summarizeProductionTasks).not.toHaveBeenCalled()
    expect(listProductionTasks).toHaveBeenCalledTimes(1)
    expect(summarizeProductionQueueCounts).toHaveBeenCalledWith(
      expect.objectContaining({
        search: undefined,
      }),
      expect.any(AbortSignal),
    )
  })

  it('uses the general summary when the queue summary fails without cached counts', async () => {
    vi.mocked(summarizeProductionQueueCounts).mockRejectedValueOnce(
      new Error('Queue summary failed'),
    )
    renderPage()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^All/ })).toHaveTextContent('120'),
    )
    expect(summarizeProductionTasks).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Production tasks are unavailable')).not.toBeInTheDocument()
  })

  it('shows the workbench error when both summaries fail', async () => {
    vi.mocked(summarizeProductionQueueCounts).mockRejectedValueOnce(
      new Error('Queue summary failed'),
    )
    vi.mocked(summarizeProductionTasks).mockRejectedValueOnce(new Error('General summary failed'))
    renderPage()

    expect(await screen.findByText('Production tasks are unavailable')).toBeVisible()
  })

  it('loads scale assignees for a Scale Leader without production write access', async () => {
    renderPage('/portal/production/scale', scaleLeaderAccount)
    expect(screen.queryByLabelText('Assign designer')).not.toBeInTheDocument()

    await waitFor(() => expect(listScaleAssignees).toHaveBeenCalledWith({ limit: 100 }))
  })

  it.each([
    [1, 1, 0],
    [2, 2, 0],
    [2, 1, 1],
    [2, 1, 2],
  ])(
    'assigns %i eligible Scale tasks from %i order rows with %i failures',
    async (count, orderCount, failures) => {
      keepTaskDetailsOffscreen()
      const tasks = Array.from({ length: count }, (_, index) => ({
        ...blockedTask,
        id: `production-task-${index + 1}`,
        status: 'NEED_SCALE' as const,
        blockers: [],
        orderItem: { externalOrderId: `113-2183249-076344${index % orderCount}` },
      }))
      vi.mocked(listProductionTasks).mockResolvedValue({
        items: [...tasks, { ...tasks[0], id: 'pending-qc', status: 'QC_PENDING' }],
        total: count + 1,
        page: 1,
        limit: 10,
      })
      vi.mocked(listScaleAssignees).mockResolvedValue({
        items: [{ id: 'designer-1', fullName: 'Design Employee', employeeCode: 'D01' }],
      })
      vi.mocked(assignProductionTask).mockResolvedValue({
        ...blockedTask,
        assignedDesignUserId: 'designer-1',
      })
      vi.mocked(bulkAssignProductionTasks).mockResolvedValue({
        assigned: tasks.slice(failures),
        failed: tasks
          .slice(0, failures)
          .map((task) => ({ taskId: task.id, code: 'CONFLICT', message: 'Task changed' })),
      })
      renderPage('/portal/production/scale', scaleManagerAccount)
      await screen.findByText('113-2183249-0763440', undefined, { timeout: 4000 })
      expect(screen.queryByText('Assign 0 tasks')).not.toBeInTheDocument()
      const assignTrigger = screen.getByRole('button', { name: 'Assign designer' })
      fireEvent.click(assignTrigger)
      const picker = await screen.findByLabelText('Select Scale assignee')
      const assignButton = screen.getByText('Assign 0 tasks').closest('button')
      expect(assignButton).toBeDisabled()
      fireEvent.mouseDown(picker)
      fireEvent.click(
        await screen.findByText('Design Employee · D01', undefined, { timeout: 4000 }),
      )
      fireEvent.click(assignTrigger)
      fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }))
      expect(assignTrigger).toHaveAccessibleName(`Assign designer (${count} selected)`)
      fireEvent.click(assignTrigger)
      fireEvent.click(screen.getByText(count === 1 ? 'Assign 1 task' : `Assign ${count} tasks`))
      if (count === 1) {
        await waitFor(() =>
          expect(assignProductionTask).toHaveBeenCalledWith('production-task-1', 'designer-1'),
        )
      } else {
        await waitFor(() =>
          expect(bulkAssignProductionTasks).toHaveBeenCalledWith(
            tasks.map((task) => task.id),
            'designer-1',
          ),
        )
      }
      const feedback = failures
        ? `Assigned ${count - failures}, failed ${failures}`
        : 'Assignment completed'
      await waitFor(() => expect(screen.getByText(feedback)).toBeVisible())
      if (failures) {
        expect(screen.getByText('Task changed')).toBeVisible()
        expect(screen.queryByText('Assignment completed')).not.toBeInTheDocument()
      }
      expect(bulkAssignCsTasks).not.toHaveBeenCalled()
    },
    15000,
  )

  it('keeps matching order codes separate by shop and clears selection after paging', async () => {
    keepTaskDetailsOffscreen()
    const tasks = ['shop-a', 'shop-b'].map((shopId) => ({
      ...blockedTask,
      id: shopId,
      shopId,
      status: 'NEED_SCALE' as const,
      blockers: [],
    }))
    vi.mocked(listProductionTasks).mockImplementation(async ({ page, limit }) => ({
      items:
        page === 1
          ? tasks
          : [{ ...tasks[0], id: 'next', orderItem: { externalOrderId: 'next-order' } }],
      total: 11,
      page,
      limit,
    }))
    renderPage('/portal/production/scale', scaleManagerAccount)
    expect(await screen.findAllByText('113-2183249-0763446')).toHaveLength(2)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }))
    const assignTrigger = screen.getByLabelText('Assign designer (2 selected)')
    expect(assignTrigger).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
    expect(await screen.findByText('next-order')).toBeVisible()
    expect(assignTrigger).toHaveAccessibleName('Assign designer')
  }, 15000)

  it('allows a team design reviewer to select tasks from the team queue', async () => {
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [{ ...blockedTask, status: 'NEED_SCALE', blockers: [], shopId: 'other-shop' }],
      total: 1,
      page: 1,
      limit: 10,
    })
    renderPage('/portal/production/scale', {
      ...account,
      scopes: [
        {
          assignmentId: 'assignment',
          resourceId: 'design-team',
          roles: ['DESIGN_LEADER'],
          scopeType: 'team',
          scopeId: 'design-team',
          permissions: ['DESIGN:REVIEW'],
        },
      ],
    })
    await screen.findByText('113-2183249-0763446', {}, { timeout: 5000 })
    await waitFor(() => {
      const checkboxes = screen.getAllByRole('checkbox')
      expect(checkboxes).toHaveLength(2)
      checkboxes.forEach((checkbox) => expect(checkbox).toBeEnabled())
    })
  })

  it('excludes shops with CS-only assignment access from Designer selection', async () => {
    keepTaskDetailsOffscreen()
    const items = ['shop-a', 'shop-b'].map((shopId) => ({ ...blockedTask, shopId, id: shopId }))
    vi.mocked(listProductionTasks).mockResolvedValue({ items, total: 2, page: 1, limit: 10 })
    renderPage('/portal/production/scale', {
      ...account,
      scopes: items.map(({ shopId }, index) => ({
        assignmentId: shopId,
        resourceId: null,
        roles: [],
        scopeType: 'shop',
        scopeId: shopId,
        permissions: [index ? 'PRODUCTION:SCALE_ASSIGN' : 'PRODUCTION:WRITE'],
      })),
    })
    expect(await screen.findAllByText('113-2183249-0763446')).toHaveLength(2)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }))
    expect(screen.getByLabelText('Assign designer (1 selected)')).toBeVisible()
  })

  it('recognizes a backend forbidden response for stale-workbench recovery', () => {
    expect(isForbiddenProductionError({ response: { status: 403 } })).toBe(true)
    expect(isForbiddenProductionError(new Error('Forbidden'))).toBe(false)
  })

  it.each([
    { permissions: ['DESIGN:REVIEW'], workerId: 'other', canReview: false },
    { permissions: ['PRODUCTION:QC_REVIEW'], workerId: 'other', canReview: true },
    { permissions: ['PRODUCTION:QC_REVIEW'], workerId: 'production-reader', canReview: true },
    { permissions: ['PRODUCTION:WRITE'], workerId: 'production-reader', canReview: true },
  ])(
    'shows QC actions according to review permission: $permissions / $workerId',
    async ({ permissions, workerId, canReview }) => {
      vi.mocked(listProductionTasks).mockResolvedValue({
        items: [
          {
            ...blockedTask,
            status: 'QC_PENDING',
            qcStatus: 'PENDING',
            blockers: [],
            fileChecks: [
              {
                id: 'front',
                slotKey: 'FRONT',
                slotLabel: 'Front',
                required: true,
                inputAssetDownloadUrl: null,
                outputAssetDownloadUrl: 'https://assets.example.test/output.png',
                outputAssetId: 'output',
                outputWorkerId: workerId,
                outputStatus: 'UPLOADED',
                qcStatus: 'PENDING',
                note: null,
              },
            ],
          },
        ],
        total: 1,
        page: 1,
        limit: 10,
      })
      renderPage('/portal/production/qc', {
        ...account,
        scopes: [
          {
            assignmentId: 'design-leader',
            resourceId: 'design-team',
            roles: ['DESIGN_LEADER'],
            scopeType: 'team',
            scopeId: 'design-team',
            permissions,
          },
        ],
      })
      await screen.findByText('113-2183249-0763446')
      expect(Boolean(screen.queryByText('Pass slot')?.closest('button'))).toBe(canReview)
    },
  )

  it('does not render metric cards and shows dedicated queue filter tabs', async () => {
    renderPage()

    await waitFor(() => expect(summarizeProductionQueueCounts).toHaveBeenCalled())

    expect(document.querySelector('[class*="metrics"]')).toBeNull()
    expect(await screen.findByRole('button', { name: /All/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Scale queue/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /QC queue/ })).toBeInTheDocument()
  })

  it('changes only the data when the Blocked tab is clicked from the Scale route', async () => {
    renderPage('/portal/production/scale', scaleManagerAccount)

    fireEvent.click(await screen.findByRole('button', { name: /Blocked/ }))

    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
        '/portal/production/scale?queue=blocked',
      ),
    )
    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          psdReadyOnly: false,
          status: 'BLOCKED',
          view: 'SCALE',
        }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.getByRole('button', { name: /Recheck PSD-blocked tasks/ })).toBeVisible()
  })

  it('keeps normal task rows in the document flow', async () => {
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [blockedTask],
      total: 1,
      page: 1,
      limit: 10,
    })
    renderPage()

    const row = (await screen.findByText('113-2183249-0763446')).closest('tr')
    expect(row?.className).not.toMatch(/stickyOrderRow/)
  })

  it('keeps the task table scrollable within the viewport when exactly one task is expanded', async () => {
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [blockedTask],
      total: 1,
      page: 1,
      limit: 10,
    })
    renderPage()

    await screen.findByText('113-2183249-0763446')
    const table = document.querySelector('.ant-table-container table')

    if (!table) throw new Error('Production task table is required')

    expect(table.closest('[class*="dataTableFillViewport"]')).not.toBeNull()
  })

  it('keeps every visible task detail expanded', async () => {
    vi.mocked(getProductionTask).mockImplementation(async (id) => ({ ...blockedTask, id }))
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [
        { ...blockedTask, id: 'production-task-1', detailProjection: 'summary' },
        {
          ...blockedTask,
          id: 'production-task-2',
          detailProjection: 'summary',
          orderItem: { externalOrderId: '113-2183249-0763447' },
        },
      ],
      total: 2,
      page: 1,
      limit: 10,
    })
    renderPage()

    await waitFor(() => expect(screen.getAllByText('Task context')).toHaveLength(2))
    expect(getProductionTask).toHaveBeenCalledTimes(2)
  })

  it('shows the CS note in the required slots panel', async () => {
    vi.mocked(listProductionTasks).mockResolvedValue({
      items: [
        {
          ...blockedTask,
          csNote: 'Use the customer-provided artwork.',
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
    })
    renderPage('/portal/production/blocked')

    const csNote = await screen.findByText('Use the customer-provided artwork.')
    const requiredSlotsPanel = csNote.closest('[class*="outputSection"]')
    const requiredSlotsContent = requiredSlotsPanel?.querySelector(
      '[class*="requiredSlotsContent"]',
    )

    expect(requiredSlotsPanel).toHaveTextContent('CS note')
    expect(requiredSlotsPanel).toHaveTextContent('Required slots')
    expect(requiredSlotsContent).toHaveTextContent('Required slots')
    expect(requiredSlotsContent).not.toContainElement(csNote)
    expect(csNote.closest('[class*="taskMeta"]')).toBeNull()
  })

  it('restores the selected queue tab from the URL after reload', async () => {
    const firstLoad = renderPage()

    fireEvent.click(await findBlockedQueueTab())
    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
        '/portal/production?queue=blocked',
      ),
    )

    firstLoad.unmount()
    renderPage('/portal/production?queue=blocked')

    expect(await findBlockedQueueTab()).toHaveClass('ant-btn-primary')
  })

  it('uses the sales channel from the URL for production queue requests', async () => {
    renderPage('/portal/production?queue=qc&salesChannelCode=etsy')

    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenCalledWith(
        expect.objectContaining({ salesChannelCode: 'ETSY', view: 'QC', designType: undefined }),
        expect.any(AbortSignal),
      ),
    )
    expect(summarizeProductionQueueCounts).toHaveBeenCalledWith(
      expect.objectContaining({ salesChannelCode: 'ETSY' }),
      expect.any(AbortSignal),
    )
  })

  it('renders a dedicated queue route with specialized scale tabs without toolbar channel filter', async () => {
    renderPage('/portal/production/scale?salesChannelCode=etsy')

    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenCalledWith(
        expect.objectContaining({ salesChannelCode: 'ETSY', view: 'SCALE' }),
        expect.any(AbortSignal),
      ),
    )
    expect(screen.getByRole('button', { name: /All/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Need scale/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /QC rejected/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /QC pending/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Completed/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Blocked/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Amazon' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Unclassified/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancelled/ })).not.toBeInTheDocument()
  })

  it('supports viewing completed and historical tasks from the scale queue route', async () => {
    renderPage('/portal/production/scale', scaleManagerAccount)

    fireEvent.click(await screen.findByRole('button', { name: /Completed/ }))

    await waitFor(() =>
      expect(screen.getByRole('status', { name: 'Current location' })).toHaveTextContent(
        '/portal/production/scale?queue=sent',
      ),
    )
    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          status: 'READY_TO_SEND_VENDOR,SENT_TO_VENDOR',
          psdReadyOnly: false,
          view: 'SCALE',
        }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('reloads server data when the shared page-size control changes', async () => {
    renderPage()

    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 10, page: 1, view: undefined }),
        expect.any(AbortSignal),
      ),
    )

    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Rows per page' }))
    fireEvent.click((await screen.findAllByText('100')).at(-1)!)

    await waitFor(() =>
      expect(listProductionTasks).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 100, page: 1, view: undefined }),
        expect.any(AbortSignal),
      ),
    )
  })

  it('pages through matching tasks even when the table groups them by order', async () => {
    keepTaskDetailsOffscreen()
    const firstOrderId = '113-2183249-0763446'
    const secondOrderId = '113-2183249-0763447'
    const matchingOrders = [firstOrderId, secondOrderId].map((externalOrderId, orderIndex) =>
      Array.from({ length: orderIndex === 0 ? 10 : 2 }, (_, itemIndex) => ({
        ...blockedTask,
        id: `task-${orderIndex}-${itemIndex}`,
        orderItem: { externalOrderId },
      })),
    )
    vi.mocked(listProductionTasks).mockImplementation(async ({ search, page, limit }) => ({
      items: search === '2183249' ? (matchingOrders[page - 1] ?? []) : [],
      total: search === '2183249' ? 12 : 0,
      page,
      limit,
    }))
    vi.mocked(summarizeProductionQueueCounts).mockImplementation(async ({ search }) => ({
      total: search === '2183249' ? 2 : 0,
    }))
    renderPage()

    fireEvent.change(screen.getByPlaceholderText(String(i18n.t('portal.production.search'))), {
      target: { value: '2183249' },
    })
    expect(await screen.findByText(firstOrderId, undefined, { timeout: 4000 })).toBeVisible()
    const lastPage = screen.getByRole('button', { name: 'Last page' })
    expect(lastPage).toBeEnabled()
    expect(screen.getByText('Showing 1 to 10 of 12 tasks')).toBeVisible()
    expect(await screen.findByRole('button', { name: /^All\s*2$/ })).toBeVisible()
    expect(summarizeProductionTasks).not.toHaveBeenCalled()

    fireEvent.click(lastPage)
    expect(await screen.findByText(secondOrderId, undefined, { timeout: 4000 })).toBeVisible()
    expect(screen.getByText('Showing 11 to 12 of 12 tasks')).toBeVisible()
    expect(screen.getByRole('button', { name: /^All\s*2$/ })).toBeVisible()
    expect(lastPage).toBeDisabled()
  }, 12_000)

  it('aborts a pending search when a newer search starts', async () => {
    vi.mocked(listProductionTasks).mockImplementation(async ({ search, page, limit }) => {
      if (search === 'older') return new Promise(() => {})
      const items = search === 'newer' ? [blockedTask] : []
      return { items, total: items.length, page, limit }
    })
    renderPage()
    const search = screen.getByPlaceholderText(String(i18n.t('portal.production.search')))

    fireEvent.change(search, { target: { value: 'older' } })
    await waitFor(() =>
      expect(vi.mocked(listProductionTasks).mock.lastCall?.[0].search).toBe('older'),
    )
    const signal = vi.mocked(listProductionTasks).mock.lastCall?.[1]

    fireEvent.change(search, { target: { value: 'newer' } })
    expect(await screen.findByText('113-2183249-0763446')).toBeVisible()
    expect(signal?.aborted).toBe(true)
  })

  it('keeps Designer assignment without CS toolbar controls', async () => {
    renderPage('/portal/production/scale', scaleManagerAccount)
    fireEvent.click(await screen.findByRole('button', { name: 'Assign designer' }))
    expect(
      await screen.findByRole('combobox', { name: 'Select Scale assignee' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Filter by CS' })).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Select CS assignee' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /CS/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Required slots' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Blockers' })).not.toBeInTheDocument()
    expect(listCsAssignees).not.toHaveBeenCalled()
    await waitFor(() => expect(listProductionTasks).toHaveBeenCalled())
    const query = vi.mocked(listProductionTasks).mock.calls.at(-1)?.[0]
    expect(query).not.toHaveProperty('csUnassigned')
    expect(query).not.toHaveProperty('csAssigneeId')
  })
})
