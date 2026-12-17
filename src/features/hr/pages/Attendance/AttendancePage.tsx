import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeftOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  ExclamationCircleFilled,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
  LoginOutlined,
  LogoutOutlined,
  RestOutlined,
  SearchOutlined,
  SyncOutlined,
  TeamOutlined,
  ToolOutlined,
  UnorderedListOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Button,
  Divider,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Space,
  Tag,
  Typography,
} from 'antd'
import dayjs from 'dayjs'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { useHasAnyPermission } from '@/shared/auth/permissions'
import { useGlobalPermissions, useRoles } from '@/shared/auth/useAuthStore'
import { formatDuration } from '@/shared/i18n/formatDuration'
import { normalizeSearchText } from '@/shared/i18n/normalizeSearchText'
import {
  CompactStatBar,
  DateTimePicker,
  FeedbackAlert,
  FormActions,
  MonthPicker,
  PageHeader,
  SectionCard,
} from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { useFeedbackToast } from '@/shared/ui/useFeedbackToast'

import { type Attendance, deleteAttendance, listLeaveBalances } from '../../api/hrTimeApi'
import { useEmployeeProfilesQuery } from '../../hooks'
import { AdminAttendanceAdjustmentModal } from './AdminAttendanceAdjustmentModal'
import { AttendanceCalendarGrid, type CalendarDayItem } from './AttendanceCalendarGrid'
import { AttendanceDayDrawer } from './AttendanceDayDrawer'
import { AttendanceRecordAdjustmentModal } from './AttendanceRecordAdjustmentModal'
import { DeviceAttendanceControl } from './DeviceAttendanceControl'
import { AttendanceSummaryTable, type EmployeeAttendanceSummary } from './AttendanceSummaryTable'
import styles from './AttendancePage.module.scss'
import { getAttendanceShift } from './attendanceShift'
import { type AttendanceWorkspace, useAttendance } from './useAttendance'

type EmployeeCalendarSelection = Pick<
  EmployeeAttendanceSummary,
  'profileId' | 'fullName' | 'employeeCode'
> & { month: dayjs.Dayjs }

const isAttendanceException = (item: Attendance, todayDateKey: string) =>
  item.workDateKey < todayDateKey &&
  (item.status === 'ERROR' ||
    item.status === 'ABSENT' ||
    (item.lateMinutes ?? 0) > 0 ||
    Boolean(item.checkInAt && !item.checkOutAt))

const excludedPunctualityStatuses = new Set(['ABSENT', 'ERROR', 'HOLIDAY', 'REST_DAY'])

