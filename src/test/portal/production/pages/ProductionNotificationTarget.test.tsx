import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/providers/AppProviders'
import { ProductionWorkbenchPage } from '@/features/portal/production/pages/ProductionWorkbenchPage'
import {
  getProductionTask,
  listProductionTasks,
  summarizeProductionQueueCounts,
  uploadManualScaledOutput,
  type ManualScaledOutput,
  type ProductionTask,
} from '@/features/portal/production/api/productionApi'
import { queryClient } from '@/shared/query/queryClient'

vi.mock('react-router-dom', async (original) => ({
  ...(await original<typeof import('react-router-dom')>()),
  useRouteLoaderData: () => undefined,
}))
vi.mock('@/features/portal/production/api/productionApi', async (original) => ({
  ...(await original<typeof import('@/features/portal/production/api/productionApi')>()),
  getProductionTask: vi.fn(),
  listProductionTasks: vi.fn(),
  listScaleAssignees: vi.fn().mockResolvedValue({ items: [] }),
  summarizeProductionQueueCounts: vi.fn().mockResolvedValue({}),
  summarizeProductionTasks: vi.fn().mockResolvedValue({}),
  uploadManualScaledOutput: vi.fn(),
}))
vi.mock('@/features/portal/production/pages/ProductionWorkbenchExpandedRow', () => ({
  ProductionWorkbenchExpandedRow: ({
    task,
    onOpenManualSlotUpload,
  }: {
    task: ProductionTask
    onOpenManualSlotUpload: (taskId: string, existingSlotKeys: string[]) => void
  }) => (
    <button onClick={() => onOpenManualSlotUpload(task.id, [])}>Open upload for {task.id}</button>
  ),
}))

const file = new File(['output'], 'front.png', { type: 'image/png' })

vi.mock('@/features/portal/production/pages/ManualSlotUploadModal', () => ({
  ManualSlotUploadModal: ({ onSubmit }: { onSubmit: (input: ManualScaledOutput) => void }) => (
    <button onClick={() => onSubmit({ file, slotKey: 'FRONT' })}>Submit upload</button>
  ),
}))

afterEach(cleanup)
it('reloads both views of the notification task after upload without refetching other task details', async () => {
  queryClient.clear()
  const tasks: Awaited<ReturnType<typeof listProductionTasks>>['items'] = [
    'task-1',
    'task-2',
    'task-3',
  ].map((id) => ({
    id,
    status: 'NEED_SCALE',
    qcStatus: 'NOT_READY',
    assignedDesignUserId: null,
    shop: undefined,
    qcPreviewFileChecks: undefined,
    updatedAt: '2026-12-12T10:00:00Z',
  }))
  vi.mocked(getProductionTask).mockImplementation(
    async (id) => tasks.find((task) => task.id === id)!,
  )
  vi.mocked(uploadManualScaledOutput).mockResolvedValue(tasks[0])
  vi.mocked(listProductionTasks).mockResolvedValue({
    items: tasks.map((task) => ({ ...task, detailProjection: 'summary' })),
    total: tasks.length,
    page: 1,
    limit: 20,
  })
  render(
    <MemoryRouter initialEntries={['/portal/production?resourceId=task-1']}>
      <AppProviders>
        <ProductionWorkbenchPage
          account={{
            account: { id: 'reader', email: 'reader@example.com', mustChangePassword: false },
            roles: [],
            scopes: [],
            permissions: ['PRODUCTION:READ', 'PRODUCTION:WRITE'],
            profileSetupRequired: false,
          }}
        />
      </AppProviders>
    </MemoryRouter>,
  )
  const dialog = await screen.findByRole('dialog')
  const openUpload = await within(dialog).findByRole('button', { name: 'Open upload for task-1' })
  await screen.findByText('Open upload for task-2')
  await screen.findByText('Open upload for task-3')
  expect(getProductionTask).toHaveBeenCalledTimes(4)

  vi.mocked(getProductionTask).mockClear()
  fireEvent.click(openUpload)
  fireEvent.click(await screen.findByRole('button', { name: 'Submit upload' }))

  await waitFor(() => expect(summarizeProductionQueueCounts).toHaveBeenCalledTimes(2))
  expect(uploadManualScaledOutput).toHaveBeenCalledExactlyOnceWith('task-1', {
    file,
    slotKey: 'FRONT',
  })
  expect(listProductionTasks).toHaveBeenCalledTimes(2)
  expect(getProductionTask).toHaveBeenCalledTimes(2)
  expect(getProductionTask).toHaveBeenCalledWith('task-1', expect.any(AbortSignal))
  expect(getProductionTask).toHaveBeenCalledWith('task-1', expect.any(AbortSignal), 'summary')
})
