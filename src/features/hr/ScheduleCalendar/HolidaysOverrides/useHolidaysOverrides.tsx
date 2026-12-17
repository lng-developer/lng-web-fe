import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Dayjs } from 'dayjs'

import { useActionAccess } from '@/shared/auth/permissions'
import { useFeedbackToast } from '@/shared/ui'

import {
  type CalendarOverride,
  type Holiday,
  deleteHoliday,
  getHoliday,
  listCalendarOverrides,
  listHolidays,
} from '../../api/hrOperationsApi'
import type { ScheduleEditorState } from '../ScheduleEditor/useScheduleEditor'

type UseHolidaysOverridesParams = {
  month: Dayjs
  canCalendarWrite: boolean
  canScheduleWrite: boolean
  openEditor: (editor: ScheduleEditorState) => void
}

export function useHolidaysOverrides({
  month,
  canCalendarWrite,
  canScheduleWrite,
  openEditor,
}: UseHolidaysOverridesParams) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const client = useQueryClient()
  const toast = useFeedbackToast()

  const range = {
    dateFrom: month.startOf('month').format('YYYY-MM-DD'),
    dateTo: month.endOf('month').format('YYYY-MM-DD'),
    limit: 100,
  }

  const overrides = useQuery({
    enabled: can('HR_CALENDAR_OVERRIDES:READ', true),
    queryKey: ['hr-operations', 'overrides', range.dateFrom],
    queryFn: () =>
      listCalendarOverrides({
        effectiveFrom: range.dateFrom,
        effectiveTo: range.dateTo,
        limit: 100,
      }),
  })

  const holidays = useQuery({
    enabled: can('HR_HOLIDAYS:READ', true),
    queryKey: ['hr-operations', 'holidays', range.dateFrom],
    queryFn: () => listHolidays(range),
  })

  const remove = useMutation({
    mutationFn: deleteHoliday,
    onSuccess: () => {
      toast('success', t('hrOperations.messages.saved'))
      void client.invalidateQueries({ queryKey: ['hr-operations', 'holidays'] })
    },
    onError: (error) => toast('error', t('hrOperations.messages.saveFailed'), error.message),
  })

  const loadHoliday = useMutation({
    mutationFn: getHoliday,
    onSuccess: (item) => openEditor({ kind: 'holiday', item }),
    onError: (error) => toast('error', t('hrOperations.messages.loadFailed'), error.message),
  })

  const overrideKindLabel = (value: string) =>
    t(`hrOperations.schedule.overrideKinds.${value}`, { defaultValue: value })

  const scopeTypeLabel = (value: string) =>
    t(`hrOperations.schedule.scopeTypes.${value}`, { defaultValue: value })

  const holidayTypeLabel = (value: string) =>
    t(`hrOperations.schedule.holidayTypes.${value}`, { defaultValue: value })

  return {
    holidays,
    overrides,
    canCalendarWrite,
    canScheduleWrite,
    holidayCount: (holidays.data?.items.length ?? 0) + (overrides.data?.items.length ?? 0),
    overrideKindLabel,
    scopeTypeLabel,
    holidayTypeLabel,
    addHoliday: () => openEditor({ kind: 'holiday' }),
    editHoliday: (item: Holiday) => loadHoliday.mutate(item.id),
    removeHoliday: (id: string) => remove.mutate(id),
    removingHoliday: remove.isPending ? remove.variables : undefined,
    editOverride: (item: CalendarOverride) => openEditor({ kind: 'override', item }),
    addOverride: () => openEditor({ kind: 'override' }),
  }
}

export type HolidaysOverridesModel = ReturnType<typeof useHolidaysOverrides>
