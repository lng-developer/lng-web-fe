import type { TFunction } from 'i18next'

import type { Attendance } from '../../api/hrTimeApi'

export function attendanceStatusLabel(
  { status, checkInAt, checkOutAt }: Pick<Attendance, 'status' | 'checkInAt' | 'checkOutAt'>,
  t: TFunction,
): string {
  if (status === 'ERROR') {
    if (checkInAt && !checkOutAt) return t('hrOperations.attendance.statuses.MISSING_CHECKOUT')
    if (!checkInAt && checkOutAt) return t('hrOperations.attendance.statuses.MISSING_CHECKIN')
  }

  return t(`hrOperations.attendance.statuses.${status}`, { defaultValue: status })
}
