import dayjs from 'dayjs'
import type { TFunction } from 'i18next'

import type { Attendance } from '../../api/hrTimeApi'
import {
  ATTENDANCE_TIME_ZONE,
  clockTimeMinutes,
  getAttendanceShift,
  getWorkedSession,
} from './attendanceShift'

export function attendanceStatusLabel(
  {
    status,
    checkInAt,
    checkOutAt,
    shift,
    scheduleSnapshot,
  }: Pick<Attendance, 'status' | 'checkInAt' | 'checkOutAt' | 'shift' | 'scheduleSnapshot'>,
  t: TFunction,
): string {
  if (status === 'ERROR') {
    if (checkInAt && !checkOutAt) return t('hrOperations.attendance.statuses.MISSING_CHECKOUT')
    if (!checkInAt && checkOutAt) return t('hrOperations.attendance.statuses.MISSING_CHECKIN')
  }

  if (status === 'HALF_DAY' && shift && checkInAt && checkOutAt) {
    const timezone = scheduleSnapshot?.timezone || ATTENDANCE_TIME_ZONE
    const checkIn = clockTimeMinutes(dayjs(checkInAt).tz(timezone).format('HH:mm'))
    const checkOut = clockTimeMinutes(dayjs(checkOutAt).tz(timezone).format('HH:mm'))
    const session = getWorkedSession(checkIn, checkOut, getAttendanceShift(shift))
    if (session) return t(`hrOperations.attendance.statuses.WORKED_${session}`)
  }

  return t(`hrOperations.attendance.statuses.${status}`, { defaultValue: status })
}
