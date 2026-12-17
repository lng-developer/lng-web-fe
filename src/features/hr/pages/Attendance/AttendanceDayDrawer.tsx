import { useTranslation } from 'react-i18next'
import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons'
import { Button, Descriptions, Divider, Drawer, Space, Tag, Typography } from 'antd'
import dayjs from 'dayjs'

import { formatDuration } from '@/shared/i18n/formatDuration'

import type { CalendarDayItem } from './AttendanceCalendarGrid'
import styles from './AttendancePage.module.scss'
import { getAttendanceShift } from './attendanceShift'
import { attendanceStatusLabel } from './attendanceStatusLabel'
import { roundWorkDayCount } from './roundWorkDayCount'

interface AttendanceDayDrawerProps {
  open: boolean
  onClose: () => void
  onAdjust?: () => void
  day: CalendarDayItem | null
}

export const AttendanceDayDrawer = ({ open, onClose, onAdjust, day }: AttendanceDayDrawerProps) => {
  const { t } = useTranslation()

  if (!day) return null

  const rec = day.record
  const { hoursLabel } = getAttendanceShift(rec?.shift)
  const weekday = t(`hrOperations.calendar.weekdaysLong.${day.date.day()}`)
  const dateFormatted = `${weekday}, ${day.date.format('DD/MM/YYYY')}`
  const inTime = rec?.checkInAt ? dayjs(rec.checkInAt).format('HH:mm:ss') : null
  const outTime = rec?.checkOutAt ? dayjs(rec.checkOutAt).format('HH:mm:ss') : null
  const checkedInToday = day.isToday && inTime && !outTime

  const workedDuration = rec?.workedMinutes ? formatDuration(rec.workedMinutes, t) : '--'
  const lateMinutes = rec?.lateMinutes ?? 0
  const earlyLeaveMinutes = rec?.earlyLeaveMinutes ?? 0
  const lateDuration = formatDuration(lateMinutes, t)
  const earlyLeaveDuration = formatDuration(earlyLeaveMinutes, t)

  const sourceLabel = rec?.source
    ? t(`hrOperations.attendance.sources.${rec.source}`, rec.source)
    : t('hrOperations.attendance.sources.SELF_SERVICE', 'Web portal')

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={420}
      extra={
        onAdjust && (
          <Button icon={<EditOutlined />} onClick={onAdjust}>
            {t('hrOperations.attendance.adjust')}
          </Button>
        )
      }
      title={
        <Space>
          <CalendarOutlined style={{ color: 'var(--ant-color-primary)' }} />
          <span>
            {[rec?.employee?.fullName || rec?.employee?.employeeCode, dateFormatted]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </Space>
      }
    >
      <div className={styles.drawerBody}>
        {/* Top Summary Banner */}
        <div className={styles.drawerSummaryCard}>
          <div className={styles.drawerSummaryTitle}>
            <span>{t('hrOperations.attendance.workDayValue', 'Giá trị ngày công')}</span>
            <Tag
              color={rec?.workDayValue ? 'success' : 'default'}
              style={{ fontSize: 14, padding: '2px 10px' }}
            >
              {roundWorkDayCount(rec?.workDayValue ?? 0)}{' '}
              {t('hrOperations.attendance.workDayUnit', 'công')}
            </Tag>
          </div>

          <div className={styles.drawerStatusBadge}>
            {rec?.status === 'PRESENT' && (
              <Tag color="success" icon={<CheckCircleOutlined />}>
                {t('hrOperations.attendance.statuses.PRESENT', 'Có mặt')}
              </Tag>
            )}
            {rec?.status === 'HALF_DAY' && (
              <Tag color="warning" icon={<ClockCircleOutlined />}>
                {attendanceStatusLabel(rec, t)}
              </Tag>
            )}
            {rec?.status === 'ABSENT' && (
              <Tag color="error" icon={<ExclamationCircleOutlined />}>
                {t('hrOperations.attendance.statuses.ABSENT', 'Vắng mặt')}
              </Tag>
            )}
            {rec?.status === 'ERROR' && (
              <Tag
                color={checkedInToday ? 'default' : 'warning'}
                icon={checkedInToday ? <ClockCircleOutlined /> : <ExclamationCircleOutlined />}
              >
                {checkedInToday
                  ? t('hrOperations.attendance.statuses.CHECKED_IN')
                  : attendanceStatusLabel(rec, t)}
              </Tag>
            )}
            {lateMinutes > 0 && (
              <Tag color="error">
                {t('hrOperations.attendance.lateTag', { duration: lateDuration })}
              </Tag>
            )}
            {earlyLeaveMinutes > 0 && (
              <Tag color="blue">
                {t('hrOperations.attendance.earlyTag', { duration: earlyLeaveDuration })}
              </Tag>
            )}
            {!rec && (
              <Tag color="default">
                {day.isWeekend
                  ? t('hrOperations.attendance.legendWeekend', 'Nghỉ cuối tuần')
                  : t('hrOperations.attendance.statuses.ABSENT', 'Chưa có bản ghi')}
              </Tag>
            )}
          </div>
        </div>

        {/* Swipe Times Block */}
        <div className={styles.drawerTimeBoxes}>
          <div className={styles.timeBox}>
            <span className={styles.timeBoxLabel}>
              {t('hrOperations.attendance.in', 'Giờ vào')}
            </span>
            <span className={inTime ? styles.timeBoxValueIn : styles.timeBoxMuted}>
              {inTime || '--:--:--'}
            </span>
          </div>
          <div className={styles.timeBox}>
            <span className={styles.timeBoxLabel}>
              {t('hrOperations.attendance.out', 'Giờ ra')}
            </span>
            <span className={outTime ? styles.timeBoxValueOut : styles.timeBoxMuted}>
              {outTime || '--:--:--'}
            </span>
          </div>
        </div>

        <Divider style={{ margin: '16px 0' }} />

        {/* Detailed Descriptions */}
        <Descriptions column={1} size="small" bordered className={styles.drawerDescriptions}>
          <Descriptions.Item label={t('hrOperations.attendance.standardShift', 'Ca quy định')}>
            {rec?.shift?.name || t('hrOperations.attendance.standardShiftName', 'Ca hành chính')} (
            {hoursLabel})
          </Descriptions.Item>
          <Descriptions.Item label={t('hrOperations.attendance.workedHours', 'Tổng giờ làm')}>
            <span style={{ fontWeight: 600 }}>{workedDuration}</span>
          </Descriptions.Item>
          <Descriptions.Item label={t('hrOperations.attendance.lateMinutes', 'Đi muộn')}>
            {lateMinutes > 0 ? (
              <span style={{ color: 'var(--ant-color-error)', fontWeight: 600 }}>
                {lateDuration}
              </span>
            ) : (
              <span style={{ color: 'var(--ant-color-success)' }}>
                {t('hrOperations.attendance.punctualTag', 'Đúng giờ')}
              </span>
            )}
          </Descriptions.Item>
          <Descriptions.Item label={t('hrOperations.attendance.earlyLeaveMinutes', 'Về sớm')}>
            {earlyLeaveMinutes > 0 ? (
              <span style={{ color: 'var(--ant-color-primary)', fontWeight: 600 }}>
                {earlyLeaveDuration}
              </span>
            ) : (
              'Không'
            )}
          </Descriptions.Item>
          <Descriptions.Item label={t('hrOperations.attendance.source', 'Nguồn chấm công')}>
            <Tag color="cyan">{sourceLabel}</Tag>
          </Descriptions.Item>
        </Descriptions>

        {/* Hint footer */}
        <div className={styles.drawerHintBox}>
          <InfoCircleOutlined style={{ color: 'var(--ant-color-info)', marginTop: 2 }} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {t(
              'hrOperations.attendance.drawerInfoHint',
              'Thông tin chi tiết giờ vào, giờ ra và trạng thái chấm công ghi nhận từ hệ thống.',
            )}
          </Typography.Text>
        </div>
      </div>
    </Drawer>
  )
}
