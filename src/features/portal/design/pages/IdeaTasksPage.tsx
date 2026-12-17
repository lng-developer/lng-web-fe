import { useDesignTaskAccess } from '../useDesignTaskAccess'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import { useActionAccess } from '@/shared/auth/permissions'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData, useSearchParams } from 'react-router-dom'
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  HistoryOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  UploadOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TableColumnsType, UploadFile } from 'antd'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { Button, Input, Popover, Select, Space, Tooltip, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { downloadMediaAsset } from '@/shared/media'
import {
  ConfirmDangerModal,
  EmployeeIdentity,
  FeedbackAlert,
  FileUpload,
  FormattedDateTime,
  PopupModal,
  ProductInfoCell,
  TableRowActions,
  TableTextCell,
  StatusTag,
  useBatchSearch,
  useDebouncedValue,
  useFeedbackToast,
} from '@/shared/ui'

import {
  approveDesignTask,
  assignDesignTask,
  createDesignTask,
  type CreateDesignTaskInput,
  deleteDesignTask,
  type DesignTask,
  formatTaskSeller,
  getTaskSellerIdentity,
  getDesignSummary,
  listDesignTasks,
  rejectDesignTask,
  startDesignTask,
  submitDesignTask,
  updateDesignTask,
  uploadDesignAsset,
} from '../api/designApi'
import { designKeys } from '../api/designKeys'
import { useDesignAssigneesQuery } from '../hooks'
import { DesignTaskProductImage } from '../components/DesignTaskProductImage'
import { DesignTaskToolbar } from '../components/DesignTaskToolbar'
import { getStatusTagTone } from '../constants/designTaskStatus'
import { CreateIdeaTaskModal } from './CreateIdeaTaskModal'
import styles from './IdeaTasksPage.module.scss'

const { Text } = Typography

const STATUS_TABS = [
  { key: 'all', titleKey: 'portal.design.tabs.all', status: undefined },
  { key: 'New', titleKey: 'portal.design.tabs.new', status: 'REQUESTED' },
  {
    key: 'Assigned',
    titleKey: 'portal.design.tabs.assigned',
    status: 'ASSIGNED',
  },
  {
    key: 'In Progress',
    titleKey: 'portal.design.tabs.inProgress',
    status: 'IN_PROGRESS',
  },
  {
    key: 'Uploaded',
    titleKey: 'portal.design.tabs.uploaded',
    status: 'SUBMITTED',
  },
  {
    key: 'QC Passed',
    titleKey: 'portal.design.tabs.qcPassed',
    status: 'APPROVED',
  },
  {
    key: 'QC Rejected',
    titleKey: 'portal.design.tabs.qcRejected',
    status: 'REJECTED',
  },
] as const

type TaskHistoryItem = { action?: string; status?: string; at?: string; createdAt?: string }

function formatEnumLabel(val?: string | null): string {
  if (!val) return ''
  return val
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function renderHistoryContent(history: TaskHistoryItem[], noHistory: string, updatedLabel: string) {
  if (!history || history.length === 0) {
    return (
      <div style={{ color: 'var(--ant-color-text-secondary)', padding: '4px 8px' }}>
        {noHistory}
      </div>
    )
  }
  return (
    <div style={{ maxHeight: 240, overflowY: 'auto', padding: '4px 0' }}>
      {history.map((item, idx) => (
        <div key={idx} style={{ marginBottom: 8, minWidth: 180 }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ color: 'var(--ant-color-success)', fontSize: 14 }}>➔</span>
            <span style={{ fontWeight: 500 }}>
              {item.action || (item.status ? formatEnumLabel(item.status) : updatedLabel)}
            </span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--ant-color-text-tertiary)', marginLeft: 16 }}>
            <FormattedDateTime
              value={item.at || item.createdAt}
              format="YYYY-MM-DD HH:mm"
              showRelative={false}
              showTooltip={false}
              fallback="-"
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function IdeaTasksPage() {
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
  const canTask = useDesignTaskAccess()
  const actionRbac = useAuthStore((state) => state.account?.actionRbac)
  const canWrite = permissions.has('DESIGN:WRITE')
  const canWork = permissions.has('DESIGN:WORK') || permissions.has('DESIGN:WRITE')
  const canReview = permissions.has('DESIGN:REVIEW') || permissions.has('DESIGN:WRITE')

  const queryClient = useQueryClient()
  const toast = useFeedbackToast()

  const [searchParams] = useSearchParams()
  const rawSalesChannel = searchParams.get('salesChannelCode')?.toLowerCase()
  const salesChannelCode: 'AMAZON' | 'ETSY' | undefined =
    rawSalesChannel === 'amazon' ? 'AMAZON' : rawSalesChannel === 'etsy' ? 'ETSY' : undefined

  const [page, setPage] = useZonedPage()
  const [prevChannel, setPrevChannel] = useState(salesChannelCode)
  if (prevChannel !== salesChannelCode) {
    setPrevChannel(salesChannelCode)
    setPage(1)
  }

  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [activeTabKey, setActiveTabKey] = useState<string>('all')
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const onSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }
  const batch = useBatchSearch({
    search: search && debouncedSearch,
    onSearchChange,
    fields: ['sku', 'asin', 'listingId'],
  })

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<DesignTask | null>(null)

  const [deleteTaskId, setDeleteTaskId] = useState<string>()
  const [assignModalOpen, setAssignModalOpen] = useState(false)
  const [targetTaskId, setTargetTaskId] = useState<string | null>(null)
  const [selectedDesignerId, setSelectedDesignerId] = useState<string>()

  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')

  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([])
  const [uploadNote, setUploadNote] = useState('')

  const activeTabConfig = useMemo(
    () => STATUS_TABS.find((tab) => tab.key === activeTabKey) || STATUS_TABS[0],
    [activeTabKey],
  )

  const summaryParams = {
    taskType: 'IDEA' as const,
    salesChannelCode,
    ...batch.params,
    search: batch.params.batchSearch || !search ? undefined : debouncedSearch || undefined,
    dateFrom: batch.allTime ? undefined : dates.dateFrom,
    dateTo: batch.allTime ? undefined : dates.dateTo,
  }
  const queryParams = {
    ...summaryParams,
    page,
    limit: pageSize,
    status: activeTabConfig.status,
  }

  const tasksQuery = useQuery({
    queryKey: designKeys.list(queryParams),
    queryFn: ({ signal }) => listDesignTasks(queryParams, signal),
    staleTime: 15_000,
  })

  const summaryQuery = useQuery({
    queryKey: designKeys.summary(summaryParams),
    queryFn: ({ signal }) => getDesignSummary(summaryParams, signal),
    staleTime: 15_000,
  })

  const assigneesQuery = useDesignAssigneesQuery({
    enabled: can('DESIGN:LIST_ASSIGNEES', canWrite) && assignModalOpen,
  })

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: designKeys.lists() })
    void queryClient.invalidateQueries({ queryKey: designKeys.summaries() })
  }, [queryClient])

  const createMutation = useMutation({
    mutationFn: (payload: CreateDesignTaskInput) =>
      editingTask ? updateDesignTask(editingTask.id, payload) : createDesignTask(payload),
    onSuccess: () => {
      toast(
        'success',
        editingTask ? t('portal.design.updated') : t('portal.design.ideaLabels.created'),
      )
      setCreateModalOpen(false)
      setEditingTask(null)
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.actionFailed')
      toast('error', msg)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => deleteDesignTask(taskId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.deleted'))
      setDeleteTaskId(undefined)
      if (tasksQuery.data?.items.length === 1 && page > 1) setPage(page - 1)
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.deleteFailed')
      toast('error', msg)
    },
  })

  const assignMutation = useMutation({
    mutationFn: ({ taskId, designerId }: { taskId: string; designerId: string }) =>
      assignDesignTask(taskId, designerId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.assigned'))
      setAssignModalOpen(false)
      setSelectedDesignerId(undefined)
      setTargetTaskId(null)
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.assignFailed')
      toast('error', msg)
    },
  })

  const startMutation = useMutation({
    mutationFn: (taskId: string) => startDesignTask(taskId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.started'))
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.startFailed')
      toast('error', msg)
    },
  })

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
      const uploadedAssets = await Promise.all(
        files.filter((f) => f.originFileObj).map((f) => uploadDesignAsset(f.originFileObj as File)),
      )
      return submitDesignTask(
        taskId,
        uploadedAssets.map((a) => a.id),
        note,
      )
    },
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.uploaded'))
      setUploadModalOpen(false)
      setUploadFiles([])
      setUploadNote('')
      setTargetTaskId(null)
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.submitFailed')
      toast('error', msg)
    },
  })

  const approveMutation = useMutation({
    mutationFn: ({ taskId, assetId }: { taskId: string; assetId: string }) =>
      approveDesignTask(taskId, assetId),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.approved'))
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.approveFailed')
      toast('error', msg)
    },
  })

  const rejectMutation = useMutation({
    mutationFn: ({ taskId, reason }: { taskId: string; reason: string }) =>
      rejectDesignTask(taskId, reason),
    onSuccess: () => {
      toast('success', t('portal.design.psdFeedback.rejected'))
      setRejectModalOpen(false)
      setRejectReason('')
      setTargetTaskId(null)
      invalidate()
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : t('portal.design.rejectFailed')
      toast('error', msg)
    },
  })

  const summary =
    summaryQuery.isFetching || summaryQuery.isError || search !== debouncedSearch
      ? undefined
      : summaryQuery.data
  const displayedTasks = tasksQuery.data?.items ?? []
  const paginationTotal = tasksQuery.data?.pagination?.total ?? displayedTasks.length

  const columns = useMemo<TableColumnsType<DesignTask>>(() => {
    const baseColumns: TableColumnsType<DesignTask> = [
      {
        title: t('portal.design.taskTypes.IDEA'),
        key: 'idea',
        width: 290,
        render: (_, record) => (
          <ProductInfoCell
            image={<DesignTaskProductImage task={record} alt={record.title} />}
            title={<TableTextCell strong value={record.title || record.brief} maxWidth="100%" />}
            details={
              <TableTextCell
                secondary
                value={record.productType || record.listing?.productTypeName}
                maxWidth="100%"
              />
            }
          />
        ),
      },
      {
        title: t('common.description'),
        key: 'description',
        width: 240,
        render: (_, record) => (
          <div>
            <Typography.Paragraph
              ellipsis={{ rows: 2, tooltip: record.description || record.note }}
              style={{ margin: 0 }}
            >
              {record.description || record.note || '-'}
            </Typography.Paragraph>
            {record.referenceLink && (
              <a
                href={record.referenceLink}
                target="_blank"
                rel="noreferrer"
                className={styles.linkText}
              >
                {record.referenceLink}
              </a>
            )}
          </div>
        ),
      },
      {
        title: t('common.status', { defaultValue: 'Status' }),
        key: 'status',
        width: 160,
        render: (_, record) => (
          <Space orientation="vertical" size={2}>
            <Space size={6} align="center">
              <StatusTag status={getStatusTagTone(record.status)}>
                {t(`portal.design.statuses.${record.status}`, {
                  defaultValue: formatEnumLabel(record.status),
                })}
              </StatusTag>
              <Popover
                trigger={['hover', 'focus']}
                placement="bottomLeft"
                title={t('portal.design.taskHistory')}
                content={renderHistoryContent(
                  (record as { history?: TaskHistoryItem[] }).history || [],
                  t('portal.design.noHistory'),
                  t('common.updated'),
                )}
                arrow={false}
              >
                <Button
                  type="text"
                  size="small"
                  aria-label={t('portal.design.taskHistory')}
                  icon={<HistoryOutlined />}
                />
              </Popover>
            </Space>
            <FormattedDateTime value={record.createdAt} showRelative={false} />
          </Space>
        ),
      },
      {
        title: t('portal.design.assignedTo', { defaultValue: 'Assigned' }),
        key: 'assignedDesigner',
        width: 160,
        render: (_, record) =>
          record.assignedDesigner ? (
            <EmployeeIdentity
              size="small"
              mode="code"
              name={record.assignedDesigner.fullName}
              employeeCode={
                (record.assignedDesigner as { employeeCode?: string | null })?.employeeCode
              }
              avatarUrl={record.assignedDesigner.avatarUrl}
            />
          ) : (
            <Text type="secondary">
              {t('portal.design.unassigned', { defaultValue: 'Unassigned' })}
            </Text>
          ),
      },
      {
        title: t('portal.design.seller', { defaultValue: 'Seller' }),
        key: 'seller',
        width: 150,
        render: (_, record) => {
          const seller = getTaskSellerIdentity(record)
          if (seller?.name || seller?.employeeCode) {
            return (
              <EmployeeIdentity
                size="small"
                mode="code"
                name={seller.name}
                employeeCode={seller.employeeCode}
                avatarUrl={seller.avatarUrl}
              />
            )
          }
          const sellerName = formatTaskSeller(record)
          return sellerName === '-' ? '-' : <Text>{sellerName}</Text>
        },
      },
      {
        title: t('common.actions', { defaultValue: 'Actions' }),
        key: 'actions',
        width: 160,
        fixed: 'right',
        render: (_, record) => {
          const latestAsset = record.latestSubmission?.assets?.[0]
          const isAssignedWorker = record.assignedDesignerId === account.account.id
          const canAssign =
            canTask(record, 'DESIGN:ASSIGN', canWrite) &&
            ['REQUESTED', 'OPEN', 'ASSIGNED'].includes(record.status)
          const approved =
            record.status === 'APPROVED' ||
            record.approvedAssetId ||
            record.latestSubmission?.approvedAssetId
          const actions: {
            key: string
            label: string
            icon: ReactNode
            danger?: boolean
            disabled?: boolean
            onClick: () => void
          }[] = []
          if (canAssign)
            actions.push({
              key: 'assign',
              label: t('portal.design.assignDesigner'),
              icon: <UserAddOutlined />,
              onClick: () => {
                setTargetTaskId(record.id)
                setSelectedDesignerId(record.assignedDesignerId || undefined)
                setAssignModalOpen(true)
              },
            })
          if (
            canTask(record, 'DESIGN:START', canWork) &&
            isAssignedWorker &&
            record.status === 'ASSIGNED'
          )
            actions.push({
              key: 'start',
              label: t('portal.design.start'),
              icon: <PlayCircleOutlined />,
              onClick: () => startMutation.mutate(record.id),
            })
          if (
            canTask(record, 'DESIGN:UPLOAD_ASSET', true) &&
            canTask(record, 'DESIGN:SUBMIT', canWork) &&
            isAssignedWorker &&
            (record.status === 'IN_PROGRESS' || record.status === 'REJECTED')
          )
            actions.push({
              key: 'upload',
              label: t('portal.design.finishedPsdUpload'),
              icon: <UploadOutlined />,
              onClick: () => {
                setTargetTaskId(record.id)
                setUploadModalOpen(true)
              },
            })
          const downloadUrl = latestAsset?.downloadUrl
          if (canTask(record, 'MEDIA:DOWNLOAD', true) && downloadUrl)
            actions.push({
              key: 'download',
              label: t('portal.design.ideaLabels.downloadPsd'),
              icon: <DownloadOutlined />,
              onClick: () =>
                void downloadMediaAsset(
                  downloadUrl,
                  latestAsset.originalFilename ?? undefined,
                ).catch(() => toast('error', t('common.downloadFailed'))),
            })
          if (record.status === 'SUBMITTED' && canTask(record, 'DESIGN:APPROVE', canReview))
            actions.push({
              key: 'approve',
              label: t('portal.design.ideaLabels.qcPass'),
              disabled: !latestAsset?.id,
              icon: <CheckCircleOutlined style={{ color: 'var(--ant-color-success)' }} />,
              onClick: () =>
                latestAsset?.id &&
                approveMutation.mutate({ taskId: record.id, assetId: latestAsset.id }),
            })
          if (record.status === 'SUBMITTED' && canTask(record, 'DESIGN:REJECT', canReview))
            actions.push({
              key: 'reject',
              label: t('portal.design.ideaLabels.qcReject'),
              danger: true,
              icon: <CloseCircleOutlined aria-hidden />,
              onClick: () => {
                setTargetTaskId(record.id)
                setRejectModalOpen(true)
              },
            })
          // Action RBAC has no generic PATCH /design/tasks/:id endpoint.
          if (!actionRbac && canWrite) {
            actions.push({
              key: 'edit',
              label: t('portal.design.ideaLabels.editTask'),
              icon: <EditOutlined />,
              onClick: () => {
                setEditingTask(record)
                setCreateModalOpen(true)
              },
            })
          }
          if (canTask(record, 'DESIGN:DELETE', canWrite) && !approved) {
            actions.push({
              key: 'delete',
              label: t('common.delete'),
              icon: <DeleteOutlined />,
              danger: true,
              onClick: () => setDeleteTaskId(record.id),
            })
          }
          return (
            <TableRowActions more={actions.slice(3)}>
              {actions.slice(0, 3).map(({ key, label, ...button }) => (
                <Tooltip key={key} title={label}>
                  <Button aria-label={label} type="text" size="small" {...button} />
                </Tooltip>
              ))}
            </TableRowActions>
          )
        },
      },
    ]

    return baseColumns
  }, [
    account.account.id,
    actionRbac,
    canTask,
    canReview,
    canWork,
    canWrite,
    approveMutation,
    startMutation,
    t,
    toast,
  ])

  return (
    <section className={styles.page}>
      <WorkspaceRefresh
        queries={[tasksQuery, summaryQuery]}
        disabled={search !== debouncedSearch}
      />
      <DesignTaskToolbar
        tabs={STATUS_TABS}
        activeTabKey={activeTabKey}
        onTabChange={(key) => {
          setActiveTabKey(key)
          setPage(1)
        }}
        summary={summary}
        label={t('portal.design.filters')}
        placeholder={t('common.search')}
        search={search}
        batch={batch}
        batchMatched={tasksQuery.isPlaceholderData ? undefined : tasksQuery.data?.batchMatched}
        onSearchChange={onSearchChange}
        timeZone={timeZone}
        dateRange={dates}
        onDateRangeChange={(value) => {
          batch.selectDate()
          setDates(value)
          setPage(1)
        }}
        onClear={() => {
          batch.clear()
          setSearch('')
          setDates({})
          setPage(1)
        }}
        action={
          can('DESIGN:CREATE', canWrite) ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingTask(null)
                setCreateModalOpen(true)
              }}
            >
              {t('portal.design.createIdeaTask', { defaultValue: 'Create Task' })}
            </Button>
          ) : null
        }
      />

      {summaryQuery.isError && (
        <FeedbackAlert
          type="warning"
          title={t('portal.design.summaryLoadFailed')}
          action={
            <Button size="small" onClick={() => void summaryQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      )}

      <div className={styles.tableArea}>
        <CoreDataTable
          feedback={{ control: batch, query: tasksQuery }}
          fillViewport
          error={
            tasksQuery.isError ? (
              <FeedbackAlert
                type="error"
                title={t('portal.design.tasksLoadFailed')}
                action={
                  <Button size="small" onClick={() => void tasksQuery.refetch()}>
                    {t('common.retry')}
                  </Button>
                }
              />
            ) : undefined
          }
          emptyText={t('portal.design.tasksEmpty')}
          rowKey="id"
          columns={columns}
          dataSource={displayedTasks}
          loading={tasksQuery.isLoading}
          pagination={{
            current: page,
            pageSize,
            total: paginationTotal,
            showSizeChanger: true,
            onChange: (p, ps) => {
              setPage(p)
              setPageSize(ps)
            },
          }}
          scroll={{ x: 1160 }}
        />
      </div>

      <CreateIdeaTaskModal
        open={createModalOpen}
        initialData={editingTask}
        saving={createMutation.isPending}
        onClose={() => {
          setCreateModalOpen(false)
          setEditingTask(null)
        }}
        onSubmit={(values) => createMutation.mutate(values)}
      />

      <ConfirmDangerModal
        open={Boolean(deleteTaskId)}
        title={t('portal.design.ideaLabels.deleteTitle')}
        description={t('portal.design.ideaLabels.deleteDescription')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTaskId(undefined)}
        onConfirm={() => {
          if (deleteTaskId) deleteMutation.mutate(deleteTaskId)
        }}
      />

      {/* Assign Designer Modal */}
      <PopupModal
        open={assignModalOpen}
        title={t('portal.design.assignDesigner')}
        okText={t('portal.design.assign')}
        okButtonProps={{
          disabled: !selectedDesignerId || assigneesQuery.isError || assigneesQuery.isFetching,
        }}
        confirmLoading={assignMutation.isPending}
        onCancel={() => {
          setAssignModalOpen(false)
          setTargetTaskId(null)
          setSelectedDesignerId(undefined)
        }}
        onOk={() => {
          if (targetTaskId && selectedDesignerId) {
            assignMutation.mutate({ taskId: targetTaskId, designerId: selectedDesignerId })
          }
        }}
      >
        <div style={{ padding: '16px 0' }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('portal.design.selectDesigner')}
          </Text>
          {assigneesQuery.isError && (
            <FeedbackAlert
              type="error"
              title={t('portal.design.assigneesLoadFailed')}
              action={
                <Button onClick={() => void assigneesQuery.refetch()}>{t('common.retry')}</Button>
              }
            />
          )}
          <Select
            style={{ width: '100%' }}
            placeholder={t('portal.design.selectDesigner')}
            aria-label={t('portal.design.selectDesigner')}
            loading={assigneesQuery.isFetching}
            value={selectedDesignerId}
            onChange={(val) => setSelectedDesignerId(val)}
            options={(assigneesQuery.data || []).map((a) => ({
              label: a.fullName || a.name || a.id,
              value: a.id,
            }))}
          />
        </div>
      </PopupModal>

      {/* Reject Reason Modal */}
      <PopupModal
        open={rejectModalOpen}
        title={t('portal.design.psdDialogs.rejectTitle')}
        okText={t('portal.design.reject')}
        okButtonProps={{ danger: true, disabled: !rejectReason.trim() }}
        confirmLoading={rejectMutation.isPending}
        onCancel={() => {
          setRejectModalOpen(false)
          setTargetTaskId(null)
          setRejectReason('')
        }}
        onOk={() => {
          if (targetTaskId) {
            rejectMutation.mutate({ taskId: targetTaskId, reason: rejectReason.trim() })
          }
        }}
      >
        <div style={{ padding: '16px 0' }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>
            {t('portal.design.rejectReason')}
          </Text>
          <Input.TextArea
            rows={3}
            maxLength={1000}
            placeholder={t('portal.design.psdDialogs.rejectReasonPlaceholder')}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </div>
      </PopupModal>

      {/* Upload Finished Modal */}
      <PopupModal
        open={uploadModalOpen}
        title={t('portal.design.finishedPsdUpload')}
        okText={t('portal.design.submit')}
        okButtonProps={{ disabled: !uploadFiles[0]?.originFileObj }}
        confirmLoading={submitMutation.isPending}
        onCancel={() => {
          setUploadModalOpen(false)
          setTargetTaskId(null)
          setUploadFiles([])
          setUploadNote('')
        }}
        onOk={() => {
          if (targetTaskId && uploadFiles.length > 0) {
            submitMutation.mutate({
              taskId: targetTaskId,
              files: uploadFiles,
              note: uploadNote,
            })
          }
        }}
      >
        <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FileUpload
            title={t('portal.design.finishedPsdUpload')}
            description={t('portal.design.finishedPsdUploadHint')}
            accept=".psd,.zip,.png,.jpg,.jpeg"
            maxCount={1}
            fileList={uploadFiles}
            onChange={({ fileList }) => setUploadFiles(fileList)}
          />
          <Input.TextArea
            rows={2}
            placeholder={t('portal.design.psdDialogs.uploadNotePlaceholder')}
            value={uploadNote}
            onChange={(e) => setUploadNote(e.target.value)}
          />
        </div>
      </PopupModal>
    </section>
  )
}

export default IdeaTasksPage
