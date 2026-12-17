import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { CheckOutlined, CloseOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Empty, Flex, Segmented, Space, Typography } from 'antd'
import dayjs from 'dayjs'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { useActionAccess } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/shared/constants/enum'
import { EmployeeAvatar, SectionCard, StatusTag, useFeedbackToast } from '@/shared/ui'

import {
  approveLeaveRequest,
  approveOvertimeRequest,
  getTeamHrWorkspace,
  type LeaveRequest,
  type OvertimeRequest,
  rejectLeaveRequest,
  rejectOvertimeRequest,
} from '../../api/hrTimeApi'
import styles from '../HrOperationsPage.module.scss'

export type TeamWorkspaceView = 'dashboard' | 'approvals' | 'members'

type Approval =
  | ({ requestKind: 'leave' } & LeaveRequest)
  | ({ requestKind: 'overtime' } & OvertimeRequest)

type ApprovalDecision = {
  approve: boolean
  item: Approval
}

const statusTone = (
  status: string,
): 'operational' | 'approved' | 'rejected' | 'cancelled' | 'pending' =>
  status === 'ACTIVE' || status === 'PRESENT'
    ? 'operational'
    : status === 'APPROVED'
      ? 'approved'
      : status === 'REJECTED'
        ? 'rejected'
        : status === 'CANCELLED'
          ? 'cancelled'
          : 'pending'

