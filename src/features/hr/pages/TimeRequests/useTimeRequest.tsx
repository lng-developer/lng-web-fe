import { useActionAccess } from '@/shared/auth/permissions'
import { type ReactNode, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  CheckOutlined,
  CloseOutlined,
  EditOutlined,
  FieldTimeOutlined,
  RestOutlined,
  StopOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Space, type TabsProps, Tag, Tooltip, Typography } from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { getPermissions } from '@/shared/auth/session'
import { DEFAULT_TABLE_PAGINATION } from '@/shared/constants/enum'
import { SectionCard, StatusTag } from '@/shared/ui'
import { useFeedbackToast } from '@/shared/ui/useFeedbackToast'

import {
  approveLeaveRequest,
  approveOvertimeRequest,
  cancelLeaveRequest,
  cancelOvertimeRequest,
  type LeaveRequest,
  listLeaveRequests,
  listMyLeaveBalances,
  listMyLeaveRequests,
  listMyOvertimeRequests,
  listOvertimeRequests,
  type OvertimeRequest,
  rejectLeaveRequest,
  rejectOvertimeRequest,
} from '../../api/hrTimeApi'
import { type TimeRequestKind } from '../TimeRequestEditorModal'
import {
  getTimeRequestAccess,
  getTimeRequestParams,
  type TimeRequestWorkspace,
} from './timeRequestAccess'

type Editor = {
  kind: TimeRequestKind
  request?: LeaveRequest | OvertimeRequest
}

type DecisionAction = 'approve' | 'reject' | 'cancel'

type Decision = {
  action: Exclude<DecisionAction, 'cancel'>
  kind: TimeRequestKind
  request: LeaveRequest | OvertimeRequest
}

const statusTone = (status: string): 'approved' | 'rejected' | 'cancelled' | 'pending' =>
  status === 'APPROVED'
    ? 'approved'
    : status === 'REJECTED'
      ? 'rejected'
      : status === 'CANCELLED'
        ? 'cancelled'
        : 'pending'

