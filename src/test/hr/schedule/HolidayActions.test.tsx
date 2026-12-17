import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { App as AntdApp } from 'antd'
import { afterEach, expect, it, vi } from 'vitest'

import { HolidaysOverrides } from '@/features/hr/ScheduleCalendar/HolidaysOverrides'
import type { HolidaysOverridesModel } from '@/features/hr/ScheduleCalendar/HolidaysOverrides/useHolidaysOverrides'
import { useAuthStore } from '@/shared/auth/useAuthStore'
import i18n from '@/shared/i18n/i18n'

afterEach(() => {
  cleanup()
  useAuthStore.getState().reset()
})

function setup(...permissions: string[]) {
  useAuthStore.getState().setAuthData({
    account: { id: 'actor', email: 'actor@example.com', actionRbac: true, permissions },
  })
  const holiday = { id: 'holiday', name: 'Demo holiday', dateKey: '2026-12-21' }
  const override = { id: 'override', name: 'Demo override', dateKey: '2026-12-19' }
  const model = {
    holidays: { data: { items: [holiday] } },
    overrides: { data: { items: [override] } },
    holidayTypeLabel: () => 'Public',
    overrideKindLabel: () => 'Working',
    scopeTypeLabel: () => 'Global',
    editOverride: vi.fn(),
    removeHoliday: vi.fn(),
    editHoliday: vi.fn(),
  }
  render(
    <AntdApp>
      <HolidaysOverrides model={model as unknown as HolidaysOverridesModel} />
    </AntdApp>,
  )
  return { model, holiday, override }
}

it('requires a separate delete grant and confirmation for holidays', async () => {
  const { model, holiday } = setup('HR_HOLIDAYS:READ', 'HR_HOLIDAYS:DELETE')
  const row = within(screen.getByText(holiday.name).closest('tr')!)
  expect(row.queryByLabelText(i18n.t('hrOperations.common.edit'))).toBeNull()
  fireEvent.click(row.getByLabelText(i18n.t('hrOperations.common.delete')))
  expect(model.removeHoliday).not.toHaveBeenCalled()
  fireEvent.click(await screen.findByText(i18n.t('hrOperations.common.delete')))
  expect(model.removeHoliday).toHaveBeenCalledWith(holiday.id)
})

it('allows editing overrides without exposing holiday actions', () => {
  const { model, override } = setup('HR_CALENDAR_OVERRIDES:READ', 'HR_CALENDAR_OVERRIDES:UPDATE')
  expect(screen.queryByLabelText(i18n.t('hrOperations.common.delete'))).toBeNull()
  fireEvent.click(screen.getByLabelText(i18n.t('hrOperations.common.edit')))
  expect(model.editOverride).toHaveBeenCalledWith(override)
})