export const AttendancePage = ({
  workspace,
  teamId,
}: {
  workspace?: AttendanceWorkspace
  teamId?: string
}) => {
  const showTeamAttendance = workspace === 'operations' || workspace === 'team'
  const [selectedViewMode, setViewMode] = useState<'calendar' | 'table' | 'summary'>(
    showTeamAttendance ? 'summary' : 'calendar',
  )
  const viewMode =
    workspace === 'operations' && selectedViewMode === 'calendar' ? 'summary' : selectedViewMode
  const [dateFilter, setDateFilter] = useState<string | null>(null)
  const [tablePageSize, setTablePageSize] = useState<number>()
  const [calendarSelection, setCalendarSelection] = useState<EmployeeCalendarSelection>()
  const tableDate = viewMode === 'table' ? dateFilter : null
  const [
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
    { records, dailyRecords, employeeCalendarRecords, canRead, canWrite },
  ] = useAttendance(workspace, teamId, tableDate, calendarSelection)
  const employeeCalendar = workspace === 'operations' && canRead ? calendarSelection : undefined
  const activeMonth = employeeCalendar?.month ?? month
  const calendarProfileId = employeeCalendar?.profileId
  const employeeCalendarItems = useMemo(
    () =>
      employeeCalendarRecords.data?.items.filter((item) => item.profileId === calendarProfileId) ??
      [],
    [employeeCalendarRecords.data?.items, calendarProfileId],
  )

  const profilesQuery = useEmployeeProfilesQuery(false, { enabled: showTeamAttendance })
  const balancesQuery = useQuery({
    queryKey: ['hr-time', 'all-leave-balances', month.year()],
    queryFn: ({ signal }) => listLeaveBalances({ year: month.year() }, signal),
    enabled: showTeamAttendance,
  })

  const [currentTime, setCurrentTime] = useState(() => dayjs().format('HH:mm:ss'))
  const [selectedDayItem, setSelectedDayItem] = useState<CalendarDayItem | null>(null)
  const [isDayDrawerOpen, setIsDayDrawerOpen] = useState(false)
  const [lastAdjusted, setLastAdjusted] = useState<{ scope: string; record: Attendance }>()
  const attendanceScope = `${workspace ?? 'personal'}:${teamId ?? ''}`
  const [isDeviceControlOpen, setIsDeviceControlOpen] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [showErrorsOnly, setShowErrorsOnly] = useState(false)

  const toast = useFeedbackToast()
  const roles = useRoles().map((r) => r.toUpperCase())
  const isSuperAdminOrAdmin = roles.some((r) => ['SUPER_ADMIN', 'ADMIN'].includes(r))
  const canAdjustAttendance = useHasAnyPermission(['HR_ATTENDANCE:MANAGE'], { globalOnly: true })
  const drawerRecord = selectedDayItem?.record
  const globalPermissions = useGlobalPermissions()
  const canManageDevice =
    roles.includes('SUPER_ADMIN') ||
    globalPermissions.some((permission) =>
      ['HR_INTEGRATIONS:MANAGE', 'HR_ATTENDANCE:MANAGE'].includes(permission),
    )
  const [selectedAdjustmentProfile, setSelectedAdjustmentProfile] =
    useState<EmployeeAttendanceSummary | null>(null)
  const [selectedAdjustmentProfiles, setSelectedAdjustmentProfiles] = useState<
    EmployeeAttendanceSummary[]
  >([])
  const [selectedSummaryKeys, setSelectedSummaryKeys] = useState<React.Key[]>([])
  const [selectedTableKeys, setSelectedTableKeys] = useState<React.Key[]>([])
  const [recordAdjustment, setRecordAdjustment] = useState<{
    records: Attendance[]
    openDetailsOnSave: boolean
  }>()
  const [isAdminAdjustmentOpen, setIsAdminAdjustmentOpen] = useState(false)

  function selectCalendarDay(day: CalendarDayItem) {
    setSelectedDayItem(day)
    setIsDayDrawerOpen(true)
  }

  function openEmployeeCalendar({ profileId, fullName, employeeCode }: EmployeeAttendanceSummary) {
    setCalendarSelection({ profileId, fullName, employeeCode, month })
    setSelectedDayItem(null)
  }

  function openRecordDetails(record: Attendance) {
    const date = dayjs(record.workDateKey)
    selectCalendarDay({
      date,
      dateKey: record.workDateKey,
      dayNumber: date.date(),
      isCurrentMonth: date.isSame(activeMonth, 'month'),
      isToday: record.workDateKey === todayDateKey,
      isWeekend: date.day() === 0 || date.day() === 6,
      record,
    })
  }

  function showSavedRecord(saved: Attendance, original?: Attendance) {
    const record = {
      ...saved,
      employee: saved.employee ?? original?.employee,
      capabilities: saved.capabilities ?? original?.capabilities,
    }
    setLastAdjusted({ scope: attendanceScope, record })
    openRecordDetails(record)
  }

  const deleteBatchMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      return Promise.all(ids.map((id) => deleteAttendance(id)))
    },
    onSuccess: (_res, ids) => {
      toast(
        'success',
        t(
          'hrOperations.messages.attendanceBatchDeleted',
          'Đã xóa {{count}} bản ghi chấm công thành công',
          {
            count: ids.length,
          },
        ),
      )
      setSelectedTableKeys([])
      void refresh()
    },
    onError: (err: Error) => {
      toast(
        'error',
        t('hrOperations.messages.attendanceDeleteFailed', 'Xóa bản ghi thất bại'),
        err.message,
      )
    },
  })

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(dayjs().format('HH:mm:ss'))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  const { punctualityTotal, late, totalLateMinutes } = useMemo(() => {
    const evaluatedItems = showTeamAttendance
      ? items.filter(
          (item) =>
            item.checkInAt && item.checkOutAt && !excludedPunctualityStatuses.has(item.status),
        )
      : items
    const lateItems = evaluatedItems.filter((item) => item.lateMinutes > 0)

    return {
      punctualityTotal: evaluatedItems.length,
      late: lateItems.length,
      totalLateMinutes: lateItems.reduce((total, item) => total + item.lateMinutes, 0),
    }
  }, [items, showTeamAttendance])

  const punctualityRate = useMemo(() => {
    if (records.isError) return '—'
    if (records.isLoading) return '...'
    if (punctualityTotal === 0) return '—'
    return `${Math.round(((punctualityTotal - late) / punctualityTotal) * 100)}%`
  }, [punctualityTotal, late, records.isError, records.isLoading])

  const visibleRecords = employeeCalendar
    ? employeeCalendarRecords
    : canRead && tableDate
      ? dailyRecords
      : records
  const attendanceError = visibleRecords.isError ? (
    <FeedbackAlert
      type="error"
      title={t('hrOperations.messages.loadFailed')}
      description={visibleRecords.error instanceof Error ? visibleRecords.error.message : undefined}
      action={
        <Button type="link" onClick={() => void visibleRecords.refetch()}>
          {t('hrOperations.retry')}
        </Button>
      }
    />
  ) : undefined

  const totalLateDuration = formatDuration(totalLateMinutes, t)
  const totalWorkedDuration = formatDuration(totalWorkedMinutes, t)

  const totalEmployees = profilesQuery.data?.items?.length ?? 0
  const activeEmployees = useMemo(() => {
    return (profilesQuery.data?.items ?? []).filter((p) => p.status === 'ACTIVE').length
  }, [profilesQuery.data?.items])

  const companyMonthLeaves = useMemo(() => {
    return items.filter(
      (it) =>
        it.status === 'PAID_LEAVE' ||
        it.status === 'ANNUAL_LEAVE' ||
        it.status === 'UNPAID_LEAVE' ||
        it.status === 'ABSENT',
    ).length
  }, [items])

  const companyPaidLeaves = useMemo(() => {
    return items.filter((it) => it.status === 'PAID_LEAVE' || it.status === 'ANNUAL_LEAVE').length
  }, [items])

  const companyAbsents = useMemo(() => {
    return items.filter((it) => it.status === 'ABSENT').length
  }, [items])

  const exceptionCount = useMemo(
    () => items.filter((item) => isAttendanceException(item, todayDateKey)).length,
    [items, todayDateKey],
  )
  const viewItems = useMemo(
    () => (canRead && tableDate ? (dailyRecords.data ?? []) : items),
    [canRead, tableDate, dailyRecords.data, items],
  )
  const viewExceptionCount = useMemo(
    () =>
      viewItems === items
        ? exceptionCount
        : viewItems.filter((item) => isAttendanceException(item, todayDateKey)).length,
    [viewItems, items, exceptionCount, todayDateKey],
  )

  const searchQuery = normalizeSearchText(searchText)
  const displayedItems = useMemo(() => {
    return viewItems.filter((item) => {
      if (showErrorsOnly && !isAttendanceException(item, todayDateKey)) return false
      if (searchQuery) {
        const matchName = normalizeSearchText(item.employee?.fullName).includes(searchQuery)
        const matchCode = normalizeSearchText(item.employee?.employeeCode).includes(searchQuery)
        const matchDate = item.workDateKey?.includes(searchQuery)
        if (!matchName && !matchCode && !matchDate) return false
      }
      return true
    })
  }, [viewItems, showErrorsOnly, searchQuery, todayDateKey])

  const attendanceActions = canWrite ? (
    hasCompletedAttendance ? (
      <Tag color="success" icon={<CheckCircleOutlined />}>
        {t('hrOperations.attendance.completedToday', {
          checkIn: completedCheckIn,
          checkOut: completedCheckOut,
        })}
      </Tag>
    ) : (
      <Space>
        <Button
          icon={<LoginOutlined />}
          loading={action.isPending}
          disabled={!attendanceCapabilities?.checkIn}
          onClick={() => action.mutate('in')}
        >
          {t('hrOperations.attendance.checkIn')}
        </Button>

        <Button
          type="primary"
          icon={<LogoutOutlined />}
          loading={action.isPending}
          disabled={!attendanceCapabilities?.checkOut}
          onClick={() => action.mutate('out')}
        >
          {t('hrOperations.attendance.checkOut')}
        </Button>
      </Space>
    )
  ) : null

  return (
    <section className={styles.page}>
      <WorkspaceRefresh
        queries={employeeCalendar ? [employeeCalendarRecords] : [records, dailyRecords]}
      />
      <PageHeader
        title={
          employeeCalendar
            ? t('hrOperations.attendance.viewCalendar')
            : t(canRead ? 'hrOperations.attendance.teamTitle' : 'hrOperations.attendance.myTitle')
        }
        description={employeeCalendar ? undefined : t('hrOperations.attendance.description')}
        actions={
          <Space wrap>
            {employeeCalendar && (
              <>
                <Button
                  icon={<ArrowLeftOutlined aria-hidden />}
                  onClick={() => {
                    setCalendarSelection(undefined)
                    setSelectedDayItem(null)
                  }}
                >
                  {t('hrOperations.attendance.backToSummary')}
                </Button>
                <Typography.Text strong>
                  {[...new Set([employeeCalendar.fullName, employeeCalendar.employeeCode])]
                    .filter(Boolean)
                    .join(' · ')}
                </Typography.Text>
              </>
            )}
            {!employeeCalendar &&
              lastAdjusted?.scope === attendanceScope &&
              dayjs(lastAdjusted.record.workDateKey).isSame(month, 'month') && (
                <Button onClick={() => openRecordDetails(lastAdjusted.record)}>
                  {t('hrOperations.attendance.viewLastAdjusted')}
                </Button>
              )}
            {!employeeCalendar && canManageDevice && (
              <Button icon={<SyncOutlined />} onClick={() => setIsDeviceControlOpen(true)}>
                {t('hrOperations.deviceAttendance.title')}
              </Button>
            )}
            <MonthPicker
              aria-label={t('hrOperations.common.month')}
              allowClear={!employeeCalendar}
              value={activeMonth}
              onChange={(value) => {
                if (!value) return
                if (employeeCalendar) {
                  setCalendarSelection({ ...employeeCalendar, month: value })
                  setSelectedDayItem(null)
                  return
                }
                setSelectedTableKeys([])
                if (!value.isSame(month, 'month')) setDateFilter(null)
                setMonth(value)
              }}
            />
          </Space>
        }
      />

      {canManageDevice && (
        <DeviceAttendanceControl
          open={isDeviceControlOpen}
          onClose={() => setIsDeviceControlOpen(false)}
        />
      )}

      {!employeeCalendar && (
        <CompactStatBar
          items={
            showTeamAttendance
              ? [
                  {
                    key: 'staff',
                    icon: <TeamOutlined />,
                    variant: 'primary',
                    label: t('hrOperations.attendance.metrics.totalStaff', 'Tổng nhân sự'),
                    value: `${totalEmployees} ${t('hrOperations.attendance.metrics.staffUnit', 'nhân sự')}`,
                    subDetail: t('hrOperations.attendance.metrics.activeStaff', {
                      count: activeEmployees,
                    }),
                    loading: profilesQuery.isLoading,
                  },
                  {
                    key: 'punctuality',
                    icon: <CheckCircleOutlined />,
                    variant: 'success',
                    label: t('hrOperations.attendance.metrics.punctualityRate', 'Tỷ lệ đúng giờ'),
                    value: punctualityRate,
                    subDetail:
                      punctualityTotal > 0
                        ? t('hrOperations.attendance.metrics.punctualitySummary', {
                            punctual: punctualityTotal - late,
                            total: punctualityTotal,
                          })
                        : t('hrOperations.attendance.metrics.noCompletePunches'),
                    loading: records.isLoading,
                  },
                  {
                    key: 'late',
                    icon: <ClockCircleOutlined />,
                    variant: late > 0 ? 'warning' : 'neutral',
                    valueVariant: late > 0 ? 'warning' : undefined,
                    label: t('hrOperations.attendance.late', 'Đi muộn'),
                    value: `${late} ${t('hrOperations.attendance.timesUnit', 'lần')}`,
                    subDetail: totalLateMinutes > 0 ? totalLateDuration : undefined,
                    loading: records.isLoading,
                  },
                  {
                    key: 'leaves',
                    icon: <RestOutlined />,
                    variant: 'neutral',
                    label: t('hrOperations.attendance.metrics.monthLeaves', 'Nghỉ trong tháng'),
                    value: `${companyMonthLeaves} ${t('hrOperations.attendance.daysUnit', 'ngày')}`,
                    subDetail:
                      companyMonthLeaves > 0
                        ? t('hrOperations.attendance.metrics.leavesSummary', {
                            paid: companyPaidLeaves,
                            absent: companyAbsents,
                          })
                        : t('hrOperations.attendance.metrics.allPresent', 'Đi làm đầy đủ'),
                    loading: records.isLoading,
                  },
                  {
                    key: 'issues',
                    icon: <WarningOutlined />,
                    variant: exceptionCount > 0 ? 'danger' : 'neutral',
                    valueVariant: exceptionCount > 0 ? 'danger' : undefined,
                    label: t('hrOperations.attendance.metrics.issues', 'Cần xử lý'),
                    value: `${exceptionCount} ${t('hrOperations.attendance.turnsUnit', 'lượt')}`,
                    subDetail:
                      missing > 0
                        ? t('hrOperations.attendance.metrics.missingCheckoutSummary', {
                            count: missing,
                          })
                        : exceptionCount > 0
                          ? t(
                              'hrOperations.attendance.metrics.attendanceAbnormal',
                              'Bất thường chấm công',
                            )
                          : t('hrOperations.attendance.metrics.allGood', 'Dữ liệu chuẩn'),
                    loading: records.isLoading,
                  },
                ]
              : [
                  {
                    key: 'workdays',
                    icon: <CalendarOutlined />,
                    variant: 'primary',
                    label: t('hrOperations.attendance.totalWorkdays'),
                    value: t('hrOperations.attendance.workDayCount', { count: totalWorkdays }),
                    loading: records.isLoading,
                  },
                  {
                    key: 'hours',
                    icon: <ClockCircleOutlined />,
                    variant: 'neutral',
                    label: t('hrOperations.attendance.totalWorkedHours'),
                    value: totalWorkedDuration,
                    loading: records.isLoading,
                  },
                  {
                    key: 'present',
                    icon: <CheckCircleOutlined />,
                    variant: 'success',
                    label: t('hrOperations.attendance.present'),
                    value: `${present} ${t('hrOperations.attendance.daysUnit', 'ngày')}`,
                    loading: records.isLoading,
                  },
                  {
                    key: 'late',
                    icon: <WarningOutlined />,
                    variant: late > 0 ? 'danger' : 'neutral',
                    valueVariant: late > 0 ? 'danger' : undefined,
                    label: t('hrOperations.attendance.late'),
                    value: `${late} ${t('hrOperations.attendance.timesUnit', 'lần')}`,
                    subDetail: totalLateMinutes > 0 ? `(${totalLateDuration})` : undefined,
                    loading: records.isLoading,
                  },
                  {
                    key: 'missing',
                    icon: <ClockCircleOutlined />,
                    variant: missing > 0 ? 'warning' : 'neutral',
                    valueVariant: missing > 0 ? 'warning' : undefined,
                    label: t('hrOperations.attendance.missingCheckout'),
                    value: `${missing} ${t('hrOperations.attendance.turnsUnit', 'lượt')}`,
                    loading: records.isLoading,
                  },
                ]
          }
        />
      )}

      {employeeCalendar ? (
        <SectionCard>
          {attendanceError ?? (
            <AttendanceCalendarGrid
              month={activeMonth}
              todayDateKey={todayDateKey}
              records={employeeCalendarItems}
              loading={employeeCalendarRecords.isLoading}
              selectedDateKey={selectedDayItem?.dateKey}
              onSelectDay={selectCalendarDay}
            />
          )}
        </SectionCard>
      ) : !canRead ? (
        <div className={styles.workbench}>
          <div className={styles.mainPanel}>
            <SectionCard
              title={t('hrOperations.attendance.myTable')}
              extra={
                <div className={styles.cardHeaderControls}>
                  <Segmented
                    value={viewMode}
                    onChange={(val) => setViewMode(val as 'calendar' | 'table')}
                    options={[
                      {
                        value: 'calendar',
                        icon: <CalendarOutlined />,
                        label: t('hrOperations.attendance.viewCalendar', 'Lịch tháng'),
                      },
                      {
                        value: 'table',
                        icon: <UnorderedListOutlined />,
                        label: t('hrOperations.attendance.viewTable', 'Bảng dòng'),
                      },
                    ]}
                  />
                  {attendanceActions}
                </div>
              }
            >
              {attendanceError}
              {!attendanceError && viewMode === 'calendar' ? (
                <AttendanceCalendarGrid
                  month={month}
                  todayDateKey={todayDateKey}
                  records={items}
                  loading={records.isLoading}
                  selectedDateKey={selectedDayItem?.dateKey}
                  onSelectDay={selectCalendarDay}
                />
              ) : !attendanceError ? (
                <CoreDataTable
                  size="small"
                  rowKey="id"
                  loading={records.isLoading}
                  dataSource={items}
                  pagination={pagination}
                  columns={columns}
                />
              ) : null}
            </SectionCard>
          </div>

          <aside className={styles.sideStack}>
            <div className={styles.punchCard}>
              <div className={styles.punchHeader}>
                <span className={styles.punchTitle}>{t('hrOperations.attendance.todayPunch')}</span>
                {todayAttendance?.status === 'PRESENT' ? (
                  <Tag color="success">{t('hrOperations.attendance.statuses.PRESENT')}</Tag>
                ) : (todayAttendance?.lateMinutes ?? 0) > 0 ? (
                  <Tag color="error">{t('hrOperations.attendance.statuses.LATE')}</Tag>
                ) : todayAttendance?.checkInAt ? (
                  <Tag color="processing">{t('hrOperations.attendance.in')}</Tag>
                ) : (
                  <Tag>{t('hrOperations.attendance.notCheckedIn')}</Tag>
                )}
              </div>

              <div className={styles.liveClock}>{currentTime}</div>
              <div className={styles.currentDate}>{dayjs().format('dddd, DD/MM/YYYY')}</div>

              {canWrite && !hasCompletedAttendance && (
                <div className={styles.punchActions}>
                  <Button
                    icon={<LoginOutlined />}
                    loading={action.isPending}
                    disabled={!attendanceCapabilities?.checkIn}
                    onClick={() => action.mutate('in')}
                  >
                    {t('hrOperations.attendance.checkIn')}
                  </Button>
                  <Button
                    type="primary"
                    icon={<LogoutOutlined />}
                    loading={action.isPending}
                    disabled={!attendanceCapabilities?.checkOut}
                    onClick={() => action.mutate('out')}
                  >
                    {t('hrOperations.attendance.checkOut')}
                  </Button>
                </div>
              )}

              <div className={styles.punchStatusBox}>
                <InfoCircleOutlined />
                <span>
                  {hasCompletedAttendance
                    ? t('hrOperations.attendance.completedToday', {
                        checkIn: completedCheckIn,
                        checkOut: completedCheckOut,
                      })
                    : todayAttendance?.checkInAt
                      ? `${t('hrOperations.attendance.workingNow', { time: completedCheckIn })}${
                          (todayAttendance.lateMinutes ?? 0) > 0
                            ? ` (${t('hrOperations.attendance.lateWarning', { duration: formatDuration(todayAttendance.lateMinutes, t) })})`
                            : ''
                        }`
                      : t('hrOperations.attendance.notCheckedIn')}
                </span>
              </div>
            </div>

            <div className={styles.statCard}>
              <h3 className={styles.statCardTitle}>
                {t('hrOperations.attendance.monthlySummary')}
              </h3>
              <div className={styles.statList}>
                <div className={styles.statItem}>
                  <span>{t('hrOperations.attendance.standardShift')}</span>
                  <strong>{getAttendanceShift(todayAttendance?.shift).hoursLabel}</strong>
                </div>
                <div className={styles.statItem}>
                  <span>{t('hrOperations.attendance.totalWorkdays')}</span>
                  <strong style={{ color: 'var(--ant-color-primary)' }}>
                    {t('hrOperations.attendance.workDayCount', { count: totalWorkdays })}
                  </strong>
                </div>
                <div className={styles.statItem}>
                  <span>{t('hrOperations.attendance.totalWorkedHours')}</span>
                  <strong>{totalWorkedDuration}</strong>
                </div>
                <div className={styles.statItem}>
                  <span>{t('hrOperations.attendance.records')}</span>
                  <strong>{items.length}</strong>
                </div>
                <div className={styles.statItem}>
                  <span>{t('hrOperations.attendance.punctualityRate')}</span>
                  <strong
                    style={{
                      color:
                        records.isSuccess && items.length > 0
                          ? late > 0
                            ? 'var(--ant-color-error)'
                            : 'var(--ant-color-success)'
                          : undefined,
                    }}
                  >
                    {punctualityRate}
                  </strong>
                </div>
                <div className={styles.statItem}>
                  <span>{t('hrOperations.attendance.totalLate')}</span>
                  <strong
                    style={{ color: totalLateMinutes > 0 ? 'var(--ant-color-error)' : undefined }}
                  >
                    {totalLateDuration}
                  </strong>
                </div>
              </div>
            </div>

            <div className={styles.rulesCard}>
              <h3 className={styles.rulesTitle}>{t('hrOperations.attendance.rulesTitle')}</h3>
              <div className={styles.rulesList}>
                <p>• {t('hrOperations.attendance.ruleHintLate')}</p>
                <p>• {t('hrOperations.attendance.ruleHintCheckout')}</p>
              </div>
              <Link to="/hr/me/requests" className={styles.rulesLink}>
                ➔ {t('hrOperations.attendance.requestAdjustmentLink')}
              </Link>
            </div>
          </aside>
        </div>
      ) : (
        <SectionCard
          title={t('hrOperations.attendance.teamTable')}
          extra={
            <div className={styles.cardHeaderControls}>
              <Segmented
                value={viewMode}
                onChange={(val) => {
                  setViewMode(val as 'calendar' | 'table' | 'summary')
                  setSelectedSummaryKeys([])
                  setSelectedAdjustmentProfiles([])
                  setSelectedTableKeys([])
                }}
                options={[
                  {
                    value: 'summary',
                    icon: <BarChartOutlined />,
                    label: t('hrOperations.attendance.viewSummary', 'Tổng hợp công - phép'),
                  },
                  ...(workspace === 'team'
                    ? [
                        {
                          value: 'calendar',
                          icon: <CalendarOutlined />,
                          label: t('hrOperations.attendance.viewCalendar', 'Lịch tháng'),
                        },
                      ]
                    : []),
                  {
                    value: 'table',
                    icon: <UnorderedListOutlined />,
                    label: t('hrOperations.attendance.viewTable', 'Bảng dòng'),
                  },
                ]}
              />
              {attendanceActions}
            </div>
          }
        >
          {viewMode !== 'table' && attendanceError}
          {(!attendanceError || viewMode === 'table') && (
            <>
              <div className={styles.adminFilterBar}>
                <div className={styles.adminFilterControls}>
                  <Input
                    prefix={<SearchOutlined />}
                    placeholder={t(
                      'hrOperations.attendance.searchPlaceholder',
                      'Tìm tên, mã nhân viên...',
                    )}
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    allowClear
                    style={{ width: 240 }}
                  />
                  {viewMode === 'table' && (
                    <DateTimePicker
                      mode="date"
                      value={dateFilter}
                      placeholder={t('common.filterByDate')}
                      aria-label={t('common.filterByDate')}
                      allowClear
                      style={{ width: 152 }}
                      onChange={(value) => {
                        setDateFilter(value)
                        setSelectedTableKeys([])
                        if (value && !dayjs(value).isSame(month, 'month')) {
                          setMonth(dayjs(value))
                        }
                      }}
                    />
                  )}
                  {viewMode !== 'summary' && (
                    <Button
                      type={showErrorsOnly ? 'primary' : 'default'}
                      danger={showErrorsOnly}
                      icon={<ExclamationCircleOutlined />}
                      onClick={() => setShowErrorsOnly(!showErrorsOnly)}
                    >
                      {showErrorsOnly
                        ? t('hrOperations.attendance.showingErrorsOnly', 'Đang lọc bất thường')
                        : t('hrOperations.attendance.filterErrorsOnly', 'Lọc bất thường / Lỗi')}
                    </Button>
                  )}
                </div>

                <div className={styles.adminFilterActions}>
                  {viewMode === 'summary' && selectedSummaryKeys.length > 0 ? (
                    <Space size={8}>
                      <div className={styles.selectedCountBadge}>
                        <CheckCircleOutlined style={{ color: 'var(--ant-color-primary)' }} />
                        <span>
                          {t(
                            'hrOperations.attendance.selectedStaffCount',
                            'Đã chọn {{count}} nhân sự',
                            {
                              count: selectedSummaryKeys.length,
                            },
                          )}
                        </span>
                      </div>
                      <Button
                        onClick={() => {
                          setSelectedSummaryKeys([])
                          setSelectedAdjustmentProfiles([])
                        }}
                      >
                        {t('hrOperations.common.deselectAll', 'Bỏ chọn')}
                      </Button>
                      {isSuperAdminOrAdmin && (
                        <Button
                          type="primary"
                          icon={<ToolOutlined />}
                          onClick={() => {
                            if (selectedAdjustmentProfiles.length > 0) {
                              setSelectedAdjustmentProfile(selectedAdjustmentProfiles[0])
                              setIsAdminAdjustmentOpen(true)
                            }
                          }}
                        >
                          {t(
                            'hrOperations.attendance.bulkAdjustBtn',
                            'Hiệu chỉnh hàng loạt ({{count}})',
                            {
                              count: selectedSummaryKeys.length,
                            },
                          )}
                        </Button>
                      )}
                    </Space>
                  ) : viewMode === 'table' && selectedTableKeys.length > 0 ? (
                    <Space size={8}>
                      <div className={styles.selectedCountBadge}>
                        <CheckCircleOutlined style={{ color: 'var(--ant-color-primary)' }} />
                        <span>
                          {t(
                            'hrOperations.attendance.selectedRecordsCount',
                            'Đã chọn {{count}} bản ghi',
                            {
                              count: selectedTableKeys.length,
                            },
                          )}
                        </span>
                      </div>
                      <Button onClick={() => setSelectedTableKeys([])}>
                        {t('hrOperations.common.deselectAll', 'Bỏ chọn')}
                      </Button>
                      {canAdjustAttendance && (
                        <Button
                          type="primary"
                          icon={<ToolOutlined aria-hidden />}
                          onClick={() => {
                            const selectedIds = new Set(selectedTableKeys)
                            const matching = viewItems.filter((item) => selectedIds.has(item.id))
                            if (matching.length !== selectedIds.size) {
                              setSelectedTableKeys(matching.map(({ id }) => id))
                              toast(
                                'warning',
                                t('hrOperations.attendance.selectedRecordsUnavailable'),
                              )
                            }
                            if (matching.length > 0) {
                              setRecordAdjustment({
                                records: matching,
                                openDetailsOnSave: matching.length === 1,
                              })
                            }
                          }}
                        >
                          {selectedTableKeys.length === 1
                            ? t('hrOperations.attendance.adjustAction')
                            : t('hrOperations.attendance.bulkAdjustBtn', {
                                count: selectedTableKeys.length,
                              })}
                        </Button>
                      )}
                      {isSuperAdminOrAdmin && (
                        <>
                          <Popconfirm
                            title={t(
                              'hrOperations.attendance.confirmDeleteBatchTitle',
                              'Xác nhận xóa {{count}} bản ghi đã chọn?',
                              { count: selectedTableKeys.length },
                            )}
                            description={t(
                              'hrOperations.attendance.confirmDeleteBatchDesc',
                              'Dữ liệu chấm công của các ngày đã chọn sẽ bị xóa và tự động tính lại công.',
                            )}
                            onConfirm={() =>
                              deleteBatchMutation.mutate(selectedTableKeys.map(String))
                            }
                            okText={t('hrOperations.common.delete', 'Xóa')}
                            cancelText={t('hrOperations.common.cancel', 'Hủy')}
                            okButtonProps={{ danger: true, loading: deleteBatchMutation.isPending }}
                          >
                            <Button
                              danger
                              icon={<DeleteOutlined />}
                              loading={deleteBatchMutation.isPending}
                            >
                              {t('hrOperations.common.deleteBatch', 'Xóa đã chọn ({{count}})', {
                                count: selectedTableKeys.length,
                              })}
                            </Button>
                          </Popconfirm>
                        </>
                      )}
                    </Space>
                  ) : (
                    isSuperAdminOrAdmin && (
                      <Button
                        type="primary"
                        icon={<ToolOutlined />}
                        onClick={() => {
                          setSelectedAdjustmentProfile(null)
                          setSelectedAdjustmentProfiles([])
                          setIsAdminAdjustmentOpen(true)
                        }}
                      >
                        {t('hrOperations.attendance.adminAdjustBtn', 'Hiệu chỉnh Công - Phép')}
                      </Button>
                    )
                  )}
                </div>

                {viewMode !== 'summary' && viewExceptionCount > 0 && (
                  <div className={styles.errorBanner}>
                    <ExclamationCircleFilled />
                    <span>
                      {t('hrOperations.attendance.errorSummaryCount', {
                        count: viewExceptionCount,
                      })}
                    </span>
                  </div>
                )}
              </div>

              {viewMode === 'summary' ? (
                <AttendanceSummaryTable
                  month={month}
                  records={items}
                  profiles={profilesQuery.data?.items ?? []}
                  balances={balancesQuery.data ?? []}
                  loading={records.isLoading || profilesQuery.isLoading || balancesQuery.isLoading}
                  searchText={searchText}
                  canAdminEdit={isSuperAdminOrAdmin}
                  selectedRowKeys={selectedSummaryKeys}
                  onSelectedRowKeysChange={setSelectedSummaryKeys}
                  onSelectedRowsChange={setSelectedAdjustmentProfiles}
                  onViewEmployeeRecords={(code) => {
                    setSearchText(code)
                    setDateFilter(null)
                    setViewMode('table')
                  }}
                  onOpenEmployeeCalendar={
                    workspace === 'operations' ? openEmployeeCalendar : undefined
                  }
                  onOpenAdminAdjustment={(item) => {
                    setSelectedAdjustmentProfile(item)
                    setSelectedAdjustmentProfiles([item])
                    setIsAdminAdjustmentOpen(true)
                  }}
                />
              ) : viewMode === 'calendar' ? (
                <AttendanceCalendarGrid
                  month={month}
                  todayDateKey={todayDateKey}
                  records={displayedItems}
                  loading={records.isLoading}
                  selectedDateKey={selectedDayItem?.dateKey}
                  onSelectDay={selectCalendarDay}
                />
              ) : (
                <CoreDataTable
                  key={JSON.stringify([
                    attendanceScope,
                    month.format('YYYY-MM'),
                    tableDate,
                    searchQuery,
                    showErrorsOnly,
                  ])}
                  size="small"
                  rowKey="id"
                  loading={visibleRecords.isLoading}
                  error={attendanceError}
                  dataSource={displayedItems}
                  pagination={{
                    ...pagination,
                    defaultPageSize: tablePageSize ?? pagination.defaultPageSize,
                    onShowSizeChange: (_, pageSize) => setTablePageSize(pageSize),
                  }}
                  columns={columns}
                  rowSelection={{
                    selectedRowKeys: selectedTableKeys,
                    onChange: setSelectedTableKeys,
                    preserveSelectedRowKeys: true,
                  }}
                  onRow={(record) => ({
                    onClick: (e) => {
                      const target = e.target as HTMLElement
                      if (
                        target.closest('button') ||
                        target.closest('.ant-btn') ||
                        target.closest('.ant-checkbox-wrapper') ||
                        target.closest('.ant-table-selection-column')
                      ) {
                        return
                      }
                      openRecordDetails(record)
                    },
                    style: { cursor: 'pointer' },
                  })}
                />
              )}
            </>
          )}
        </SectionCard>
      )}

      {/* Slide-over Detail Drawer */}
      <AttendanceDayDrawer
        open={isDayDrawerOpen}
        onClose={() => setIsDayDrawerOpen(false)}
        day={selectedDayItem}
        onAdjust={
          canAdjustAttendance && drawerRecord?.capabilities?.adjust
            ? () => {
                setIsDayDrawerOpen(false)
                openAdjusting(drawerRecord)
              }
            : undefined
        }
      />

      {/* Admin Attendance & Leave Adjustment Modal */}
      {isSuperAdminOrAdmin && (
        <AdminAttendanceAdjustmentModal
          open={isAdminAdjustmentOpen}
          onClose={() => {
            setIsAdminAdjustmentOpen(false)
            setSelectedAdjustmentProfile(null)
            setSelectedAdjustmentProfiles([])
          }}
          currentMonth={month}
          profiles={profilesQuery.data?.items ?? []}
          selectedProfileId={selectedAdjustmentProfile?.profileId}
          initialData={selectedAdjustmentProfile}
          selectedProfiles={selectedAdjustmentProfiles}
          existingAttendanceRecords={items}
          balances={balancesQuery.data ?? []}
          onSuccess={() => {
            setSelectedSummaryKeys([])
            setSelectedAdjustmentProfiles([])
            void records.refetch()
            void balancesQuery.refetch()
          }}
        />
      )}

      {recordAdjustment && (
        <AttendanceRecordAdjustmentModal
          records={recordAdjustment.records}
          onClose={() => setRecordAdjustment(undefined)}
          onSaved={(saved) => {
            const savedIds = new Set(saved.map(({ id }) => id))
            const remaining = recordAdjustment.records.filter((record) => !savedIds.has(record.id))
            setSelectedTableKeys((keys) => keys.filter((key) => !savedIds.has(String(key))))
            setRecordAdjustment(
              remaining.length > 0 ? { ...recordAdjustment, records: remaining } : undefined,
            )
            if (recordAdjustment.openDetailsOnSave && saved[0]) {
              showSavedRecord(saved[0], recordAdjustment.records[0])
            }
          }}
        />
      )}

      {/* Adjust Modal */}
      <Modal
        destroyOnHidden
        open={Boolean(adjusting)}
        title={t('hrOperations.attendance.adjustTitle')}
        footer={null}
        width={500}
        onCancel={closeAdjusting}
      >
        <Form
          className={styles.modalForm}
          form={form}
          layout="vertical"
          onFinish={(values) => {
            adjust.mutate(values, { onSuccess: (saved) => showSavedRecord(saved, adjusting) })
          }}
        >
          <Divider plain className={styles.modalSection}>
            {adjusting &&
              [adjusting.employee?.fullName, dayjs(adjusting.workDateKey).format('DD/MM/YYYY')]
                .filter(Boolean)
                .join(' · ')}
          </Divider>

          <Form.Item name="checkInAt" label={t('hrOperations.attendance.checkInTime')}>
            <DateTimePicker mode="datetime" />
          </Form.Item>

          <Form.Item name="checkOutAt" label={t('hrOperations.attendance.checkOutTime')}>
            <DateTimePicker mode="datetime" />
          </Form.Item>

          <Form.Item
            name="reason"
            label={t('hrOperations.attendance.adjustReason')}
            rules={[
              { required: true, whitespace: true, message: t('hrOperations.common.required') },
            ]}
          >
            <Input.TextArea
              rows={3}
              placeholder={t('hrOperations.attendance.adjustReasonPlaceholder')}
            />
          </Form.Item>

          <Form.Item shouldUpdate noStyle>
            {() => (
              <FormActions
                cancelLabel={t('hrOperations.common.cancel')}
                dirty={
                  form.getFieldValue('checkInAt') !== adjusting?.checkInAt ||
                  form.getFieldValue('checkOutAt') !== adjusting?.checkOutAt
                }
                onCancel={closeAdjusting}
                saving={adjust.isPending}
                submitLabel={t('hrOperations.common.save')}
              />
            )}
          </Form.Item>
        </Form>
      </Modal>
    </section>
  )
}
