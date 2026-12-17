import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useActivityStore } from '@/shared/activity/activityStore'

describe('useActivityStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useActivityStore.getState().resetAll()
  })

  afterEach(() => {
    useActivityStore.getState().resetAll()
    vi.useRealTimers()
  })

  it('starts, updates, and auto-dismisses completed tasks after 5 seconds', () => {
    const id = useActivityStore.getState().startTask({
      kind: 'export',
      title: 'Export Orders CSV',
      percent: null,
      detail: 'Preparing...',
    })

    expect(useActivityStore.getState().tasks).toHaveLength(1)
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      id,
      kind: 'export',
      title: 'Export Orders CSV',
      status: 'running',
      percent: null,
    })

    useActivityStore.getState().updateTask(id, { percent: 55, detail: '55%' })
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      percent: 55,
      detail: '55%',
    })

    useActivityStore.getState().completeTask(id, 'Downloaded (120 KB)')
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      status: 'done',
      percent: 100,
      detail: 'Downloaded (120 KB)',
    })

    vi.advanceTimersByTime(4_999)
    expect(useActivityStore.getState().tasks).toHaveLength(1)

    vi.advanceTimersByTime(1)
    expect(useActivityStore.getState().tasks).toHaveLength(0)
  })

  it('keeps failed tasks sticky, expands tray, and stores retry handler', () => {
    const onRetry = vi.fn()
    useActivityStore.getState().setCollapsed(true)
    const id = useActivityStore.getState().startTask({
      kind: 'import',
      title: 'Import Orders',
    })
    useActivityStore.getState().setCollapsed(true)

    useActivityStore.getState().failTask(id, 'Network timeout', onRetry)

    expect(useActivityStore.getState().collapsed).toBe(false)
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      status: 'error',
      detail: 'Network timeout',
      onRetry,
    })

    vi.advanceTimersByTime(60_000)
    expect(useActivityStore.getState().tasks).toHaveLength(1)
  })

  it('clears only completed and failed tasks while keeping running tasks', () => {
    const runningId = useActivityStore.getState().startTask({ kind: 'batch', title: 'Batch A' })
    const doneId = useActivityStore.getState().startTask({ kind: 'export', title: 'Export B' })
    const errorId = useActivityStore.getState().startTask({ kind: 'import', title: 'Import C' })

    useActivityStore.getState().completeTask(doneId, 'Done')
    useActivityStore.getState().failTask(errorId, 'Failed')

    useActivityStore.getState().clearCompleted()

    expect(useActivityStore.getState().tasks.map((task) => task.id)).toEqual([runningId])
  })

  it('deduplicates tasks by stable id and cancels pending auto-dismiss on restart', () => {
    useActivityStore.getState().startTask({ id: 'job-1', kind: 'batch', title: 'Job 1' })
    useActivityStore.getState().completeTask('job-1', 'Done')
    useActivityStore.getState().startTask({ id: 'job-1', kind: 'batch', title: 'Job 1 Restarted' })

    vi.advanceTimersByTime(10_000)
    expect(useActivityStore.getState().tasks).toHaveLength(1)
    expect(useActivityStore.getState().tasks[0]).toMatchObject({
      id: 'job-1',
      title: 'Job 1 Restarted',
      status: 'running',
    })
  })
})
