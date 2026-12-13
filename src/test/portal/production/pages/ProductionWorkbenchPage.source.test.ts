import { describe, expect, it } from 'vitest'

import columnsSource from '@/features/portal/production/components/ProductionWorkbenchColumns.tsx?raw'
import modalsSource from '@/features/portal/production/components/ProductionWorkbenchActionModals.tsx?raw'
import rowSource from '@/features/portal/production/components/ProductionGroupedOrderRow.tsx?raw'
import querySource from '@/features/portal/production/hooks/useProductionTasksQuery.ts?raw'
import source from '@/features/portal/production/pages/ProductionWorkbenchPage.tsx?raw'

const combinedSource = `${source}\n${columnsSource}\n${modalsSource}\n${rowSource}`

describe('ProductionWorkbenchPage source contract', () => {
  it('uses deferred search and cached lists', () => {
    expect(combinedSource).toContain('useDeferredValue(search)')
    expect(querySource).toContain('placeholderData: keepPreviousData')
    expect(combinedSource).toContain('const displayedTasks = useDeferredValue(tasks.data)')
  })

  it('keeps expanded inline rows with full toolbar context', () => {
    expect(combinedSource).toContain('expandedRowRender: (row) =>')
    expect(combinedSource).toContain('expandedRowKeys')
    expect(combinedSource).toContain('showExpandColumn: false')
    expect(combinedSource).toContain('ProductionWorkbenchExpandedRow')
  })

  it('supports bulk actions with single-item fast path', () => {
    expect(combinedSource).toContain("if (input.kind === 'bulk-assign')")
    expect(combinedSource).toContain(
      'if (taskIds.length === 1) await assignProductionTask(taskIds[0], assigneeId)',
    )
    expect(combinedSource).toContain('else return bulkAssignProductionTasks(taskIds, assigneeId)')
    expect(combinedSource).toMatch(
      /onBulkAssign=\{handleBulkAssign\}|onBulkAssign=\{.*bulk-assign.*\}/,
    )
  })

  it('scopes assign permissions to the Scale queue and keeps QC operations separate', () => {
    expect(combinedSource).toContain('const canAssignScale =')
    expect(combinedSource).toContain("hasScopedPermission(account, 'DESIGN:REVIEW', 'team')")
    expect(combinedSource).toContain('canAssignTeam || canWriteProductionTask(task)')
    expect(combinedSource).toContain("canUseScopedPermission(account, 'PRODUCTION:QC_REVIEW'")
    expect(combinedSource).toContain('rowSelection={')
    expect(combinedSource).not.toContain('preserveSelectedRowKeys: true')
    expect(combinedSource).toMatch(
      /onPassSlot=\{handleQcSlotPass\}|onPassSlot=\{.*handleSetInspectionDecision.*PASSED.*\}/,
    )
    expect(combinedSource).toMatch(/onPass=\{handleInspectionPass\}|onPass=\{onPassInspect\}/)
  })

  it('keeps PSD-missing tasks in the blocked queue', () => {
    expect(combinedSource).toContain("psdReadyOnly: tab !== 'blocked'")
  })

  it('keeps queue navigation outside the queue card', () => {
    expect(source.indexOf('<div className={styles.queueToolbar}>')).toBeLessThan(
      source.indexOf('<section className={styles.queuePane}'),
    )
  })
})
