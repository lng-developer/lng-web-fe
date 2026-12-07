import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import * as auditHooks from '@/features/audit/hooks'
import { AuditLogPage } from '@/features/audit/pages/AuditLogPage'

vi.mock(import('@/shared/auth/useAuthStore'), async (importOriginal) => ({
  ...(await importOriginal()),
  usePermissions: () => ['AUDIT:READ'],
}))

vi.mock('@/features/audit/hooks', () => ({
  useAuditEventDetailQuery: () => ({}),
  useAuditEventsInfiniteQuery: vi.fn(() => ({})),
  useExportAuditCsvMutation: vi.fn(() => ({})),
}))

it('loads important events by default and switches the list and CSV to all events', async () => {
  render(<AuditLogPage />)

  expect(auditHooks.useAuditEventsInfiniteQuery).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: true }),
  )
  expect(auditHooks.useExportAuditCsvMutation).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: true }),
  )

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Event view' }))
  fireEvent.click(await screen.findByText('All events'))

  expect(auditHooks.useAuditEventsInfiniteQuery).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: false }),
  )
  expect(auditHooks.useExportAuditCsvMutation).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: false }),
  )
})
