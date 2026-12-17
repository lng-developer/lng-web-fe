import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone'
import utc from 'dayjs/plugin/utc'

import type { Attendance } from '../../api/hrTimeApi'

dayjs.extend(utc)
dayjs.extend(timezone)

export const ATTENDANCE_TIME_ZONE = 'Asia/Ho_Chi_Minh'

export function getAttendanceDateTime(instant?: string, timeZone: string = ATTENDANCE_TIME_ZONE) {
  return dayjs(instant).tz(timeZone)
}

const officeShift = {
  startTime: '08:00',
  breakStart: '11:30',
  breakEnd: '13:00',
  endTime: '17:30',
  breakMinutes: 90,
}

export function getAttendanceShift(shift?: Attendance['shift']) {
  const startTime = shift?.startTime || officeShift.startTime
  const endTime = shift?.endTime || officeShift.endTime
  const isOfficeShift =
    startTime === officeShift.startTime &&
    endTime === officeShift.endTime &&
    (shift?.breakMinutes ?? officeShift.breakMinutes) === officeShift.breakMinutes

  return {
    startTime,
    endTime,
    breakStart: isOfficeShift ? officeShift.breakStart : null,
    breakEnd: isOfficeShift ? officeShift.breakEnd : null,
    breakMinutes: shift?.breakMinutes ?? (isOfficeShift ? officeShift.breakMinutes : 0),
    graceMinutes: shift?.graceMinutes ?? 0,
    hoursLabel: isOfficeShift
      ? `${startTime}–${officeShift.breakStart} / ${officeShift.breakEnd}–${endTime}`
      : `${startTime}–${endTime}`,
  }
}

export function clockTimeMinutes(time: string) {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

export function getWorkedSession(
  checkIn: number,
  checkOut: number,
  {
    startTime,
    endTime,
    breakStart,
    breakEnd,
  }: Pick<
    ReturnType<typeof getAttendanceShift>,
    'startTime' | 'endTime' | 'breakStart' | 'breakEnd'
  >,
) {
  if (!breakStart || !breakEnd || checkOut <= checkIn) return null

  const morning = checkIn < clockTimeMinutes(breakStart) && checkOut > clockTimeMinutes(startTime)
  const afternoon = checkIn < clockTimeMinutes(endTime) && checkOut > clockTimeMinutes(breakEnd)
  if (morning === afternoon) return null
  return morning ? 'MORNING' : 'AFTERNOON'
}
