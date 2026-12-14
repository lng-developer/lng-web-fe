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
    10,
  )
  expect(auditHooks.useExportAuditCsvMutation).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: true }),
  )

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Event view' }))
  fireEvent.click(await screen.findByText('All events'))

  expect(auditHooks.useAuditEventsInfiniteQuery).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: false }),
    10,
  )
  expect(auditHooks.useExportAuditCsvMutation).toHaveBeenLastCalledWith(
    expect.objectContaining({ importantOnly: false }),
  )
})

it('shows the current audit page and uses the selected size for server pages', async () => {
  const events = Array.from({ length: 11 }, (_, index) => ({
    id: `event-${index + 1}`,
    actorType: 'ACCOUNT',
    actorAccountId: null,
    actorSnapshot: {},
    actorLabel: `Audit actor ${index + 1}`,
    actorEmail: null,
    actorEmployeeCode: null,
    action: 'ORDER.UPDATED',
    entityType: 'ORDER',
    entityId: 'order-1',
    entityLabel: null,
    scopeType: null,
    scopeId: null,
    scopeLabel: null,
    outcome: 'SUCCEEDED' as const,
    source: 'HTTP' as const,
    requestId: null,
    ipAddress: null,
    userAgent: null,
    changes: null,
    metadata: {},
    createdAt: '2026-12-12T00:00:00Z',
  }))
  vi.mocked(auditHooks.useAuditEventsInfiniteQuery, { partial: true }).mockReturnValue({
    data: {
      pages: [
        { items: events.slice(0, 10), nextCursor: 'next-page' },
        { items: events.slice(10), nextCursor: null },
      ],
      pageParams: [undefined, 'next-page'],
    },
    hasNextPage: false,
  })
  render(<AuditLogPage />)

  expect(screen.getByText('Audit actor 10')).toBeVisible()
  expect(screen.queryByText('Audit actor 11')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Last page' }))
  expect(screen.getByText('Audit actor 11')).toBeVisible()
  expect(screen.queryByText('Audit actor 10')).not.toBeInTheDocument()

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Rows per page' }))
  fireEvent.click(await screen.findByText('100'))
  expect(auditHooks.useAuditEventsInfiniteQuery).toHaveBeenLastCalledWith(expect.any(Object), 100)
  expect(screen.getByText('Audit actor 10')).toBeVisible()
})
