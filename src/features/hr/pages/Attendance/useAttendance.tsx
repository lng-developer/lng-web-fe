import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form, Space, type TableProps, Tag, Typography } from 'antd'
import dayjs from 'dayjs'

import { getPermissions } from '@/shared/auth/session'
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from '@/shared/constants/enum'
import { formatDuration } from '@/shared/i18n/formatDuration'
import { StatusTag } from '@/shared/ui'
import { useFeedbackToast } from '@/shared/ui/useFeedbackToast'

import {
  adjustAttendance,
  type Attendance,
  checkIn,
  checkOut,
  listAttendance,
  listAttendanceMatrix,
  listMyAttendance,
} from '../../api/hrTimeApi'
import { useMyAttendanceToday } from '../../hooks/useMyAttendanceToday'
import { ATTENDANCE_TIME_ZONE } from './attendanceShift'
import { attendanceStatusLabel } from './attendanceStatusLabel'
import { roundWorkDayCount } from './roundWorkDayCount'

const attendanceStatusTone = (status: string): 'approved' | 'rejected' | 'pending' =>
  status === 'PRESENT' ? 'approved' : status === 'ABSENT' ? 'rejected' : 'pending'

export type AttendanceWorkspace = 'personal' | 'team' | 'operations'

type AttendanceAdjustment = {
  checkInAt: string | null
  checkOutAt: string | null
  reason: string
}

