import { create } from 'zustand'

export type ActivityKind = 'export' | 'import' | 'batch'
export type ActivityStatus = 'running' | 'done' | 'error'

export interface ActivityTask {
  readonly id: string
  readonly kind: ActivityKind
  readonly title: string
  readonly status: ActivityStatus
  readonly percent: number | null
  readonly detail?: string
  readonly loadedBytes?: number
  readonly routeTo?: string
  readonly routeLabel?: string
  readonly onRetry?: () => void
  readonly dismissible?: boolean
  readonly updatedAt: number
}

export interface StartActivityInput {
  readonly id?: string
  readonly kind: ActivityKind
  readonly title: string
  readonly percent?: number | null
  readonly detail?: string
  readonly loadedBytes?: number
  readonly routeTo?: string
  readonly routeLabel?: string
  readonly dismissible?: boolean
}

export type ActivityTaskPatch = Partial<
  Pick<
    ActivityTask,
    | 'title'
    | 'status'
    | 'percent'
    | 'detail'
    | 'loadedBytes'
    | 'routeTo'
    | 'routeLabel'
    | 'onRetry'
    | 'dismissible'
  >
>

const AUTO_DISMISS_MS = 5_000
const dismissTimers = new Map<string, ReturnType<typeof setTimeout>>()
const taskCleanupCallbacks = new Map<string, () => void>()
let sequence = 0

export function registerTaskCleanup(id: string, cleanup: () => void) {
  taskCleanupCallbacks.get(id)?.()
  taskCleanupCallbacks.set(id, cleanup)
}

export function clearTaskCleanup(id: string) {
  const cleanup = taskCleanupCallbacks.get(id)
  if (cleanup) {
    taskCleanupCallbacks.delete(id)
    cleanup()
  }
}

function clearDismissTimer(id: string) {
  const timer = dismissTimers.get(id)
  if (timer) {
    clearTimeout(timer)
    dismissTimers.delete(id)
  }
}

function createTaskId(kind: ActivityKind) {
  sequence += 1
  return `${kind}-${Date.now()}-${sequence}`
}

interface ActivityStoreState {
  readonly tasks: readonly ActivityTask[]
  readonly collapsed: boolean
  readonly startTask: (input: StartActivityInput) => string
  readonly updateTask: (id: string, patch: ActivityTaskPatch) => void
  readonly completeTask: (id: string, detail?: string, autoDismissMs?: number) => void
  readonly failTask: (id: string, detail: string, onRetry?: () => void) => void
  readonly dismissTask: (id: string) => void
  readonly clearCompleted: () => void
  readonly setCollapsed: (collapsed: boolean) => void
  readonly resetAll: () => void
}

export const useActivityStore = create<ActivityStoreState>((set, get) => ({
  tasks: [],
  collapsed: false,

  startTask: (input) => {
    const id = input.id ?? createTaskId(input.kind)
    clearDismissTimer(id)
    const now = Date.now()
    const nextTask: ActivityTask = {
      id,
      kind: input.kind,
      title: input.title,
      status: 'running',
      percent: input.percent ?? null,
      detail: input.detail,
      loadedBytes: input.loadedBytes,
      routeTo: input.routeTo,
      routeLabel: input.routeLabel,
      onRetry: undefined,
      dismissible: input.dismissible,
      updatedAt: now,
    }

    set((state) => {
      const exists = state.tasks.some((task) => task.id === id)
      return {
        collapsed: false,
        tasks: exists
          ? state.tasks.map((task) => (task.id === id ? { ...task, ...nextTask } : task))
          : [nextTask, ...state.tasks],
      }
    })
    return id
  },

  updateTask: (id, patch) => {
    const now = Date.now()
    set((state) => {
      if (!state.tasks.some((task) => task.id === id)) return state
      return {
        tasks: state.tasks.map((task) =>
          task.id === id ? { ...task, ...patch, updatedAt: now } : task,
        ),
      }
    })
  },

  completeTask: (id, detail, autoDismissMs = AUTO_DISMISS_MS) => {
    clearDismissTimer(id)
    clearTaskCleanup(id)
    const now = Date.now()
    set((state) => ({
      tasks: state.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              status: 'done',
              percent: 100,
              detail: detail ?? task.detail,
              onRetry: undefined,
              updatedAt: now,
            }
          : task,
      ),
    }))
    if (autoDismissMs > 0) {
      dismissTimers.set(
        id,
        setTimeout(() => {
          dismissTimers.delete(id)
          get().dismissTask(id)
        }, autoDismissMs),
      )
    }
  },

  failTask: (id, detail, onRetry) => {
    clearDismissTimer(id)
    clearTaskCleanup(id)
    const now = Date.now()
    set((state) => ({
      collapsed: false,
      tasks: state.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              status: 'error',
              detail,
              onRetry,
              updatedAt: now,
            }
          : task,
      ),
    }))
  },

  dismissTask: (id) => {
    clearDismissTimer(id)
    clearTaskCleanup(id)
    set((state) => ({
      tasks: state.tasks.filter((task) => task.id !== id),
    }))
  },

  clearCompleted: () => {
    const { tasks } = get()
    for (const task of tasks) {
      if (task.status !== 'running') clearDismissTimer(task.id)
    }
    set((state) => ({
      tasks: state.tasks.filter((task) => task.status === 'running'),
    }))
  },

  setCollapsed: (collapsed) => set({ collapsed }),

  resetAll: () => {
    for (const timer of dismissTimers.values()) clearTimeout(timer)
    dismissTimers.clear()
    for (const cleanup of taskCleanupCallbacks.values()) cleanup()
    taskCleanupCallbacks.clear()
    set({ tasks: [], collapsed: false })
  },
}))