export const useTimeRequest = (workspace: TimeRequestWorkspace = 'personal', teamId?: string) => {
  const { t } = useTranslation()
  const permissions = getPermissions()
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const targetId = searchParams.get('resourceId')
  const targetKind = searchParams.get('kind') === 'overtime' ? 'overtime' : 'leave'
  const reviewTarget = searchParams.get('review') === '1'
  const can = useActionAccess()
  const targetResource = targetKind === 'leave' ? 'HR_LEAVE' : 'HR_OVERTIME'
  const canReadTarget = can(`${targetResource}:${reviewTarget ? 'READ' : 'READ_SELF'}`, true)

  const [editor, setEditor] = useState<Editor>()
  const [localDetail, setDetail] = useState<Editor>()
  const target = useQuery<{ items: Array<LeaveRequest | OvertimeRequest> }>({
    queryKey: ['hr-time', 'notification-target', targetKind, targetId, reviewTarget],
    queryFn: () => {
      const params = { requestId: targetId!, limit: 1 }
      if (targetKind === 'leave')
        return reviewTarget ? listLeaveRequests(params) : listMyLeaveRequests(params)
      return reviewTarget ? listOvertimeRequests(params) : listMyOvertimeRequests(params)
    },
    enabled: Boolean(targetId) && canReadTarget,
    retry: false,
  })
  const detail: Editor | undefined = targetId
    ? canReadTarget && target.data?.items[0]
      ? { kind: targetKind, request: target.data.items[0] }
      : undefined
    : localDetail
  const [decision, setDecision] = useState<Decision>()

  const legacy = getTimeRequestAccess(permissions, workspace)
  const canLeaveWrite = can('HR_LEAVE:CREATE_SELF', legacy.canLeaveWrite)
  const canOvertimeWrite = can('HR_OVERTIME:CREATE_SELF', legacy.canOvertimeWrite)
  const canLeaveApprove = can('HR_LEAVE:APPROVE', legacy.canLeaveApprove)
  const canOvertimeApprove = can('HR_OVERTIME:APPROVE', legacy.canOvertimeApprove)
  const managerLeave = workspace !== 'personal' && can('HR_LEAVE:READ', legacy.managerLeave)
  const managerOvertime =
    workspace !== 'personal' && can('HR_OVERTIME:READ', legacy.managerOvertime)

  const year = dayjs().year()
  const requestParams = getTimeRequestParams(workspace, teamId)
  const teamReady = workspace !== 'team' || Boolean(requestParams)

  const balances = useQuery({
    queryKey: ['hr-time', 'leave-balances', year],
    queryFn: listMyLeaveBalances,
    enabled: can('HR_LEAVE_BALANCES:READ_SELF', true),
  })

  const leaves = useQuery({
    queryKey: ['hr-time', workspace, 'leave-requests', year, teamId],
    queryFn: () =>
      managerLeave ? listLeaveRequests(requestParams!) : listMyLeaveRequests({ limit: 100 }),
    enabled: teamReady && (managerLeave || can('HR_LEAVE:READ_SELF', true)),
  })

  const overtime = useQuery({
    queryKey: ['hr-time', workspace, 'overtime-requests', year, teamId],
    queryFn: () =>
      managerOvertime
        ? listOvertimeRequests(requestParams!)
        : listMyOvertimeRequests({ limit: 100 }),
    enabled: teamReady && (managerOvertime || can('HR_OVERTIME:READ_SELF', true)),
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['hr-time'] })

  const decide = useMutation<
    unknown,
    Error,
    { kind: TimeRequestKind; action: DecisionAction; id: string; reason?: string }
  >({
    mutationFn: ({ kind, action, id, reason: submittedReason }) => {
      if (action === 'cancel') {
        return kind === 'leave' ? cancelLeaveRequest(id) : cancelOvertimeRequest(id)
      }

      const reason =
        submittedReason?.trim() ||
        (action === 'approve'
          ? t('hrOperations.requests.decisionReasons.approve')
          : t('hrOperations.requests.decisionReasons.reject'))

      if (kind === 'leave') {
        return action === 'approve'
          ? approveLeaveRequest(id, { reason })
          : rejectLeaveRequest(id, { reason })
      }

      return action === 'approve'
        ? approveOvertimeRequest(id, { reason })
        : rejectOvertimeRequest(id, { reason })
    },
    onSuccess: () => {
      setDecision(undefined)
      toast('success', t('hrOperations.messages.updated'))
      void refresh()
    },
    onError: (error) => toast('error', t('hrOperations.messages.requestFailed'), error.message),
  })

  const pendingLeaves = (leaves.data?.items ?? []).filter(
    (item) => item.status === 'PENDING',
  ).length

  const pendingOvertime = (overtime.data?.items ?? []).filter(
    (item) => item.status === 'PENDING',
  ).length

  const approvedLeaves = (leaves.data?.items ?? []).filter(
    (item) => item.status === 'APPROVED',
  ).length

  const approvedOvertime = (overtime.data?.items ?? []).filter(
    (item) => item.status === 'APPROVED',
  ).length

  const totalApproved = approvedLeaves + approvedOvertime

  const availableLeaveUnits = (balances.data ?? []).reduce(
    (sum, item) => sum + (item.availableUnits ?? 0),
    0,
  )

  const totalRequests = (leaves.data?.items.length ?? 0) + (overtime.data?.items.length ?? 0)

  const date = (value: string) => dayjs(value).format('DD/MM/YYYY')

  const requestStatus = (value: string) =>
    t(`hrOperations.requests.statuses.${value}`, { defaultValue: value })

  const leaveType = (value: string) =>
    t(`hrOperations.requests.leaveTypes.${value}`, { defaultValue: value })

  const handleDecision = (kind: TimeRequestKind, action: DecisionAction, id: string) => {
    decide.mutate({ kind, action, id })
  }

  const openDecision = (
    kind: TimeRequestKind,
    action: Exclude<DecisionAction, 'cancel'>,
    request: LeaveRequest | OvertimeRequest,
  ) => setDecision({ kind, action, request })

  const closeDecision = () => setDecision(undefined)

  const submitDecision = (reason?: string) => {
    if (!decision) return
    decide.mutate({
      kind: decision.kind,
      action: decision.action,
      id: decision.request.id,
      reason,
    })
  }

  const openCreateEditor = (kind: TimeRequestKind) => setEditor({ kind })

  const openEditEditor = (kind: TimeRequestKind, request: LeaveRequest | OvertimeRequest) =>
    setEditor({ kind, request })

  const openDetail = (kind: TimeRequestKind, request: LeaveRequest | OvertimeRequest) =>
    setDetail({ kind, request })

  const closeEditor = () => setEditor(undefined)

  const closeDetail = () => {
    setDetail(undefined)
    const next = new URLSearchParams(searchParams)
    next.delete('resourceId')
    next.delete('kind')
    next.delete('review')
    setSearchParams(next, { replace: true })
  }

  const renderStatus = (value: string) => (
    <StatusTag status={statusTone(value)}>{requestStatus(value)}</StatusTag>
  )

  const renderAction = (label: string, icon: ReactNode, onClick: () => void, danger = false) => (
    <Tooltip title={label}>
      <Button type="text" danger={danger} aria-label={label} icon={icon} onClick={onClick} />
    </Tooltip>
  )

  const renderRequestActions = (kind: TimeRequestKind, item: LeaveRequest | OvertimeRequest) => {
    const actions: ReactNode[] = []

    if (item.capabilities?.edit) {
      actions.push(
        renderAction(t('hrOperations.common.edit'), <EditOutlined key="edit" />, () =>
          openEditEditor(kind, item),
        ),
      )
    }

    if (item.capabilities?.approve) {
      actions.push(
        renderAction(t('hrOperations.team.approve'), <CheckOutlined key="approve" />, () =>
          openDecision(kind, 'approve', item),
        ),
      )
    }

    if (item.capabilities?.reject) {
      actions.push(
        renderAction(
          t('hrOperations.team.reject'),
          <CloseOutlined key="reject" />,
          () => openDecision(kind, 'reject', item),
          true,
        ),
      )
    }

    if (item.capabilities?.cancel) {
      actions.push(
        renderAction(
          t('hrOperations.common.cancel'),
          <StopOutlined key="cancel" />,
          () => handleDecision(kind, 'cancel', item.id),
          true,
        ),
      )
    }

    if (actions.length === 0) return null

    return (
      <Space size={2} onClick={(event) => event.stopPropagation()}>
        {actions}
      </Space>
    )
  }

  const tabItems: TabsProps['items'] = [
    {
      key: 'leave-requests',
      label: (
        <span>
          <RestOutlined style={{ marginRight: 6 }} />
          {t('hrOperations.requests.tabs.leave', {
            count: leaves.data?.items.length ?? 0,
          })}
        </span>
      ),
      children: (
        <SectionCard title={t('hrOperations.requests.leave')}>
          <CoreDataTable
            size="small"
            rowKey="id"
            loading={leaves.isLoading}
            dataSource={leaves.data?.items}
            onRow={(item) => ({
              onClick: () => openDetail('leave', item),
            })}
            scroll={{ y: 'calc(100vh - 360px)' }}
            pagination={DEFAULT_TABLE_PAGINATION}
            columns={[
              {
                title: t('hrOperations.common.employee'),
                render: (_, item: LeaveRequest) => (
                  <Typography.Text strong>
                    {item.employee?.fullName ||
                      item.employee?.employeeCode ||
                      t('hrOperations.common.me')}
                  </Typography.Text>
                ),
              },
              {
                title: t('hrOperations.requests.time'),
                render: (_, item: LeaveRequest) => (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {t('hrOperations.requests.dateRange', {
                      from: date(item.startDateKey),
                      to: date(item.endDateKey),
                    })}
                  </Typography.Text>
                ),
              },
              {
                title: t('hrOperations.common.type'),
                dataIndex: 'leaveType',
                render: (value: string) => <Tag color="purple">{leaveType(value)}</Tag>,
              },
              {
                title: t('hrOperations.common.status'),
                dataIndex: 'status',
                render: renderStatus,
              },
              {
                title: t('hrOperations.common.action'),
                align: 'center' as const,
                width: 100,
                render: (_, item: LeaveRequest) => renderRequestActions('leave', item) ?? '—',
              },
            ]}
          />
        </SectionCard>
      ),
    },
    {
      key: 'overtime-requests',
      label: (
        <span>
          <FieldTimeOutlined style={{ marginRight: 6 }} />
          {t('hrOperations.requests.tabs.overtime', {
            count: overtime.data?.items.length ?? 0,
          })}
        </span>
      ),
      children: (
        <SectionCard title={t('hrOperations.requests.overtime')}>
          <CoreDataTable
            size="small"
            rowKey="id"
            loading={overtime.isLoading}
            dataSource={overtime.data?.items}
            onRow={(item) => ({
              onClick: () => openDetail('overtime', item),
            })}
            scroll={{ y: 'calc(100vh - 360px)' }}
            pagination={DEFAULT_TABLE_PAGINATION}
            columns={[
              {
                title: t('hrOperations.common.employee'),
                render: (_, item: OvertimeRequest) => (
                  <Typography.Text strong>
                    {item.employee?.fullName ||
                      item.employee?.employeeCode ||
                      t('hrOperations.common.me')}
                  </Typography.Text>
                ),
              },
              {
                title: t('hrOperations.common.date'),
                dataIndex: 'workDateKey',
                render: (value: string) => <Tag color="blue">{date(value)}</Tag>,
              },
              {
                title: t('hrOperations.requests.time'),
                render: (_, item: OvertimeRequest) =>
                  `${item.plannedStartTime} - ${item.plannedEndTime}`,
              },
              {
                title: t('hrOperations.common.status'),
                dataIndex: 'status',
                render: renderStatus,
              },
              {
                title: t('hrOperations.common.action'),
                align: 'center' as const,
                width: 100,
                render: (_, item: OvertimeRequest) => renderRequestActions('overtime', item) ?? '—',
              },
            ]}
          />
        </SectionCard>
      ),
    },
  ]

  return [
    {
      t,
      targetUnavailable: targetId && (!canReadTarget || (!target.isPending && !detail)),
      toast,
      editor,
      setEditor,
      detail,
      decision,
      closeEditor,
      closeDetail,
      closeDecision,
      openEditEditor,
      openDetail,
      openCreateEditor,
      handleDecision,
      submitDecision,
      pendingLeaves,
      pendingOvertime,
      totalApproved,
      availableLeaveUnits,
      totalRequests,
      date,
      requestStatus,
      leaveType,
      tabItems,
      renderStatus,
      renderRequestActions,
    },
    {
      setDetail,
      queryClient,
      balances,
      decide,
      decisionPending: decide.isPending,
      leaves,
      overtime,
      canLeaveWrite,
      canOvertimeWrite,
      canLeaveApprove,
      canOvertimeApprove,
      managerLeave,
      managerOvertime,
    },
  ] as const
}