export const useAttendance = (
  workspace: AttendanceWorkspace = 'personal',
  teamId?: string,
  tableDate?: string | null,
  employeeCalendar?: { profileId: string; month: dayjs.Dayjs },
) => {
  const { t } = useTranslation()
  const permissions = new Set(getPermissions())
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const [form] = Form.useForm<AttendanceAdjustment>()

  const [month, setMonth] = useState(dayjs())
  const [adjusting, setAdjusting] = useState<Attendance>()

  const canRead = permissions.has('HR_ATTENDANCE:READ') || permissions.has('HR_ATTENDANCE:MANAGE')
  const canWrite = permissions.has('HR_ATTENDANCE:WRITE')
  const showTeamAttendance =
    workspace !== 'personal' && canRead && (workspace !== 'team' || Boolean(teamId))
  const canManage = workspace !== 'personal' && permissions.has('HR_ATTENDANCE:MANAGE')

  const params = {
    month: month.month() + 1,
    year: month.year(),
    ...(workspace === 'team' && teamId ? { teamId } : {}),
  }

  const range = {
    dateFrom: month.startOf('month').format('YYYY-MM-DD'),
    dateTo: month.endOf('month').format('YYYY-MM-DD'),
    limit: 1000,
    ...(workspace === 'team' && teamId ? { teamId } : {}),
  }

  // Prefetch or cache attendance matrix for team/operations workspace
  useQuery({
    queryKey: ['hr-time', workspace, 'attendance-matrix', params],
    queryFn: ({ signal }) => listAttendanceMatrix(params, signal),
    enabled: showTeamAttendance,
  })

  const records = useQuery({
    queryKey: ['hr-time', 'attendance', workspace, range],
    queryFn: ({ signal }) =>
      showTeamAttendance ? listAttendance(range, signal) : listMyAttendance(range, signal),
  })

  const calendarRange =
    workspace === 'operations' && showTeamAttendance && employeeCalendar
      ? {
          profileId: employeeCalendar.profileId,
          dateFrom: employeeCalendar.month.startOf('month').format('YYYY-MM-DD'),
          dateTo: employeeCalendar.month.endOf('month').format('YYYY-MM-DD'),
          limit: employeeCalendar.month.daysInMonth(),
        }
      : null
  const employeeCalendarRecords = useQuery({
    queryKey: ['hr-time', 'attendance', workspace, 'employee-calendar', calendarRange],
    queryFn: calendarRange ? ({ signal }) => listAttendance(calendarRange, signal) : skipToken,
  })

  const dayRange = { ...range, dateFrom: tableDate, dateTo: tableDate }
  const dailyRecords = useQuery({
    queryKey: ['hr-time', 'attendance', workspace, dayRange],
    queryFn: async ({ signal }) => {
      const first = await listAttendance(dayRange, signal)
      const items = [...first.items]
      const totalPages = first.pagination?.totalPages ?? 1
      for (let page = 2; page <= totalPages; page++) {
        const next = await listAttendance({ ...dayRange, page }, signal)
        items.push(...next.items)
      }
      return items
    },
    enabled: showTeamAttendance && Boolean(tableDate),
  })

  const todayDateKey = dayjs().tz(ATTENDANCE_TIME_ZONE).format('YYYY-MM-DD')
  const myAttendance = useMyAttendanceToday(todayDateKey, canWrite)
  const attendanceCapabilities = myAttendance.data?.capabilities

  const todayAttendance = myAttendance.data?.items.find((item) => item.workDateKey === todayDateKey)

  const completedCheckIn = todayAttendance?.checkInAt
    ? dayjs(todayAttendance.checkInAt).format('HH:mm')
    : ''

  const completedCheckOut = todayAttendance?.checkOutAt
    ? dayjs(todayAttendance.checkOutAt).format('HH:mm')
    : ''

  const hasCompletedAttendance = Boolean(completedCheckIn && completedCheckOut)

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['hr-time', 'attendance'] })

  const action = useMutation({
    mutationFn: (kind: 'in' | 'out') =>
      kind === 'in'
        ? checkIn({ occurredAt: new Date().toISOString() })
        : checkOut({ occurredAt: new Date().toISOString() }),
    onSuccess: () => {
      toast('success', t('hrOperations.messages.recorded'))
      void refresh()
    },
    onError: (error) => toast('error', t('hrOperations.messages.attendanceFailed'), error.message),
  })

  const adjust = useMutation({
    mutationFn: ({ checkInAt, checkOutAt, reason }: AttendanceAdjustment) =>
      adjustAttendance(adjusting!.id, {
        checkInAt: checkInAt ? dayjs(checkInAt).toISOString() : null,
        checkOutAt: checkOutAt ? dayjs(checkOutAt).toISOString() : null,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setAdjusting(undefined)
      form.resetFields()
      toast('success', t('hrOperations.messages.adjusted'))
      void refresh()
    },
    onError: (error) => toast('error', t('hrOperations.messages.adjustFailed'), error.message),
  })

  const items = useMemo(() => records.data?.items ?? [], [records.data?.items])
  const present = items.filter((item) => item.status === 'PRESENT').length
  const missing = items.filter(
    (item) => item.workDateKey < todayDateKey && item.checkInAt && !item.checkOutAt,
  ).length

  const totalWorkdays = useMemo(() => {
    return roundWorkDayCount(items.reduce((acc, cur) => acc + (cur.workDayValue ?? 0), 0))
  }, [items])

  const totalWorkedMinutes = useMemo(
    () => items.reduce((acc, cur) => acc + (cur.workedMinutes ?? 0), 0),
    [items],
  )

  const openAdjusting = (item: Attendance) => {
    setAdjusting(item)
    form.setFieldsValue({
      checkInAt: item.checkInAt,
      checkOutAt: item.checkOutAt,
      reason: '',
    })
  }

  const closeAdjusting = () => setAdjusting(undefined)

  const columns: TableProps<Attendance>['columns'] = [
    {
      title: t('hrOperations.common.date'),
      dataIndex: 'workDateKey',
      width: 108,
      render: (value: string) => {
        const d = dayjs(value)
        return (
          <Space orientation="vertical" size={0}>
            <Typography.Text strong>{d.format('DD/MM/YYYY')}</Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t(`hrOperations.calendar.weekdaysLong.${d.day()}`)}
            </Typography.Text>
          </Space>
        )
      },
    },
    ...(showTeamAttendance
      ? [
          {
            title: t('hrOperations.common.employee'),
            width: 224,
            align: 'left' as const,
            render: (_: unknown, item: Attendance) => {
              const { fullName, employeeCode } = item.employee ?? {}
              return (
                <Space orientation="vertical" size={0}>
                  <Typography.Text>
                    {fullName || employeeCode || item.profileId || item.id}
                  </Typography.Text>
                  {fullName && employeeCode && (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {employeeCode}
                    </Typography.Text>
                  )}
                </Space>
              )
            },
          },
        ]
      : []),
    {
      title: t('hrOperations.attendance.shift'),
      dataIndex: 'shift',
      render: (shift: Attendance['shift']) => (
        <Typography.Text>
          {shift?.name || t('hrOperations.attendance.standardShiftName')}
        </Typography.Text>
      ),
    },
    {
      title: t('hrOperations.attendance.checkInTime'),
      dataIndex: 'checkInAt',
      render: (value) => (value ? dayjs(value).format('HH:mm:ss') : '--:--:--'),
    },
    {
      title: t('hrOperations.attendance.checkOutTime'),
      dataIndex: 'checkOutAt',
      render: (value) => (value ? dayjs(value).format('HH:mm:ss') : '--:--:--'),
    },
    {
      title: t('hrOperations.attendance.lateMinutes'),
      dataIndex: 'lateMinutes',
      render: (value: number, item: Attendance) => (
        <Space size={4} wrap>
          {value > 0 ? (
            <Tag color="red">
              {t('hrOperations.attendance.lateTag', { duration: formatDuration(value, t) })}
            </Tag>
          ) : null}
          {item.earlyLeaveMinutes > 0 ? (
            <Tag color="orange">
              {t('hrOperations.attendance.earlyTag', {
                duration: formatDuration(item.earlyLeaveMinutes, t),
              })}
            </Tag>
          ) : null}
          {value === 0 && item.earlyLeaveMinutes === 0 ? (
            <Tag color="green">{t('hrOperations.attendance.punctualTag')}</Tag>
          ) : null}
        </Space>
      ),
    },
    {
      title: t('hrOperations.attendance.workedHours'),
      dataIndex: 'workedMinutes',
      render: (minutes: number) => (minutes ? formatDuration(minutes, t) : '--'),
    },
    {
      title: t('hrOperations.attendance.workDayValue'),
      dataIndex: 'workDayValue',
      render: (value: number) => (
        <Tag
          color={value >= 1 ? 'blue' : value > 0 ? 'cyan' : 'default'}
          style={{ fontWeight: 600 }}
        >
          {t('hrOperations.attendance.workDayCount', { count: roundWorkDayCount(value ?? 0) })}
        </Tag>
      ),
    },
    {
      title: t('hrOperations.attendance.source'),
      dataIndex: 'source',
      render: (source: string | null | undefined) => {
        const isMachine = source === 'SQL_ATTENDANCE'
        return (
          <Tag color={isMachine ? 'purple' : 'default'}>
            {t(`hrOperations.attendance.sources.${source || 'SELF_SERVICE'}`, {
              defaultValue: source || t('hrOperations.attendance.sources.SELF_SERVICE'),
            })}
          </Tag>
        )
      },
    },
    {
      title: t('hrOperations.common.status'),
      dataIndex: 'status',
      render: (_, item) => {
        const checkedInToday =
          item.status === 'ERROR' &&
          item.workDateKey === todayDateKey &&
          item.checkInAt &&
          !item.checkOutAt
        return (
          <StatusTag status={checkedInToday ? 'pending' : attendanceStatusTone(item.status)}>
            {checkedInToday
              ? t('hrOperations.attendance.statuses.CHECKED_IN')
              : attendanceStatusLabel(item, t)}
          </StatusTag>
        )
      },
    },
  ]

  const pagination = {
    defaultPageSize: DEFAULT_PAGE_SIZE,
    pageSizeOptions: PAGE_SIZE_OPTIONS,
    showSizeChanger: true,
    hideOnSinglePage: false,
  }

  return [
    {
      t,
      form,
      month,
      setMonth,
      adjusting,
      openAdjusting,
      closeAdjusting,
      attendanceCapabilities,
      completedCheckIn,
      completedCheckOut,
      hasCompletedAttendance,
      todayAttendance,
      todayDateKey,
      action,
      adjust,
      items,
      present,
      missing,
      totalWorkdays,
      totalWorkedMinutes,
      columns,
      pagination,
      refresh,
    },
    {
      records,
      dailyRecords,
      employeeCalendarRecords,
      myAttendance,
      canRead: showTeamAttendance,
      canWrite,
      canManage,
    },
  ] as const
}
