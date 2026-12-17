import { canActionAccess } from '@/shared/auth/permissions'
import { getHrWorkspaces, type HrAccess, type HrWorkspaceKey } from './hrViews'

export type HrRoute = {
  key: string
  path: string
  workspace: HrWorkspaceKey
  labelKey: string
  permissions?: string[]
}

const teamPermissions = [
  'HR_SCHEDULE:READ',
  'HR_SCHEDULE:WRITE',
  'HR_CALENDAR:READ',
  'HR_CALENDAR:WRITE',
  'HR_SATURDAY_ROTATION:WRITE',
  'HR_ATTENDANCE:READ',
  'HR_ATTENDANCE:MANAGE',
  'HR_LEAVE:READ',
  'HR_LEAVE:APPROVE',
  'HR_OVERTIME:READ',
  'HR_OVERTIME:APPROVE',
]

const routes: HrRoute[] = [
  { key: 'self', path: '/hr/me', workspace: 'self', labelKey: 'hrOperations.navigation.overview' },
  {
    key: 'self-schedule',
    path: '/hr/me/schedule',
    workspace: 'self',
    labelKey: 'hrOperations.navigation.schedule',
  },
  {
    key: 'self-attendance',
    path: '/hr/me/attendance',
    workspace: 'self',
    labelKey: 'hrOperations.navigation.attendance',
  },
  {
    key: 'self-requests',
    path: '/hr/me/requests',
    workspace: 'self',
    labelKey: 'hrOperations.navigation.requests',
  },
  {
    key: 'self-payroll',
    path: '/hr/me/payroll',
    workspace: 'self',
    labelKey: 'hrOperations.navigation.payroll',
  },
  {
    key: 'self-profile',
    path: '/hr/me/profile',
    workspace: 'self',
    labelKey: 'hrOperations.navigation.profile',
  },
  {
    key: 'team',
    path: '/hr/team',
    workspace: 'team',
    labelKey: 'hrOperations.navigation.overview',
  },
  {
    key: 'team-schedule',
    path: '/hr/team/schedule',
    workspace: 'team',
    labelKey: 'hrOperations.navigation.schedule',
    permissions: [
      'HR_SCHEDULE:READ',
      'HR_SCHEDULE:WRITE',
      'HR_CALENDAR:READ',
      'HR_CALENDAR:WRITE',
      'HR_SATURDAY_ROTATION:WRITE',
    ],
  },
  {
    key: 'team-attendance',
    path: '/hr/team/attendance',
    workspace: 'team',
    labelKey: 'hrOperations.navigation.attendance',
    permissions: ['HR_ATTENDANCE:READ', 'HR_ATTENDANCE:MANAGE'],
  },
  {
    key: 'team-requests',
    path: '/hr/team/requests',
    workspace: 'team',
    labelKey: 'hrOperations.navigation.requests',
    permissions: ['HR_LEAVE:READ', 'HR_LEAVE:APPROVE', 'HR_OVERTIME:READ', 'HR_OVERTIME:APPROVE'],
  },
  {
    key: 'team-members',
    path: '/hr/team/members',
    workspace: 'team',
    labelKey: 'hrOperations.navigation.members',
    permissions: teamPermissions,
  },
  {
    key: 'operations',
    path: '/hr/operations',
    workspace: 'operations',
    labelKey: 'hrOperations.navigation.overview',
  },
  {
    key: 'operations-employees',
    path: '/hr/operations/employees',
    workspace: 'operations',
    labelKey: 'hrOperations.navigation.employees',
    permissions: ['HR_EMPLOYEES:READ', 'HR_EMPLOYEES:WRITE'],
  },
  {
    key: 'operations-scheduling',
    path: '/hr/operations/scheduling',
    workspace: 'operations',
    labelKey: 'hrOperations.navigation.scheduling',
    permissions: ['HR_SCHEDULE:WRITE', 'HR_CALENDAR:WRITE'],
  },
  {
    key: 'operations-attendance',
    path: '/hr/operations/attendance',
    workspace: 'operations',
    labelKey: 'hrOperations.navigation.attendance',
    permissions: ['HR_ATTENDANCE:MANAGE'],
  },
  {
    key: 'operations-requests',
    path: '/hr/operations/requests',
    workspace: 'operations',
    labelKey: 'hrOperations.navigation.requests',
    permissions: ['HR_LEAVE:APPROVE', 'HR_OVERTIME:APPROVE'],
  },
  {
    key: 'operations-announcements',
    path: '/hr/operations/announcements',
    workspace: 'operations',
    labelKey: 'hrOperations.navigation.announcements',
    permissions: ['HR_ANNOUNCEMENTS:WRITE'],
  },
  {
    key: 'payroll',
    path: '/hr/payroll',
    workspace: 'payroll',
    labelKey: 'hrOperations.navigation.payroll',
  },
]

