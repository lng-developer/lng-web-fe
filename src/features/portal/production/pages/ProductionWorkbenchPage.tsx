import { emptyTableFeedback } from '@/shared/ui/useBatchSearch'
import { useProductionTaskAccess } from '../useProductionTaskAccess'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { type Key, useCallback, useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams, useRouteLoaderData, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Button, Spin } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import {
  canUseScopedPermission,
  hasScopedPermission,
  useActionAccess,
} from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  DeferredContent,
  FeedbackAlert,
  type DateRangeValue,
  UiButtonTabs,
  UiTabs,
  useDebouncedValue,
  useBatchSearch,
  useFeedbackToast,
  useResourceSelection,
} from '@/shared/ui'

import {
  assignProductionTask,
  bulkAssignProductionTasks,
  claimProductionTask,
  deleteFileCheck,
  exportProductionQcTasks,
  exportProductionTasksCsv,
  type FileCheck,
  type FileDecision,
  getProductionTask,
  listScaleAssignees,
  type ProductionFileFilters,
  type ProductionStatus,
  type ProductionTask,
  type QcStatus,
  recheckPsdBlockedTasks,
  submitProductionQc,
  submitScaleForQc,
  updateDesignNote,
  uploadManualScaledOutput,
  uploadScaledOutput,
  type ManualScaledOutput,
} from '../api/productionApi'
import { productionKeys } from '../api/productionKeys'
import {
  InspectState,
  ManualSlotUploadState,
  ProductionWorkbenchActionModals,
} from '../components/ProductionWorkbenchActionModals'
import {
  type ProductionTab,
  useProductionTableColumns,
  type ViewMode,
} from '../components/ProductionWorkbenchColumns'
import { ProductionGroupedOrderRow } from '../components/ProductionGroupedOrderRow'
import {
  useProductionQueueCountsQuery,
  useProductionSummaryQuery,
  useProductionTasksQuery,
} from '../hooks'
import { useProductionQueueSummary } from '../hooks/useProductionQueueSummary'
import { inspectionReference } from './inspectionReference'
import { ProductionWorkbenchFilterBar } from './ProductionWorkbenchFilterBar'
import { isForbiddenProductionError } from './productionAuthorization'
import {
  formatProductionError,
  formatSlotLabel,
  validateScaledOutputFile,
} from '../utils/productionFeedback'
import styles from './ProductionWorkbenchPage.module.scss'

const PAGE_SIZE = DEFAULT_PAGE_SIZE
const PRODUCTION_TABS = [
  'all',
  'scale',
  'need_scale',
  'unassigned',
  'qc_rejected',
  'unclassified',
  'qc_pending',
  'qc',
  'ready',
  'sent',
  'blocked',
  'cancelled',
] as const
const SCALE_TABS: readonly ProductionTab[] = [
  'all',
  'need_scale',
  'unassigned',
  'qc_rejected',
  'unclassified',
  'qc_pending',
  'ready',
  'sent',
  'blocked',
  'cancelled',
]
const QC_TABS: readonly ProductionTab[] = [
  'all',
  'qc',
  'ready',
  'qc_rejected',
  'sent',
  'blocked',
  'cancelled',
]
const SALES_CHANNEL_BY_QUERY: Record<string, 'AMAZON' | 'ETSY'> = {
  amazon: 'AMAZON',
  etsy: 'ETSY',
}

function permissions(account?: CurrentAccount) {
  return new Set(
    account
      ? [...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)]
      : [],
  )
}

