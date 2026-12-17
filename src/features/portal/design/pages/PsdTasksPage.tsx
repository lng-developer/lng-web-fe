import { useDesignTaskAccess } from '../useDesignTaskAccess'
import { canAccessTogether, useActionAccess } from '@/shared/auth/permissions'
import { useCurrentAccount } from '@/shared/auth/useAuthStore'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, type UploadFile } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { FeedbackAlert, useBatchSearch, useDebouncedValue, useFeedbackToast } from '@/shared/ui'
import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'

import {
  approveDesignTask,
  replacePsdTaskAsset,
  assignDesignTask,
  deleteDesignTask,
  type DesignTaskPriority,
  downloadPsdTasksXlsx,
  getDesignSummary,
  listDesignTasks,
  rejectDesignTask,
  reopenDesignTask,
  startDesignTask,
  submitDesignTask,
  updateDesignTaskPriority,
  uploadDesignAsset,
} from '../api/designApi'
import { designKeys } from '../api/designKeys'
import { useDesignAssigneesQuery } from '../hooks/useDesignTasksQuery'
import { PsdTasksActionModals } from '../components/PsdTasksActionModals'
import { usePsdTasksColumns } from '../components/PsdTasksColumns'
import { PsdTasksFilterBar } from '../components/PsdTasksFilterBar'
import { STATUS_TABS } from '../constants/psdTasksConstants'
import styles from './PsdTasksPage.module.scss'

type TaskDialog = 'assign' | 'upload' | 'reject' | 'reopen' | 'delete'

