import { expect, it } from 'vitest'

import { attendanceStatusLabel } from '@/features/hr/pages/Attendance/attendanceStatusLabel'
import i18n from '@/shared/i18n/i18n'

const morning = '2026-12-11T01:00:00.000Z'
const evening = '2026-12-11T10:30:00.000Z'

it.each([
  ['ERROR', morning, null, 'Thiếu giờ ra', 'Missing check-out'],
  ['ERROR', null, evening, 'Thiếu giờ vào', 'Missing check-in'],
  ['ERROR', null, null, 'Cần kiểm tra chấm công', 'Attendance needs review'],
  ['ERROR', morning, evening, 'Cần kiểm tra chấm công', 'Attendance needs review'],
  ['PRESENT', morning, evening, 'Có mặt', 'Present'],
])('labels %s with punches %s and %s', (status, checkInAt, checkOutAt, vi, en) => {
  const record = { status, checkInAt, checkOutAt }
  expect(attendanceStatusLabel(record, i18n.getFixedT('vi'))).toBe(vi)
  expect(attendanceStatusLabel(record, i18n.getFixedT('en'))).toBe(en)
})
