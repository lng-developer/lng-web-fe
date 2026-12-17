import { describe, expect, it } from 'vitest'

import { getDefaultHrPath, getHrNavigation } from '@/features/hr/hrNavigation'

const hrAccess = (
  globalPermissions: string[] = [],
  teamPermissions: string[] = [],
  teamIds: string[] = [],
) => ({
  globalPermissions,
  teamPermissions,
  teamIds,
})

describe('HR action navigation', () => {
  it('opens the aggregate workspace for global readers without a team assignment', () => {
    const permissions = ['HR_EMPLOYEES:LIST', 'HR_ATTENDANCE:READ']
    const routes = getHrNavigation({
      ...hrAccess(permissions),
      actionAccount: { actionRbac: true, permissions, scopes: [] },
    })
    expect(routes.filter((route) => route.workspace === 'team').map((route) => route.path)).toEqual(
      ['/hr/team', '/hr/team/members'],
    )
  })

  it('keeps department-only readers out of the team workspace', () => {
    const routes = getHrNavigation({
      ...hrAccess(),
      actionAccount: {
        actionRbac: true,
        permissions: [],
        scopes: [
          {
            assignmentId: 'dept-role',
            roles: [],
            resourceId: null,
            scopeType: 'department',
            scopeId: 'dept',
            permissions: ['HR_EMPLOYEES:LIST'],
          },
        ],
      },
    })
    expect(routes.map((route) => route.path)).toEqual(['/hr/operations/employees'])
  })

  it('limits action-mode navigation to the explicitly granted workspace', () => {
    const permissions = ['HR_PAYROLL:LIST_RESULTS', 'HR_EMPLOYEES:WRITE']
    expect(
      getHrNavigation({
        ...hrAccess(permissions),
        actionAccount: { actionRbac: true, permissions, scopes: [] },
      }).map(({ path }) => path),
    ).toEqual(['/hr/payroll'])
  })

  it('shows only self-service navigation without HR permissions', () => {
    expect(getHrNavigation(hrAccess()).map(({ path }) => path)).toEqual([
      '/hr/me',
      '/hr/me/schedule',
      '/hr/me/attendance',
      '/hr/me/requests',
      '/hr/me/payroll',
      '/hr/me/profile',
    ])
    expect(getDefaultHrPath(hrAccess())).toBe('/hr/me')
  })

  it('shows self-service routes without exposing manager operations', () => {
    const paths = getHrNavigation(
      hrAccess(['HR_ATTENDANCE:WRITE', 'HR_LEAVE:WRITE', 'HR_OVERTIME:WRITE']),
    ).map(({ path }) => path)

    expect(paths).toEqual([
      '/hr/me',
      '/hr/me/schedule',
      '/hr/me/attendance',
      '/hr/me/requests',
      '/hr/me/payroll',
      '/hr/me/profile',
    ])
    expect(getDefaultHrPath(hrAccess(['HR_ATTENDANCE:WRITE']))).toBe('/hr/me')
  })

  it('shows scoped team actions and organization operations independently', () => {
    expect(
      getHrNavigation(hrAccess([], ['HR_ATTENDANCE:READ', 'HR_LEAVE:READ'], ['team-sales'])).map(
        ({ path }) => path,
      ),
    ).toEqual([
      '/hr/me',
      '/hr/me/schedule',
      '/hr/me/attendance',
      '/hr/me/requests',
      '/hr/me/payroll',
      '/hr/me/profile',
      '/hr/team',
      '/hr/team/attendance',
      '/hr/team/requests',
      '/hr/team/members',
    ])
    expect(getHrNavigation(hrAccess(['HR_EMPLOYEES:WRITE'])).map(({ path }) => path)).toEqual([
      '/hr/me',
      '/hr/me/schedule',
      '/hr/me/attendance',
      '/hr/me/requests',
      '/hr/me/payroll',
      '/hr/me/profile',
      '/hr/operations',
      '/hr/operations/employees',
    ])
  })

  it('keeps payroll operations separate from personal payslips', () => {
    expect(getHrNavigation(hrAccess(['HR_PAYROLL:READ'])).map(({ path }) => path)).toEqual([
      '/hr/me',
      '/hr/me/schedule',
      '/hr/me/attendance',
      '/hr/me/requests',
      '/hr/me/payroll',
      '/hr/me/profile',
      '/hr/payroll',
    ])
  })
})