function downloadProductionExport(data: unknown, filename: string) {
  const url = URL.createObjectURL(data as Blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function ProductionWorkbenchPage({
  account: accountProp,
  dedicatedTab: dedicatedTabProp,
  designType: designTypeProp,
}: {
  readonly account?: CurrentAccount
  readonly dedicatedTab?: ProductionTab
  readonly designType?: 'CUSTOM_IMAGE' | 'NORMAL' | 'UNCLASSIFIED'
}) {
  const { t } = useTranslation()
  const loadedAccount = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const account = accountProp ?? loadedAccount
  const allowed = useMemo(() => permissions(account), [account])
  const currentAccountId = account?.account.id
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const [targetId, selectTarget] = useResourceSelection()
  const target = useQuery({
    queryKey: productionKeys.detail(targetId || ''),
    queryFn: ({ signal }) => getProductionTask(targetId!, signal),
    enabled: Boolean(targetId),
    retry: false,
  })
  const [searchParams, setSearchParams] = useSearchParams()
  const { queue: routeQueue } = useParams()
  const requestedTab = searchParams.get('queue') as ProductionTab | null
  const viewMode: ViewMode =
    dedicatedTabProp === 'scale' || routeQueue === 'scale'
      ? 'scale'
      : dedicatedTabProp === 'qc' || routeQueue === 'qc'
        ? 'qc'
        : 'general'
  const validTabs =
    viewMode === 'scale' ? SCALE_TABS : viewMode === 'qc' ? QC_TABS : PRODUCTION_TABS
  const routeTab = routeQueue as ProductionTab | undefined
  const tab =
    requestedTab && validTabs.includes(requestedTab)
      ? requestedTab
      : viewMode === 'general' && routeTab && validTabs.includes(routeTab)
        ? routeTab
        : 'all'

  const salesChannelCode =
    SALES_CHANNEL_BY_QUERY[searchParams.get('salesChannelCode')?.toLowerCase() ?? '']
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(PAGE_SIZE)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const delayedSearch = useDebouncedValue(deferredSearch, 300)
  const handleSearchChange = useCallback(
    (value: string) => {
      setSearch(value)
      setPage(1)
    },
    [setPage],
  )
  const batch = useBatchSearch({ search: delayedSearch, onSearchChange: handleSearchChange })
  const { selectDate, allTime, params: batchParams } = batch
  const debouncedSearch = batchParams.batchSearch ? '' : delayedSearch
  const [scaleDifficultyLevel, setScaleDifficultyLevel] = useState<'NORMAL' | 'HARD' | 'SPECIAL'>()
  const { dates: selectedDates, setDates: setCreatedDates, timeZone } = useZonedDateRange()
  const createdDates = useMemo(() => (allTime ? {} : selectedDates), [allTime, selectedDates])
  const [assigneeFilterId, setAssigneeFilterId] = useState<string>()
  const assignedDesignUserId =
    dedicatedTabProp || tab === 'unassigned' ? undefined : assigneeFilterId
  const [fileFilters, setFileFilters] = useState<ProductionFileFilters>({})
  const debouncedOutputFilename = useDebouncedValue(fileFilters.outputFilename?.trim(), 300)
  const fileFilterParams = useMemo(() => {
    const { fileOutput, fileQcStatus } = fileFilters
    if (fileOutput === 'MISSING') return { fileOutput }
    return {
      ...(fileOutput ? { fileOutput } : {}),
      ...(fileQcStatus ? { fileQcStatus } : {}),
      ...(debouncedOutputFilename ? { outputFilename: debouncedOutputFilename } : {}),
    }
  }, [fileFilters, debouncedOutputFilename])
  const [inspect, setInspect] = useState<InspectState>()
  const [decisions, setDecisions] = useState<Record<string, FileDecision>>({})
  const [scaleAssigneeId, setScaleAssigneeId] = useState<string>()
  const [uploadingFileCheckIds, setUploadingFileCheckIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [manualSlotUploadTask, setManualSlotUploadTask] = useState<ManualSlotUploadState | null>(
    null,
  )

  const can = useActionAccess()
  const canTask = useProductionTaskAccess()
  const canWriteProductionTask = useCallback(
    (task: ProductionTask) =>
      canUseScopedPermission(account, 'PRODUCTION:WRITE', {
        scopeType: 'shop',
        scopeId: task.shopId ?? task.shop?.id,
      }),
    [account],
  )
  const canScaleTask = useCallback(
    (task: ProductionTask) =>
      canTask(
        task,
        'PRODUCTION:ATTACH_OUTPUT',
        canWriteProductionTask(task) ||
          canUseScopedPermission(account, 'PRODUCTION:SCALE_WORK', {
            scopeType: 'shop',
            scopeId: task.shopId ?? task.shop?.id,
          }) ||
          (allowed.has('DESIGN:WORK') &&
            Boolean(currentAccountId) &&
            (task.assignedDesignUserId === currentAccountId || !task.assignedDesignUserId)),
      ),
    [account, allowed, canTask, canWriteProductionTask, currentAccountId],
  )
  const canQcTask = useCallback(
    (task: ProductionTask) =>
      canTask(task, 'PRODUCTION:PASS_QC', false) ||
      canTask(
        task,
        'PRODUCTION:REJECT_QC',
        canWriteProductionTask(task) ||
          hasScopedPermission(account, 'PRODUCTION:WRITE', 'team') ||
          hasScopedPermission(account, 'PRODUCTION:QC_REVIEW', 'team') ||
          canUseScopedPermission(account, 'PRODUCTION:QC_REVIEW', {
            scopeType: 'shop',
            scopeId: task.shopId ?? task.shop?.id,
          }),
      ),
    [account, canTask, canWriteProductionTask],
  )
  const isScaleTab =
    tab === 'unassigned' || tab === 'need_scale' || tab === 'qc_rejected' || tab === 'unclassified'
  const canAssignTeam = can(
    'PRODUCTION:ASSIGN_DESIGN',
    hasScopedPermission(account, 'DESIGN:REVIEW', 'team') ||
      hasScopedPermission(account, 'PRODUCTION:WRITE', 'team'),
  )
  const canAssignScale =
    viewMode === 'scale' &&
    (isScaleTab || tab === 'all' || tab === 'blocked') &&
    can('PRODUCTION:BULK_ASSIGN', true) &&
    (canAssignTeam || can('PRODUCTION:ASSIGN_DESIGN', allowed.has('PRODUCTION:WRITE')))
  const canAssignProductionTask = useCallback(
    (task: ProductionTask) =>
      (task.status === 'BLOCKED' ||
        task.status === 'NEED_SCALE' ||
        task.status === 'QC_REJECTED') &&
      canTask(task, 'PRODUCTION:BULK_ASSIGN', true) &&
      canTask(task, 'PRODUCTION:ASSIGN_DESIGN', canAssignTeam || canWriteProductionTask(task)),
    [canTask, canAssignTeam, canWriteProductionTask],
  )

  const filters = useMemo(() => {
    let filterStatus: ProductionStatus | undefined = undefined
    let filterQcStatus: QcStatus | undefined = undefined
    let filterDesignType: 'NORMAL' | 'UNCLASSIFIED' | undefined = undefined
    let filterView: 'SCALE' | 'QC' | undefined = undefined
    let psdReadyOnly = false

    if (viewMode === 'scale') {
      filterView = 'SCALE'
      if (tab === 'unassigned') {
        filterStatus = 'NEED_SCALE,QC_REJECTED' as ProductionStatus
      } else if (tab === 'need_scale') {
        filterStatus = 'NEED_SCALE'
        filterDesignType = undefined
        psdReadyOnly = true
      } else if (tab === 'qc_rejected') {
        filterStatus = 'QC_REJECTED'
        filterDesignType = undefined
        psdReadyOnly = true
      } else if (tab === 'blocked') {
        filterStatus = 'BLOCKED'
        psdReadyOnly = false
      } else if (tab === 'qc_pending') {
        filterStatus = 'QC_PENDING'
        psdReadyOnly = false
      } else if (tab === 'sent' || tab === 'ready') {
        filterStatus = 'READY_TO_SEND_VENDOR,SENT_TO_VENDOR' as ProductionStatus
        psdReadyOnly = false
      } else {
        filterStatus = undefined
        filterDesignType = undefined
        psdReadyOnly = false
      }
    } else if (viewMode === 'qc') {
      filterView = 'QC'
      if (tab === 'qc') {
        filterQcStatus = 'PENDING'
        psdReadyOnly = true
      } else if (tab === 'ready' || tab === 'sent') {
        filterQcStatus = 'PASSED'
        psdReadyOnly = false
      } else if (tab === 'qc_rejected') {
        filterQcStatus = 'REJECTED'
        psdReadyOnly = false
      } else {
        filterStatus = undefined
        filterQcStatus = undefined
        psdReadyOnly = false
      }
    } else {
      if (tab === 'unassigned') {
        filterStatus = 'NEED_SCALE,QC_REJECTED' as ProductionStatus
      } else if (tab === 'scale') {
        filterView = 'SCALE'
        psdReadyOnly = true
      } else if (tab === 'qc') {
        filterView = 'QC'
        filterQcStatus = 'PENDING'
        psdReadyOnly = true
      } else if (tab === 'ready') {
        filterStatus = 'READY_TO_SEND_VENDOR'
      } else if (tab === 'sent') {
        filterStatus = 'SENT_TO_VENDOR'
      } else if (tab === 'blocked') {
        filterStatus = 'BLOCKED'
      } else if (tab === 'cancelled') {
        filterStatus = 'CANCELLED'
      }
    }

    return {
      search: debouncedSearch || undefined,
      salesChannelCode,
      ...(assignedDesignUserId ? { assignedDesignUserId } : {}),
      sort: 'urgency' as const,
      unassigned: tab === 'unassigned' ? true : undefined,
      psdReadyOnly: tab !== 'blocked' && psdReadyOnly,
      ...batchParams,
      ...createdDates,
      ...fileFilterParams,
      scaleDifficultyLevel,
      designType: designTypeProp ?? filterDesignType,
      status: filterStatus,
      qcStatus: filterQcStatus,
      view: filterView,
    }
  }, [
    assignedDesignUserId,
    batchParams,
    createdDates,
    debouncedSearch,
    designTypeProp,
    fileFilterParams,
    salesChannelCode,
    scaleDifficultyLevel,
    tab,
    viewMode,
  ])

  const params = useMemo(
    () => ({ ...filters, projection: 'table' as const, page, limit: pageSize }),
    [filters, page, pageSize],
  )
  const [selection, setSelection] = useState<{ scope: typeof params; keys: Key[] }>()
  const selectedRowKeys = selection?.scope === params ? selection.keys : undefined
  const summaryFilters = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      salesChannelCode,
      ...(assignedDesignUserId ? { assignedDesignUserId } : {}),
      scaleDifficultyLevel,
      designType: designTypeProp,
      ...batchParams,
      ...createdDates,
      ...fileFilterParams,
    }),
    [
      assignedDesignUserId,
      batchParams,
      createdDates,
      debouncedSearch,
      designTypeProp,
      fileFilterParams,
      salesChannelCode,
      scaleDifficultyLevel,
    ],
  )

  const tasks = useProductionTasksQuery(params)
  const queueCounts = useProductionQueueCountsQuery(summaryFilters)
  const needsSummaryFallback = queueCounts.isLoadingError && !debouncedSearch
  const summary = useProductionSummaryQuery(summaryFilters, { enabled: needsSummaryFallback })

  const summaryRows = useMemo(() => tasks.data?.items ?? [], [tasks.data?.items])
  const { activeTabItems } = useProductionQueueSummary({
    tab,
    viewMode,
    deferredSearch: debouncedSearch,
    summaryRows,
    tasksTotal: tasks.data?.total,
    summaryTotal: summary.data?.total,
    summaryData: summary.data,
    queueCountsData: queueCounts.data,
  })

  const scaleAssignees = useQuery({
    queryKey: productionKeys.scaleAssignees(),
    queryFn: () => listScaleAssignees({ limit: 100 }),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    enabled: can('PRODUCTION:LIST_ASSIGNEES', canAssignScale || !dedicatedTabProp),
    retry: false,
  })
  const scaleAssigneeOptions = useMemo(
    () =>
      (scaleAssignees.data?.items ?? []).map((item) => ({
        value: item.id,
        label: `${item.fullName || item.employeeCode || item.id}${item.employeeCode ? ` · ${item.employeeCode}` : ''}`,
      })),
    [scaleAssignees.data?.items],
  )
  const refresh = useCallback(
    async (...taskIds: string[]) => {
      const detailKeys = taskIds.length
        ? taskIds.map(productionKeys.detail)
        : [productionKeys.details()]
      await Promise.all([
        ...detailKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        queryClient.invalidateQueries({ queryKey: productionKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: productionKeys.queueSummaries() }),
        queryClient.invalidateQueries({ queryKey: productionKeys.summaries() }),
      ])
    },
    [queryClient],
  )

  const handleMutationError = useCallback(
    async (error: unknown, defaultAction?: string) => {
      if (isForbiddenProductionError(error)) {
        setSelection(undefined)
        setDecisions({})
        await refresh()
      }
      const actionName =
        typeof defaultAction === 'string' ? defaultAction : t('portal.production.actionFailed')
      const { title, description } = formatProductionError(error, actionName)
      toast('error', title, description)
    },
    [refresh, t, toast],
  )

  const handleTabChange = useCallback(
    (value: ProductionTab) => {
      const nextSearchParams = new URLSearchParams(searchParams)
      if (value === 'all') {
        nextSearchParams.delete('queue')
      } else {
        nextSearchParams.set('queue', value)
      }
      setSearchParams(nextSearchParams, { replace: true })
      if (value === 'unassigned') setAssigneeFilterId(undefined)
      setPage(1)
      setScaleDifficultyLevel(undefined)
      setSelection(undefined)
      setDecisions({})
    },
    [searchParams, setSearchParams, setPage],
  )

  const handleScaleDifficultyChange = useCallback(
    (value?: 'NORMAL' | 'HARD' | 'SPECIAL') => {
      setScaleDifficultyLevel(value)
      setPage(1)
    },
    [setPage],
  )
  const handleCreatedDatesChange = useCallback(
    (value: DateRangeValue) => {
      selectDate()
      setCreatedDates(value)
      setPage(1)
    },
    [selectDate, setCreatedDates, setPage],
  )
  const handleFileFiltersChange = useCallback(
    (value: ProductionFileFilters) => {
      setFileFilters(value)
      setPage(1)
      setSelection(undefined)
    },
    [setPage],
  )
  const handlePageChange = useCallback(
    (nextPage: number, nextPageSize: number) => {
      setPage(nextPageSize === pageSize ? nextPage : 1)
      setPageSize(nextPageSize)
    },
    [pageSize, setPage],
  )
  const handleScaleAssigneeChange = useCallback((value?: string) => {
    setScaleAssigneeId(value)
  }, [])
  const handleAssigneeFilterChange = useCallback(
    (value?: string) => {
      setAssigneeFilterId(value)
      setPage(1)
      setSelection(undefined)
      setDecisions({})
    },
    [setPage],
  )
  const handleSetInspectionDecision = useCallback(
    (fileCheckId: string, decision: FileDecision['decision'], note?: string) => {
      setDecisions((current) => ({
        ...current,
        [fileCheckId]: { fileCheckId, decision, note },
      }))
    },
    [],
  )

  const action = useMutation({
    mutationFn: async (input: { task: ProductionTask; fileDecisions: FileDecision[] }) =>
      submitProductionQc(input.task.id, input.fileDecisions),
    onSuccess: async (_, variables) => {
      await refresh(variables.task.id)
      const isAllPassed = variables.fileDecisions.every((d) => d.decision === 'PASSED')
      toast(
        'success',
        t('portal.production.feedback.qcReviewedSuccessTitle'),
        isAllPassed
          ? t('portal.production.feedback.qcPassedDescription')
          : t('portal.production.feedback.qcRejectedDescription'),
      )
    },
    onError: (error) => handleMutationError(error),
  })

  const submitScale = useMutation({
    mutationFn: (taskId: string) => submitScaleForQc(taskId),
    onSuccess: async (_, taskId) => {
      await refresh(taskId)
      toast(
        'success',
        t('portal.production.feedback.submitQcSuccessTitle'),
        t('portal.production.feedback.submitQcSuccessDescription'),
      )
    },
    onError: (error) => handleMutationError(error),
  })

  const saveNote = useMutation({
    mutationFn: (input: { taskId: string; note: string }) =>
      updateDesignNote(input.taskId, input.note),
    onSuccess: async (_, input) => {
      queryClient.setQueriesData<ProductionTask>(
        { queryKey: productionKeys.detail(input.taskId) },
        (task) => (task ? { ...task, designNote: input.note } : task),
      )
      queryClient.setQueriesData<{ items?: Array<{ id: string; designNote?: string | null }> }>(
        { queryKey: productionKeys.lists() },
        (old) => {
          if (!old?.items) return old
          return {
            ...old,
            items: old.items.map((task) =>
              task.id === input.taskId ? { ...task, designNote: input.note } : task,
            ),
          }
        },
      )
      toast(
        'success',
        t('portal.production.feedback.saveNoteSuccessTitle'),
        t('portal.production.feedback.saveNoteSuccessDescription'),
      )
    },
    onError: (error) => handleMutationError(error),
  })

  const claimTask = useMutation({
    mutationFn: (taskId: string) => claimProductionTask(taskId),
    onSuccess: async (_, taskId) => {
      queryClient.setQueriesData<{
        items?: Array<{ id: string; status?: string; claimedBy?: string | null }>
      }>({ queryKey: productionKeys.lists() }, (old) => {
        if (!old?.items) return old
        return {
          ...old,
          items: old.items.map((task) =>
            task.id === taskId ? { ...task, status: 'IN_PROGRESS' } : task,
          ),
        }
      })
      void queryClient.invalidateQueries({ queryKey: productionKeys.detail(taskId) })
      void queryClient.invalidateQueries({ queryKey: productionKeys.summaries() })
      toast('success', t('portal.production.taskClaimed'))
    },
    onError: handleMutationError,
  })

  const displayedTasks = useDeferredValue(tasks.data)
  const rows = useMemo(() => {
    const items = displayedTasks?.items ?? []
    let filtered = items
    if (viewMode === 'qc') {
      filtered = items.filter(
        (task) =>
          task.qcStatus !== 'NOT_READY' &&
          task.status !== 'NEED_SCALE' &&
          task.status !== 'BLOCKED' &&
          task.status !== 'CANCELLED',
      )
    } else if (viewMode === 'scale') {
      const customImageOnly = designTypeProp === 'CUSTOM_IMAGE'
      filtered = items.filter(
        (task) =>
          (task.designType === 'CUSTOM_IMAGE') === customImageOnly && task.status !== 'CANCELLED',
      )
    }

    const orderMap = new Map<string, ProductionTask & { orderTasks: ProductionTask[] }>()
    for (const task of filtered) {
      const externalId = task.orderItem?.externalOrderId
      const orderKey =
        task.order?.id ||
        (externalId ? JSON.stringify([task.shopId ?? task.shop?.id, externalId]) : task.id)
      const existing = orderMap.get(orderKey)
      if (!existing) {
        orderMap.set(orderKey, { ...task, orderTasks: [task] })
      } else {
        existing.orderTasks.push(task)
      }
    }
    return Array.from(orderMap.values())
  }, [designTypeProp, displayedTasks?.items, viewMode])

  const selectionDisabled =
    tasks.isPlaceholderData || displayedTasks !== tasks.data || search !== debouncedSearch
  const selectedTaskIds = useMemo(() => {
    if (selectionDisabled || !selectedRowKeys?.length) return []
    const selectedIds = new Set(selectedRowKeys)
    return rows
      .flatMap((row) => (selectedIds.has(row.id) ? row.orderTasks : []))
      .filter(canAssignProductionTask)
      .map((task) => task.id)
  }, [canAssignProductionTask, rows, selectedRowKeys, selectionDisabled])

  const operations = useMutation({
    mutationFn: async (
      input: { kind: 'bulk-assign'; taskIds: string[]; assigneeId: string } | { kind: 'recheck' },
    ) => {
      if (input.kind === 'bulk-assign') {
        const { taskIds, assigneeId } = input
        if (taskIds.length === 1) await assignProductionTask(taskIds[0], assigneeId)
        else return bulkAssignProductionTasks(taskIds, assigneeId)
      } else {
        await recheckPsdBlockedTasks()
      }
    },
    onSuccess: async (result, variables) => {
      setSelection(undefined)
      await refresh(...(variables.kind === 'bulk-assign' ? variables.taskIds : []))
      if (result?.failed.length) {
        toast(
          result.assigned.length ? 'warning' : 'error',
          t('portal.production.feedback.bulkAssignFailed', {
            assigned: result.assigned.length,
            failed: result.failed.length,
          }),
          result.failed[0].message,
        )
      } else if (variables.kind === 'bulk-assign') {
        toast(
          'success',
          t('portal.production.feedback.bulkAssignSuccessTitle'),
          t('portal.production.feedback.bulkAssignSuccessDescription'),
        )
      } else {
        toast(
          'success',
          t('portal.production.feedback.recheckBlockedSuccessTitle'),
          t('portal.production.feedback.recheckBlockedSuccessDescription'),
        )
      }
    },
    onError: (error) => handleMutationError(error),
  })

  const handleBulkAssign = useCallback(() => {
    if (!canAssignScale || !scaleAssigneeId || !selectedTaskIds.length) return
    operations.mutate({
      kind: 'bulk-assign',
      taskIds: selectedTaskIds,
      assigneeId: scaleAssigneeId,
    })
  }, [canAssignScale, operations, scaleAssigneeId, selectedTaskIds])

  const exportQc = useMutation({
    mutationFn: () =>
      exportProductionQcTasks({
        search: search || undefined,
        salesChannelCode,
        ...(assignedDesignUserId ? { assignedDesignUserId } : {}),
        ...batchParams,
        ...createdDates,
        ...fileFilterParams,
        scaleDifficultyLevel,
      }),
    onSuccess: (result) => downloadProductionExport(result, 'production-qc-tasks.xls'),
    onError: (error) => handleMutationError(error),
  })

  const exportCsv = useMutation({
    mutationFn: () => exportProductionTasksCsv(params),
    onSuccess: (result) => downloadProductionExport(result, 'production-tasks.csv'),
    onError: (error) => handleMutationError(error),
  })

  const uploadManualSlot = useMutation({
    mutationFn: (input: ManualScaledOutput) =>
      manualSlotUploadTask
        ? uploadManualScaledOutput(manualSlotUploadTask.taskId, input)
        : Promise.reject(new Error('No task selected for upload')),
    onSuccess: async (task, input) => {
      setManualSlotUploadTask(null)
      await refresh(task.id)
      const slotName = formatSlotLabel(input.slotKey, input.slotLabel)
      toast(
        'success',
        t('portal.production.feedback.addSlotSuccessTitle'),
        t('portal.production.feedback.addSlotSuccessDescription', { slot: slotName }),
      )
    },
    onError: (error) => {
      const { title, description } = formatProductionError(
        error,
        t('portal.production.feedback.defaultFailedTitle'),
      )
      toast('error', title, description)
    },
  })

  const handleInspectSlot = useCallback(
    (task: ProductionTask, check: FileCheck, readonly = false) => {
      const reference = inspectionReference(task, check)
      setInspect({
        task,
        check,
        originalInputUrl: reference?.url,
        originalInputLabel:
          reference?.type === 'CUSTOMIZATION_ARTWORK'
            ? t('portal.production.customizationArtwork')
            : t('portal.production.customerArtwork'),
        listingReferenceUrl: task.mainListingImageUrl ?? task.productImageUrl,
        readonly,
      })
    },
    [t],
  )

  const handleUploadScaledOutput = useCallback(
    async (taskId: string, fileCheckId: string, file: File) => {
      const validation = validateScaledOutputFile(file)
      if (!validation.valid) {
        toast('error', validation.errorTitle!, validation.errorDescription)
        return
      }
      setUploadingFileCheckIds((current) => new Set(current).add(fileCheckId))
      try {
        await uploadScaledOutput(taskId, fileCheckId, file)
        await refresh(taskId)
        toast(
          'success',
          t('portal.production.feedback.uploadSuccessTitle'),
          t('portal.production.feedback.uploadSuccessDescription'),
        )
      } catch (error) {
        await handleMutationError(error)
      } finally {
        setUploadingFileCheckIds((current) => {
          const next = new Set(current)
          next.delete(fileCheckId)
          return next
        })
      }
    },
    [handleMutationError, refresh, t, toast],
  )

  const handleDeleteSlot = useCallback(
    async (taskId: string, fileCheckId: string) => {
      try {
        await deleteFileCheck(taskId, fileCheckId)
        await refresh(taskId)
        toast(
          'success',
          t('portal.production.feedback.deleteSlotSuccessTitle'),
          t('portal.production.feedback.deleteSlotSuccessDescription'),
        )
      } catch (error) {
        await handleMutationError(error)
      }
    },
    [handleMutationError, refresh, t, toast],
  )

  const { mutate: mutateClaim } = claimTask
  const claimingTaskId = claimTask.isPending ? claimTask.variables : undefined
  const columns = useProductionTableColumns({
    tab,
    viewMode,
    allowed,
    claimTask,
    isPng: dedicatedTabProp === 'scale' && designTypeProp === 'CUSTOM_IMAGE',
  })

  const { mutate: mutateNote, isPending: isSavingNote, variables: noteTarget } = saveNote
  const { mutate: mutateQc, isPending: isSubmittingQc } = action
  const { mutate: mutateScale, isPending: isSubmittingScale, variables: scaleTarget } = submitScale
  const savingNoteTaskId = isSavingNote ? noteTarget?.taskId : undefined
  const submittingScaleTaskId = isSubmittingScale ? scaleTarget : undefined
  const handleSaveNote = useCallback(
    (taskId: string, note: string) => mutateNote({ taskId, note }),
    [mutateNote],
  )
  const handleSubmitQc = useCallback(
    (task: ProductionTask, fileDecisions: FileDecision[]) => mutateQc({ task, fileDecisions }),
    [mutateQc],
  )
  const handleQcSlotPass = useCallback(
    (fileCheckId: string) => handleSetInspectionDecision(fileCheckId, 'PASSED'),
    [handleSetInspectionDecision],
  )
  const handleOpenManualSlotUpload = useCallback(
    (taskId: string, existingSlotKeys: string[]) =>
      setManualSlotUploadTask({ taskId, existingSlotKeys }),
    [],
  )

  const renderExpandedRow = useCallback(
    (rowTask: ProductionTask) => (
      <ProductionGroupedOrderRow
        rowTask={rowTask}
        tab={tab}
        viewMode={viewMode}
        currentUserId={currentAccountId}
        canScaleTask={canScaleTask}
        canQcTask={canQcTask}
        decisions={decisions}
        savingNoteTaskId={savingNoteTaskId}
        submittingQc={isSubmittingQc}
        submittingScaleTaskId={submittingScaleTaskId}
        claimingTaskId={claimingTaskId}
        uploadingFileCheckIds={uploadingFileCheckIds}
        onSaveNote={handleSaveNote}
        onSubmitQc={handleSubmitQc}
        onSubmitScaleForQc={mutateScale}
        onUploadScaledOutput={handleUploadScaledOutput}
        onInspectSlot={handleInspectSlot}
        onPassSlot={handleQcSlotPass}
        onOpenManualSlotUpload={handleOpenManualSlotUpload}
        onDeleteSlot={handleDeleteSlot}
        onClaimTask={mutateClaim}
      />
    ),
    [
      canQcTask,
      canScaleTask,
      claimingTaskId,
      currentAccountId,
      decisions,
      handleDeleteSlot,
      handleInspectSlot,
      handleQcSlotPass,
      handleSaveNote,
      handleSubmitQc,
      handleOpenManualSlotUpload,
      handleUploadScaledOutput,
      isSubmittingQc,
      mutateClaim,
      mutateScale,
      savingNoteTaskId,
      submittingScaleTaskId,
      tab,
      uploadingFileCheckIds,
      viewMode,
    ],
  )
  const total = displayedTasks?.total
  const tableLoading = tasks.isFetching && (!displayedTasks || tasks.isPlaceholderData)
  const { isError: listFailed, refetch: retryList } = tasks
  const feedback = emptyTableFeedback(rows, { control: batch, query: tasks })
  const table = useMemo(
    () => (
      <CoreDataTable
        feedback={feedback}
        fillViewport
        className={styles.table}
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={tableLoading}
        emptyText={t('portal.production.emptyQueue')}
        error={
          listFailed ? (
            <FeedbackAlert
              type="error"
              title={t('portal.production.unavailable')}
              action={<Button onClick={() => void retryList()}>{t('common.retry')}</Button>}
            />
          ) : undefined
        }
        rowSelection={
          canAssignScale
            ? {
                selectedRowKeys: selectedRowKeys ?? [],
                onChange: (keys) => setSelection({ scope: params, keys }),
                getCheckboxProps: (row) => {
                  const tasks = (row as (typeof rows)[number]).orderTasks
                  return { disabled: selectionDisabled || !tasks.some(canAssignProductionTask) }
                },
              }
            : undefined
        }
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          onChange: handlePageChange,
        }}
        paginationSummary={(total, [from, to]) =>
          t('portal.production.showingTasks', { from, to, total })
        }
        scroll={{ x: '100%' }}
        expandable={{
          expandedRowKeys: rows.map((row) => row.id),
          showExpandColumn: false,
          expandedRowRender: (row) => (
            <DeferredContent key={row.id} revealLabel={t('portal.production.showDetails')}>
              {renderExpandedRow(row)}
            </DeferredContent>
          ),
        }}
      />
    ),
    [
      feedback,
      canAssignProductionTask,
      canAssignScale,
      columns,
      handlePageChange,
      page,
      pageSize,
      params,
      renderExpandedRow,
      rows,
      selectedRowKeys,
      selectionDisabled,
      t,
      tableLoading,
      listFailed,
      retryList,
      total,
    ],
  )

  return (
    <section className={styles.page}>
      <WorkspaceRefresh
        queries={[tasks, queueCounts, summary]}
        disabled={
          search !== debouncedSearch ||
          fileFilters.outputFilename?.trim() !== debouncedOutputFilename
        }
      />
      <ProductionWorkbenchActionModals
        targetId={targetId}
        isTargetLoading={target.isLoading}
        isTargetError={target.isError}
        targetData={target.data}
        onCloseTargetModal={() => selectTarget(undefined)}
        renderExpandedRow={renderExpandedRow}
        inspect={inspect}
        onCloseInspect={() => setInspect(undefined)}
        onPassInspect={(note) => {
          if (!inspect) return
          handleSetInspectionDecision(inspect.check.id, 'PASSED', note)
          setInspect(undefined)
        }}
        onRejectInspect={(note) => {
          if (!inspect) return
          handleSetInspectionDecision(inspect.check.id, 'REJECTED', note)
          setInspect(undefined)
        }}
        manualSlotUploadTask={manualSlotUploadTask}
        isManualSlotSaving={uploadManualSlot.isPending}
        onCloseManualSlotUpload={() => setManualSlotUploadTask(null)}
        onSubmitManualSlotUpload={(input) => uploadManualSlot.mutate(input)}
      />

      {(needsSummaryFallback && summary.error) || (queueCounts.isError && debouncedSearch) ? (
        <FeedbackAlert
          type="warning"
          title={t('portal.production.unavailable')}
          action={<Button onClick={() => void queueCounts.refetch()}>{t('common.retry')}</Button>}
        />
      ) : null}

      <div className={styles.workspace}>
        <div className={styles.queueToolbar}>
          {tasks.isFetching && displayedTasks && !tasks.isPlaceholderData ? (
            <span role="status" className={styles.refreshStatus}>
              <Spin size="small" /> {t('portal.production.refreshing')}
            </span>
          ) : null}
          {dedicatedTabProp ? (
            <UiTabs
              className={styles.designTabs}
              activeKey={tab}
              items={activeTabItems.map(({ value, label }) => ({ key: value, label }))}
              onChange={(key) => handleTabChange(key as ProductionTab)}
            />
          ) : (
            <UiButtonTabs
              className={styles.queueTabs}
              value={tab}
              onChange={handleTabChange}
              items={activeTabItems}
            />
          )}
        </div>

        <section className={styles.queuePane} aria-label={t('portal.production.title')}>
          <ProductionWorkbenchFilterBar
            search={search}
            batch={batch}
            batchMatched={tasks.isPlaceholderData ? undefined : tasks.data?.batchMatched}
            scaleDifficultyLevel={scaleDifficultyLevel}
            timeZone={timeZone}
            dates={createdDates}
            fileFilters={dedicatedTabProp ? undefined : fileFilters}
            tab={tab}
            viewMode={viewMode}
            scaleAssigneeId={scaleAssigneeId}
            assigneeFilterId={assignedDesignUserId}
            assigneesLoading={scaleAssignees.isFetching}
            canAssignDesigner={canAssignScale}
            canRecheckBlocked={
              can('PRODUCTION:RECHECK_BLOCKED_PSD', allowed.has('PRODUCTION:WRITE')) &&
              !search &&
              !batchParams.batchSearch
            }
            scaleAssigneeOptions={scaleAssigneeOptions}
            selectedTaskCount={selectedTaskIds.length}
            exportCsvLoading={exportCsv.isPending}
            exportQcLoading={exportQc.isPending}
            exportDisabled={
              search !== debouncedSearch ||
              (Boolean(dedicatedTabProp) &&
                (tasks.isPlaceholderData || tasks.isPending || tasks.isError)) ||
              debouncedOutputFilename !== fileFilters.outputFilename?.trim()
            }
            recheckLoading={operations.isPending}
            reassignLoading={operations.isPending}
            onSearchChange={handleSearchChange}
            onSearchSubmit={handleSearchChange}
            onScaleDifficultyChange={handleScaleDifficultyChange}
            onDatesChange={handleCreatedDatesChange}
            onFileFiltersChange={handleFileFiltersChange}
            onExportCsv={() => exportCsv.mutate()}
            onExportQc={() => exportQc.mutate()}
            onRecheck={() => operations.mutate({ kind: 'recheck' })}
            onScaleAssigneeChange={handleScaleAssigneeChange}
            onAssigneeFilterChange={handleAssigneeFilterChange}
            onBulkAssign={handleBulkAssign}
          />

          {table}
        </section>
      </div>
    </section>
  )
}

export default ProductionWorkbenchPage