const schedule = [
  'HR_SHIFT_ASSIGNMENTS:READ',
  'HR_SHIFTS:READ',
  'HR_LOCATIONS:READ',
  'HR_SATURDAY_ROTATION:READ',
  'HR_CALENDAR_OVERRIDES:READ',
  'HR_HOLIDAYS:READ',
]
const actionRoutes: Record<string, string[]> = {
  self: [
    'HR_EMPLOYEES:READ_SELF',
    'HR_SCHEDULE:READ_SELF',
    'HR_ATTENDANCE:READ_SELF',
    'HR_LEAVE_BALANCES:READ_SELF',
    'HR_LEAVE:READ_SELF',
    'HR_OVERTIME:READ_SELF',
    'HR_PAYROLL:READ_SELF',
    'HR_ANNOUNCEMENTS:READ_SELF',
  ],
  'self-schedule': ['HR_SCHEDULE:READ_SELF'],
  'self-attendance': ['HR_ATTENDANCE:READ_SELF'],
  'self-requests': [
    'HR_LEAVE:READ_SELF',
    'HR_OVERTIME:READ_SELF',
    'HR_LEAVE:CREATE_SELF',
    'HR_OVERTIME:CREATE_SELF',
  ],
  'self-payroll': ['HR_PAYROLL:READ_SELF'],
  'self-profile': ['HR_EMPLOYEES:READ_SELF'],
  team: [
    'HR_EMPLOYEES:LIST',
    'HR_SHIFT_ASSIGNMENTS:READ',
    'HR_ATTENDANCE:READ',
    'HR_LEAVE:READ',
    'HR_OVERTIME:READ',
  ],
  'team-schedule': schedule,
  'team-attendance': ['HR_ATTENDANCE:READ'],
  'team-requests': ['HR_LEAVE:READ', 'HR_OVERTIME:READ'],
  'team-members': ['HR_EMPLOYEES:LIST'],
  operations: ['HR_DASHBOARD:READ'],
  'operations-employees': ['HR_EMPLOYEES:LIST'],
  'operations-scheduling': schedule,
  'operations-attendance': ['HR_ATTENDANCE:READ'],
  'operations-requests': ['HR_LEAVE:READ', 'HR_OVERTIME:READ'],
  'operations-announcements': ['HR_ANNOUNCEMENTS:READ'],
  payroll: [
    'HR_PAYROLL:LIST_RESULTS',
    'HR_PAYROLL:LIST_RUNS',
    'HR_PAYROLL:RUN',
    'HR_PAYROLL_SETTINGS:READ',
    'HR_PAYROLL_ADJUSTMENTS:READ',
  ],
}

export function getHrNavigation(access: HrAccess, options: { includeSelf?: boolean } = {}) {
  if (access.actionAccount) {
    return routes.filter((route) =>
      actionRoutes[route.key]?.some((code) => {
        const allowed = (scopeType: string, scopeId?: string | null) =>
          canActionAccess(access.actionAccount, code, false, { scopeType, scopeId })
        if (route.workspace === 'self') return allowed('own')
        if (route.workspace === 'team') {
          // The workspace API supports a global overview. The other team pages need a team ID.
          const aggregate = route.key === 'team' || route.key === 'team-members'
          return (
            (aggregate && allowed('global')) || access.teamIds.some((id) => allowed('team', id))
          )
        }
        return (
          allowed('global') ||
          access.actionAccount?.scopes.some(
            (scope) =>
              (scope.scopeType === 'department' || scope.scopeType === 'team') &&
              allowed(scope.scopeType, scope.scopeId),
          )
        )
      }),
    )
  }
  const global = new Set(access.globalPermissions)
  const team = new Set(access.teamPermissions)
  const workspaces = new Set(getHrWorkspaces(access).map(({ key }) => key))
  if (options.includeSelf) workspaces.add('self')
  return routes.filter(
    (route) =>
      workspaces.has(route.workspace) &&
      (!route.permissions ||
        route.permissions.some((permission) =>
          (route.workspace === 'team' ? new Set([...global, ...team]) : global).has(permission),
        )),
  )
}

export const getDefaultHrPath = (access: HrAccess) => getHrNavigation(access)[0]?.path