export function PsdTasksPage() {
  const { t } = useTranslation()
  const account = useRouteLoaderData('workspace') as CurrentAccount
  const permissions = useMemo(
    () =>
      new Set([
        ...account.permissions,
        ...account.scopes.flatMap(({ permissions: perms }) => perms),
      ]),
    [account.permissions, account.scopes],
  )
  const can = useActionAccess()
  const authAccount = useCurrentAccount()
  const canWrite = can('DESIGN:REPLACE_PSD', permissions.has('DESIGN:WRITE'))
  const canWork = permissions.has('DESIGN:WORK') || permissions.has('DESIGN:WRITE')
  const canPsdRequest = can('DESIGN:REQUEST_PSD', permissions.has('DESIGN:PSD_REQUEST'))
  const canReview = permissions.has('DESIGN:REVIEW') || permissions.has('DESIGN:WRITE')
  const canReprioritize = can('DESIGN:UPDATE_PRIORITY', canPsdRequest || canWrite)
  const canFilterByDesigner = can(
    'DESIGN:LIST_ASSIGNEES',
    permissions.has('DESIGN:READ') || canReview,
  )

  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const showError = (fallbackKey: string) => (error: unknown) =>
    toast('error', error instanceof Error ? error.message : t(`portal.design.${fallbackKey}`))

  const [searchParams] = useSearchParams()
  const rawSalesChannel = searchParams.get('salesChannelCode')?.toLowerCase()
  const salesChannelCode: 'AMAZON' | 'ETSY' | undefined =
    rawSalesChannel === 'amazon' ? 'AMAZON' : rawSalesChannel === 'etsy' ? 'ETSY' : undefined

  const [scaleSort, setScaleSort] = useState<string>()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [etsyListingId, setEtsyListingId] = useState('')
  const debouncedEtsyListingId = useDebouncedValue(etsyListingId, 300)
  const [activeTabKey, setActiveTabKey] = useState<string>('all')
  const [selectedSellerId, setSelectedSellerId] = useState<string>()
  const [assignedDesignerId, setAssignedDesignerId] = useState<string>()
  const [designerFilterOpen, setDesignerFilterOpen] = useState(false)
  const { dates: dateRange, setDates: setDateRange, timeZone } = useZonedDateRange()
  const onSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }
  const batch = useBatchSearch({
    search: search && debouncedSearch,
    hasAdditionalSearch: Boolean(etsyListingId && debouncedEtsyListingId),
    onSearchChange,
    fields: ['sku', 'asin', 'listingId'],
  })

  const [prevChannel, setPrevChannel] = useState(salesChannelCode)
  if (prevChannel !== salesChannelCode) {
    setPrevChannel(salesChannelCode)
    setScaleSort(undefined)
    setEtsyListingId('')
    setPage(1)
  }

  // Modal target & control states
  const [taskDialog, setTaskDialog] = useState<{ type: TaskDialog; taskId: string }>()
  const targetTaskId = taskDialog?.taskId
  const assignModalOpen = taskDialog?.type === 'assign'
  const [selectedDesignerId, setSelectedDesignerId] = useState<string>()
  const [rejectReason, setRejectReason] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([])
  const [uploadNote, setUploadNote] = useState('')
  const [uploadProgress, setUploadProgress] = useState(0)

  const closeModal = (type: TaskDialog) =>
    setTaskDialog((current) => (current?.type === type ? undefined : current))
  const closeAssign = () => {
    closeModal('assign')
    setSelectedDesignerId(undefined)
  }
  const closeUpload = () => {
    closeModal('upload')
    setUploadFiles([])
    setUploadNote('')
    setUploadProgress(0)
  }
  const closeReject = () => {
    closeModal('reject')
    setRejectReason('')
  }
  const closeReopen = () => {
    closeModal('reopen')
    setReopenReason('')
  }
  const closeDelete = () => closeModal('delete')

  const activeTabConfig = STATUS_TABS.find((tab) => tab.key === activeTabKey) ?? STATUS_TABS[0]

  const filters = {
    salesChannelCode,
    requireAsin: salesChannelCode === 'AMAZON' || undefined,
    ...batch.params,
    search: batch.params.batchSearch || !search ? undefined : debouncedSearch || undefined,
    etsyListingId:
      salesChannelCode === 'AMAZON' ? undefined : debouncedEtsyListingId.trim() || undefined,
    assignedDesignerId,
    shopId: selectedSellerId || undefined,
    dateFrom: batch.allTime ? undefined : dateRange.dateFrom,
    dateTo: batch.allTime ? undefined : dateRange.dateTo,
  }

  const tableFilters = {
    ...filters,
    sortBy: scaleSort ? ('totalFileCount' as const) : ('urgency' as const),
    sortOrder: scaleSort ? (scaleSort === 'asc' ? ('asc' as const) : ('desc' as const)) : undefined,
    unassigned: activeTabKey === 'Unassigned' || undefined,
    status: activeTabConfig.status,
  }

  const queryParams = {
    ...tableFilters,
    page,
    limit: pageSize,
    taskType: 'PSD_TEMPLATE' as const,
    view: 'workbench' as const,
  }
  const tasksQuery = useQuery({
    queryKey: designKeys.list(queryParams),
    queryFn: ({ signal }) => listDesignTasks(queryParams, signal),
    // Preserve pagination while changing tabs, never show the previous marketplace's rows.
    placeholderData: (previous, query) =>
      query?.queryKey[3].salesChannelCode === salesChannelCode ? previous : undefined,
    staleTime: 15_000,
  })

  const exportMutation = useMutation({
    mutationFn: downloadPsdTasksXlsx,
    onError: () => toast('error', t('common.downloadFailed')),
  })

  const canFilterByShop =
    can('SHOPS:LIST', !canPsdRequest || canWrite) || can('SHOPS:LOOKUP', false)
  const shopsQuery = useActiveShops(canFilterByShop)

  const summaryParams = { ...filters, taskType: 'PSD_TEMPLATE' as const }

  const summaryQuery = useQuery({
    queryKey: designKeys.summary(summaryParams),
    queryFn: ({ signal }) => getDesignSummary(summaryParams, signal),
    staleTime: 15_000,
  })

  const assigneesQuery = useDesignAssigneesQuery({
    enabled:
      (canFilterByDesigner && designerFilterOpen) ||
      (can('DESIGN:LIST_ASSIGNEES', canWrite) && assignModalOpen),
  })

  const designerOptions = (assigneesQuery.data ?? []).map(({ id, fullName, name }) => ({
    label: fullName || name || id,
    value: id,
  }))

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: designKeys.lists() })
    void queryClient.invalidateQueries({ queryKey: designKeys.summaries() })
  }, [queryClient])

  const assignMutation = useMutation({
    mutationFn: ({ taskId, designerId }: { taskId: string; designerId: string }) =>
      assignDesignTask(taskId, designerId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.assigned'))
      closeAssign()
      invalidate()
    },
    onError: showError('assignFailed'),
  })

  const startMutation = useMutation({
    mutationFn: (taskId: string) => startDesignTask(taskId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.started'))
      invalidate()
    },
    onError: showError('startFailed'),
  })

  const canTask = useDesignTaskAccess()
  const selectedTask = tasksQuery.data?.items.find((task) => task.id === targetTaskId)
  const replace = !!selectedTask && canTask(selectedTask, 'DESIGN:REPLACE_PSD', canWrite)
  const submitMutation = useMutation({
    mutationFn: async ({
      taskId,
      files,
      note,
    }: {
      taskId: string
      files: UploadFile[]
      note?: string
    }) => {
      if (replace && files.filter((file) => file.originFileObj).length !== 1) {
        throw new Error(t('portal.design.directPsdSingleFile'))
      }
      const uploadedAssets = await Promise.all(
        files
          .filter((f) => f.originFileObj)
          .map((f) =>
            uploadDesignAsset(f.originFileObj as File, { onProgress: setUploadProgress }),
          ),
      )
      if (replace) return replacePsdTaskAsset(taskId, uploadedAssets[0].id)
      return submitDesignTask(
        taskId,
        uploadedAssets.map((a) => a.id),
        note,
      )
    },
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.uploaded'))
      closeUpload()
      invalidate()
    },
    onError: (error) => {
      showError('submitFailed')(error)
      setUploadProgress(0)
    },
  })

  const approveMutation = useMutation({
    mutationFn: ({ taskId, assetId }: { taskId: string; assetId: string }) =>
      approveDesignTask(taskId, assetId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.approved'))
      invalidate()
    },
    onError: showError('approveFailed'),
  })

  const priorityMutation = useMutation({
    mutationFn: ({ taskId, priority }: { taskId: string; priority: DesignTaskPriority }) =>
      updateDesignTaskPriority(taskId, priority),
    onSuccess: (_, { taskId, priority }) => {
      // Targeted cache update: reflect priority changes in 0ms without re-fetching entire list
      queryClient.setQueriesData<{ items?: Array<{ id: string; priority: DesignTaskPriority }> }>(
        { queryKey: designKeys.lists() },
        (old) => {
          if (!old?.items) return old
          return {
            ...old,
            items: old.items.map((task) => (task.id === taskId ? { ...task, priority } : task)),
          }
        },
      )
      toast('success', t('portal.design.priorityUpdated'))
    },
    onError: showError('updateFailed'),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ taskId, reason }: { taskId: string; reason: string }) =>
      rejectDesignTask(taskId, reason),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.rejected'))
      closeReject()
      invalidate()
    },
    onError: showError('rejectFailed'),
  })

  const reopenMutation = useMutation({
    mutationFn: ({ taskId, reason }: { taskId: string; reason: string }) =>
      reopenDesignTask(taskId, reason),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.reopened'))
      closeReopen()
      invalidate()
    },
    onError: showError('reopenFailed'),
  })

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => deleteDesignTask(taskId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.deleted'))
      closeDelete()
      invalidate()
    },
    onError: showError('deleteFailed'),
  })

  const displayedTasks = tasksQuery.data?.items
  // Do not silently shrink a server-paginated page or export a queue with missing identifiers.
  const listFailed =
    tasksQuery.isError ||
    (salesChannelCode === 'AMAZON' && displayedTasks?.some((task) => !task.listing?.asin?.trim()))
  const paginationTotal = tasksQuery.data?.pagination?.total ?? displayedTasks?.length ?? 0
  const canConfirmAssignment = Boolean(
    selectedDesignerId &&
    selectedTask &&
    (selectedTask.status !== 'ASSIGNED' || selectedTask.assignedDesignerId !== selectedDesignerId),
  )

  const startingTaskId = startMutation.isPending ? startMutation.variables : undefined
  const approvingTaskId = approveMutation.isPending ? approveMutation.variables?.taskId : undefined
  const changingPriorityTaskId = priorityMutation.isPending
    ? priorityMutation.variables?.taskId
    : undefined
  const taskActions = useMemo(() => {
    const openModal = (type: TaskDialog) => (taskId: string) => setTaskDialog({ type, taskId })
    return {
      onOpenUploadModal: openModal('upload'),
      onOpenAssignModal: (taskId: string, currentDesignerId?: string) => {
        setTaskDialog({ type: 'assign', taskId })
        setSelectedDesignerId(currentDesignerId)
      },
      onOpenRejectModal: openModal('reject'),
      onOpenReopenModal: openModal('reopen'),
      onOpenDeleteModal: openModal('delete'),
    }
  }, [setTaskDialog, setSelectedDesignerId])
  const columns = usePsdTasksColumns({
    activeTabKey,
    salesChannelCode,
    currentAccountId: account.account.id,
    canWrite,
    canWork,
    canReview,
    canReprioritize,
    onStartTask: startMutation.mutate,
    onApproveTask: approveMutation.mutate,
    onChangePriority: priorityMutation.mutate,
    startingTaskId,
    approvingTaskId,
    changingPriorityTaskId,
    ...taskActions,
  })
  return (
    <section className={styles.page}>
      <WorkspaceRefresh
        queries={[tasksQuery, summaryQuery]}
        disabled={search !== debouncedSearch || etsyListingId !== debouncedEtsyListingId}
      />
      <PsdTasksFilterBar
        activeTabKey={activeTabKey}
        onTabChange={(key) => {
          setActiveTabKey(key)
          setPage(1)
        }}
        summary={
          summaryQuery.isError ||
          summaryQuery.isFetching ||
          search !== debouncedSearch ||
          etsyListingId !== debouncedEtsyListingId
            ? undefined
            : summaryQuery.data
        }
        salesChannelCode={salesChannelCode}
        search={search}
        batch={batch}
        batchMatched={tasksQuery.isPlaceholderData ? undefined : tasksQuery.data?.batchMatched}
        onSearchChange={onSearchChange}
        etsyListingId={etsyListingId}
        onEtsyListingIdChange={(val) => {
          setEtsyListingId(val)
          setPage(1)
        }}
        designerFilter={
          canFilterByDesigner
            ? {
                value: assignedDesignerId,
                options: designerOptions,
                loading: assigneesQuery.isFetching,
                onOpenChange: setDesignerFilterOpen,
                onChange: (value) => {
                  setAssignedDesignerId(value)
                  setPage(1)
                },
              }
            : undefined
        }
        selectedSellerId={selectedSellerId}
        onSellerChange={(val) => {
          setSelectedSellerId(val)
          setPage(1)
        }}
        shopOptions={
          canFilterByShop
            ? (shopsQuery.data?.items || []).map((shop) => ({
                label: shop.name,
                value: shop.id,
              }))
            : undefined
        }
        timeZone={timeZone}
        dateRange={dateRange}
        onDateRangeChange={(val) => {
          batch.selectDate()
          setDateRange(val)
          setPage(1)
        }}
        onClear={() => {
          batch.clear()
          setSearch('')
          setEtsyListingId('')
          setSelectedSellerId(undefined)
          setAssignedDesignerId(undefined)
          setDateRange({})
          setPage(1)
        }}
        onExport={
          canAccessTogether(
            authAccount,
            ['DESIGN:EXPORT_PSD', 'DESIGN:LIST_PSD'],
            true,
            selectedSellerId ? { scopeType: 'shop', scopeId: selectedSellerId } : undefined,
          )
            ? () => exportMutation.mutate(tableFilters)
            : undefined
        }
        isExporting={exportMutation.isPending}
        exportDisabled={
          paginationTotal === 0 ||
          tasksQuery.isPending ||
          tasksQuery.isPlaceholderData ||
          listFailed ||
          search !== debouncedSearch ||
          etsyListingId !== debouncedEtsyListingId
        }
      />

      {summaryQuery.isError && (
        <FeedbackAlert
          type="warning"
          title={t('portal.design.summaryLoadFailed')}
          action={
            <Button onClick={() => void summaryQuery.refetch()} loading={summaryQuery.isFetching}>
              {t('common.retry')}
            </Button>
          }
        />
      )}
      <div className={styles.tableArea}>
        <CoreDataTable
          feedback={{ control: batch, query: tasksQuery }}
          fillViewport
          rowKey="id"
          columns={columns}
          serverSorting={{
            enabled: true,
            value: scaleSort,
            columns: { scaleFileSummary: { asc: 'asc', desc: 'desc' } },
            onChange: (value) => {
              setScaleSort(value)
              setPage(1)
            },
          }}
          dataSource={displayedTasks ?? []}
          loading={tasksQuery.isLoading || tasksQuery.isPlaceholderData}
          emptyText={t('portal.design.tasksEmpty')}
          error={
            listFailed ? (
              <FeedbackAlert
                type="error"
                title={t('portal.design.tasksLoadFailed')}
                action={
                  <Button onClick={() => void tasksQuery.refetch()} loading={tasksQuery.isFetching}>
                    {t('common.retry')}
                  </Button>
                }
              />
            ) : undefined
          }
          pagination={{
            current: page,
            pageSize,
            total: paginationTotal,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPageSize === pageSize ? nextPage : 1)
              setPageSize(nextPageSize)
            },
          }}
          scroll={{ x: activeTabKey === 'all' ? 1160 : 1340 }}
        />
      </div>

      <PsdTasksActionModals
        assignModalOpen={assignModalOpen}
        onCloseAssignModal={closeAssign}
        onConfirmAssign={() => {
          if (targetTaskId && selectedDesignerId && canConfirmAssignment) {
            assignMutation.mutate({ taskId: targetTaskId, designerId: selectedDesignerId })
          }
        }}
        selectedDesignerId={selectedDesignerId}
        onSelectDesignerId={setSelectedDesignerId}
        isLoadingAssignees={assigneesQuery.isFetching}
        assigneesError={assigneesQuery.isError}
        retryAssignees={() => void assigneesQuery.refetch()}
        designerOptions={designerOptions}
        isAssigning={assignMutation.isPending}
        isReassign={selectedTask?.status === 'ASSIGNED'}
        canConfirmAssignment={canConfirmAssignment}
        rejectModalOpen={taskDialog?.type === 'reject'}
        onCloseRejectModal={closeReject}
        onConfirmReject={() => {
          if (targetTaskId && rejectReason.trim()) {
            rejectMutation.mutate({ taskId: targetTaskId, reason: rejectReason.trim() })
          }
        }}
        rejectReason={rejectReason}
        onRejectReasonChange={setRejectReason}
        isRejecting={rejectMutation.isPending}
        reopenModalOpen={taskDialog?.type === 'reopen'}
        onCloseReopenModal={closeReopen}
        onConfirmReopen={() => {
          if (targetTaskId && reopenReason.trim()) {
            reopenMutation.mutate({ taskId: targetTaskId, reason: reopenReason.trim() })
          }
        }}
        reopenReason={reopenReason}
        onReopenReasonChange={setReopenReason}
        isReopening={reopenMutation.isPending}
        directPsdUpload={replace}
        uploadModalOpen={taskDialog?.type === 'upload'}
        onCloseUploadModal={closeUpload}
        onConfirmUpload={() => {
          if (targetTaskId && uploadFiles.length > 0) {
            setUploadProgress(0)
            submitMutation.mutate({
              taskId: targetTaskId,
              files: uploadFiles,
              note: uploadNote,
            })
          }
        }}
        uploadFiles={uploadFiles}
        onUploadFilesChange={setUploadFiles}
        uploadNote={uploadNote}
        onUploadNoteChange={setUploadNote}
        uploadProgress={uploadProgress}
        isSubmittingUpload={submitMutation.isPending}
        deleteModalOpen={taskDialog?.type === 'delete'}
        onCloseDeleteModal={closeDelete}
        onConfirmDelete={() => {
          if (targetTaskId) {
            deleteMutation.mutate(targetTaskId)
          }
        }}
        isDeleting={deleteMutation.isPending}
      />
    </section>
  )
}

export default PsdTasksPage