export const useTeamWorkspace = (view: TeamWorkspaceView, teamId?: string) => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const can = useActionAccess()
  const scope = teamId ? { scopeType: 'team', scopeId: teamId } : { scopeType: 'global' }
  const allowed = (code: string) => can(code, true, scope)
  const detailPath = (page: string) =>
    teamId ? `/hr/team/${page}?teamId=${encodeURIComponent(teamId)}` : `/hr/operations/${page}`

  const [rangeDays, setRangeDays] = useState<1 | 7 | 30>(7)
  const [decision, setDecision] = useState<ApprovalDecision>()

  const params = {
    dateKey: dayjs().format('YYYY-MM-DD'),
    month: dayjs().month() + 1,
    year: dayjs().year(),
    days: rangeDays,
    teamId,
  }

  const workspace = useQuery({
    queryKey: ['hr-workspace', 'team', params.dateKey, rangeDays, teamId],
    queryFn: () => getTeamHrWorkspace(params),
  })

  const decide = useMutation<
    LeaveRequest | OvertimeRequest,
    Error,
    { item: Approval; approve: boolean; reason?: string }
  >({
    mutationFn: ({ item, approve, reason: submittedReason }) => {
      const reason =
        submittedReason?.trim() ||
        (approve
          ? t('hrOperations.requests.decisionReasons.approve')
          : t('hrOperations.requests.decisionReasons.reject'))

      return item.requestKind === 'leave'
        ? approve
          ? approveLeaveRequest(item.id, { reason })
          : rejectLeaveRequest(item.id, { reason })
        : approve
          ? approveOvertimeRequest(item.id, { reason })
          : rejectOvertimeRequest(item.id, { reason })
    },
    onSuccess: () => {
      setDecision(undefined)
      toast('success', t('hrOperations.messages.updated'))
      void queryClient.invalidateQueries({ queryKey: ['hr-workspace', 'team'] })
    },
    onError: (error) => toast('error', t('hrOperations.messages.requestFailed'), error.message),
  })

  const data = workspace.data
  const attendance = data?.attendance.items ?? []
  const todayAttendance = attendance.filter((item) => item.workDateKey === params.dateKey)
  const presentCount = todayAttendance.filter((item) => item.status === 'PRESENT').length
  const exceptions = todayAttendance.filter(
    (item) => item.status !== 'PRESENT' || (item.checkInAt && !item.checkOutAt),
  ).length

  const approvals: Approval[] = [
    ...(data?.pendingLeaves.items ?? []).map((item) => ({
      ...item,
      requestKind: 'leave' as const,
    })),
    ...(data?.pendingOvertime.items ?? []).map((item) => ({
      ...item,
      requestKind: 'overtime' as const,
    })),
  ]

  const chartData = Array.from({ length: rangeDays }, (_, index) => {
    const date = dayjs(params.dateKey)
      .subtract(rangeDays - index - 1, 'day')
      .format('YYYY-MM-DD')
    const records = attendance.filter((item) => item.workDateKey === date)

    return {
      date,
      present: records.filter((item) => item.status === 'PRESENT' && item.lateMinutes === 0).length,
      late: records.filter((item) => item.lateMinutes > 0).length,
      exceptions: records.filter(
        (item) => item.status !== 'PRESENT' || (item.checkInAt && !item.checkOutAt),
      ).length,
    }
  })

  const openDecision = (item: Approval, approve: boolean) => setDecision({ item, approve })

  const decisionButtons = (item: Approval) => {
    const resource = item.requestKind === 'leave' ? 'HR_LEAVE' : 'HR_OVERTIME'
    const dashboard = view === 'dashboard'
    const type = dashboard ? 'primary' : 'text'
    const shape = dashboard ? 'circle' : 'default'
    return (
      <Space>
        {allowed(`${resource}:APPROVE`) && (
          <Button
            type={type}
            shape={shape}
            aria-label={t('hrOperations.team.approve')}
            icon={<CheckOutlined />}
            onClick={() => openDecision(item, true)}
          />
        )}
        {allowed(`${resource}:REJECT`) && (
          <Button
            type={type}
            shape={shape}
            danger
            aria-label={t('hrOperations.team.reject')}
            icon={<CloseOutlined />}
            onClick={() => openDecision(item, false)}
          />
        )}
      </Space>
    )
  }

  const closeDecision = () => setDecision(undefined)

  const submitDecision = (reason?: string) => {
    if (!decision) return
    decide.mutate({ ...decision, reason })
  }

  const pagination = {
    defaultPageSize: DEFAULT_PAGE_SIZE,
    pageSizeOptions: PAGE_SIZE_OPTIONS,
    hideOnSinglePage: false,
    showSizeChanger: true,
  }

  const attendanceCard = (
    <SectionCard title={t('hrOperations.team.attendance')}>
      {view === 'dashboard' ? (
        <div style={{ height: 240, width: '100%', marginBottom: 16 }}>
          <Flex justify="flex-end">
            <Segmented
              value={rangeDays}
              options={[1, 7, 30].map((value) => ({
                label: t('hrOperations.overview.days', { count: value }),
                value,
              }))}
              onChange={(value) => setRangeDays(value as 1 | 7 | 30)}
            />
          </Flex>

          {attendance.length > 0 ? (
            <ResponsiveContainer>
              <LineChart data={chartData} margin={{ top: 16, right: 8, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(value) => dayjs(value).format('DD/MM')} />
                <YAxis allowDecimals={false} />
                <RechartsTooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="present"
                  stroke="#52c41a"
                  name={t('hrOperations.team.present')}
                />
                <Line
                  type="monotone"
                  dataKey="late"
                  stroke="#faad14"
                  name={t('hrOperations.attendance.late')}
                />
                <Line
                  type="monotone"
                  dataKey="exceptions"
                  stroke="#ff4d4f"
                  name={t('hrOperations.team.exceptions')}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          )}
        </div>
      ) : (
        <CoreDataTable
          size="small"
          rowKey="id"
          loading={workspace.isLoading}
          dataSource={attendance}
          scroll={{ y: 'calc(100vh - 430px)' }}
          pagination={pagination}
          columns={[
            {
              title: t('hrOperations.common.employee'),
              render: (_, item) => item.employee?.fullName || item.employee?.employeeCode,
            },
            {
              title: t('hrOperations.common.status'),
              dataIndex: 'status',
              render: (value) => (
                <StatusTag status={statusTone(String(value))}>
                  {t(`hrOperations.attendance.statuses.${value}`, { defaultValue: value })}
                </StatusTag>
              ),
            },
            {
              title: t('hrOperations.attendance.in'),
              dataIndex: 'checkInAt',
              render: (value) => (value ? dayjs(value).format('HH:mm') : '-'),
            },
            {
              title: t('hrOperations.attendance.out'),
              dataIndex: 'checkOutAt',
              render: (value) => (value ? dayjs(value).format('HH:mm') : '-'),
            },
          ]}
        />
      )}

      {view === 'dashboard' && allowed('HR_ATTENDANCE:READ') && (
        <Button type="link" onClick={() => navigate(detailPath('attendance'))}>
          {t('hrOperations.navigation.open')}
        </Button>
      )}
    </SectionCard>
  )

  const approvalsCard = (
    <SectionCard title={t('hrOperations.team.approvals')}>
      {approvals.length ? (
        view === 'dashboard' ? (
          <div className={styles.stackList}>
            {approvals.slice(0, 5).map((item) => (
              <div key={`${item.requestKind}-${item.id}`} className={styles.surfaceRow}>
                <Space size="middle">
                  <EmployeeAvatar
                    name={item.employee?.fullName}
                    avatarUrl={item.employee?.avatarUrl}
                  />
                  <div>
                    <Typography.Text strong>
                      {item.employee?.fullName || item.employee?.employeeCode}
                    </Typography.Text>
                    <br />
                    <StatusTag status={item.requestKind === 'leave' ? 'pending' : 'warning'}>
                      {item.requestKind === 'leave'
                        ? item.leaveType
                        : t('hrOperations.team.overtime')}
                    </StatusTag>
                  </div>
                </Space>

                {decisionButtons(item)}
              </div>
            ))}
          </div>
        ) : (
          <CoreDataTable
            size="small"
            rowKey={(item) => `${item.requestKind}-${item.id}`}
            dataSource={approvals}
            scroll={{ y: 'calc(100vh - 430px)' }}
            pagination={pagination}
            columns={[
              {
                title: t('hrOperations.common.employee'),
                render: (_, item) => item.employee?.fullName || item.employee?.employeeCode,
              },
              {
                title: t('hrOperations.common.type'),
                render: (_, item) =>
                  item.requestKind === 'leave' ? item.leaveType : t('hrOperations.team.overtime'),
              },
              {
                title: t('hrOperations.common.reason'),
                dataIndex: 'reason',
              },
              {
                title: t('hrOperations.common.action'),
                align: 'center' as const,
                width: 96,
                render: (_, item) => decisionButtons(item),
              },
            ]}
          />
        )
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('hrOperations.team.noApprovals')}
        />
      )}

      {view === 'dashboard' && (allowed('HR_LEAVE:READ') || allowed('HR_OVERTIME:READ')) && (
        <Button type="link" onClick={() => navigate(detailPath('requests'))}>
          {t('hrOperations.navigation.open')}
        </Button>
      )}
    </SectionCard>
  )

  const directoryCard = (
    <SectionCard title={t('hrOperations.team.directory')}>
      <CoreDataTable
        size="small"
        rowKey="id"
        loading={workspace.isLoading}
        dataSource={data?.profiles.items}
        scroll={{ y: 'calc(100vh - 430px)' }}
        pagination={pagination}
        columns={[
          {
            title: t('hrOperations.common.employee'),
            render: (_, item) => (
              <Space>
                <EmployeeAvatar name={item.fullName} avatarUrl={item.avatarUrl} />
                <div>
                  <Typography.Text strong>{item.fullName}</Typography.Text>
                  <br />
                  <Typography.Text type="secondary">{item.employeeCode}</Typography.Text>
                </div>
              </Space>
            ),
          },
          {
            title: t('hrOperations.team.jobTitle'),
            dataIndex: 'jobTitle',
          },
          {
            title: t('hrOperations.common.status'),
            dataIndex: 'status',
            render: (value) => (
              <StatusTag status={statusTone(String(value))}>
                {t(`hr.statuses.${value}`, { defaultValue: value })}
              </StatusTag>
            ),
          },
        ]}
      />

      {view === 'dashboard' && allowed('HR_EMPLOYEES:LIST') && (
        <Button
          type="link"
          onClick={() =>
            navigate(
              teamId ? `/hr/team/members?teamId=${encodeURIComponent(teamId)}` : '/hr/team/members',
            )
          }
        >
          {t('hrOperations.navigation.open')}
        </Button>
      )}
    </SectionCard>
  )

  return [
    {
      t,
      data,
      presentCount,
      exceptions,
      approvalsCount: approvals.length,
      decision,
      closeDecision,
      submitDecision,
      decisionPending: decide.isPending,
      attendanceCard,
      approvalsCard,
      directoryCard,
    },
    {
      workspace,
      decide,
      rangeDays,
    },
  ] as const
}
