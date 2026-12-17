import { expect, it } from 'vitest'

import { formatDuration } from '@/shared/i18n/formatDuration'
import i18n from '@/shared/i18n/i18n'

it.each([
  [0, '0 phút', '0 minutes'],
  [45, '45 phút', '45 minutes'],
  [60, '1 giờ', '1 hour'],
  [61, '1 giờ 1 phút', '1 hour 1 minute'],
  [438, '7 giờ 18 phút', '7 hours 18 minutes'],
  [1560, '26 giờ', '26 hours'],
])('formats %i elapsed minutes in Vietnamese and English', (minutes, vi, en) => {
  expect(formatDuration(minutes, i18n.getFixedT('vi'))).toBe(vi)
  expect(formatDuration(minutes, i18n.getFixedT('en'))).toBe(en)
})
