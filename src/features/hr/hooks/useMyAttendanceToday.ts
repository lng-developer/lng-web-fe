import { useQuery } from '@tanstack/react-query'

import { hrKeys } from '../api/hrKeys'
import { listMyAttendance } from '../api/hrTimeApi'

export const useMyAttendanceToday = (dateKey: string, enabled: boolean) =>
  useQuery({
    queryKey: hrKeys.timeAttendance('me', ['capabilities', dateKey]),
    queryFn: ({ signal }) =>
      listMyAttendance({ dateFrom: dateKey, dateTo: dateKey, limit: 1000 }, signal),
    enabled,
  })
