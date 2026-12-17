import { fulfillmentWorkbenchPermissions, workspaceRouteLinks } from '@/app/router/workspaceRoutes'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { canOpenActionPage } from '@/shared/auth/pageAccess'
import { getHrNavigation } from '@/features/hr/hrNavigation'
import { getHrAccess } from '@/features/hr/hrViews'

export type AppCoreKey = 'portal' | 'hr' | 'system'

export type NavigationItem = {
  key: string
  path: string
  labelKey: string
}

export type NavigationGroup = {
  key: string
  labelKey: string
  items: NavigationItem[]
  standalone?: boolean
}

const organizationPermissions = [
  'DEPARTMENTS:READ',
  'DEPARTMENTS:WRITE',
  'TEAMS:READ',
  'TEAMS:WRITE',
]
const systemPermissions = [
  'AUTH:READ',
  'AUTH:WRITE',
  'AUDIT:READ',
  'MEDIA:READ',
  'CUSTOMERS:READ',
  'ORDERS:READ',
  'ORDERS:WRITE',
  'WORK_SCORES:READ',
  'WORK_SCORES:ADJUST',
  'DESIGN:WORK',
]

export const effectivePermissions = (account: CurrentAccount) =>
  new Set([...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)])

export const hasFinanceAccess = (account: CurrentAccount) =>
  account.roles.includes('SUPER_ADMIN') ||
  (account.actionRbac
    ? [...effectivePermissions(account)].some((code) =>
        /^(FINANCE_|SETTLEMENTS:|REFUNDS:|CASH_FLOW:)/.test(code),
      )
    : effectivePermissions(account).has('FINANCE:READ') ||
      effectivePermissions(account).has('FINANCE:WRITE'))

export const hasExplicitHrAccess = (permissions: Set<string>) =>
  [...permissions].some((permission) => permission.startsWith('HR_')) ||
  organizationPermissions.some((permission) => permissions.has(permission))

export const canReadHrDashboard = (permissions: Set<string>) =>
  [...permissions].some((permission) => permission.startsWith('HR_'))

export const canReadOperationsDashboard = (permissions: Set<string>) =>
  ['REPORTS:READ', 'FINANCE:READ', 'FINANCE:WRITE'].some((permission) =>
    permissions.has(permission),
  )

const getDashboardGroup = (
  core: AppCoreKey,
  permissions: Set<string>,
): NavigationGroup | undefined => {
  const item =
    core === 'portal' && canReadOperationsDashboard(permissions)
      ? { key: 'operations-dashboard', path: '/portal/dashboard' }
      : core === 'hr' && canReadHrDashboard(permissions)
        ? { key: 'hr-dashboard', path: '/hr/dashboard' }
        : core === 'system' &&
            ['AUTH:READ', 'AUDIT:READ'].some((permission) => permissions.has(permission))
          ? { key: 'system-dashboard', path: '/system/dashboard' }
          : null

  return item
    ? {
        key: 'dashboard',
        labelKey: 'shell.navigation.dashboard',
        standalone: true,
        items: [
          {
            ...item,
            labelKey: 'shell.navigation.dashboard',
          },
        ],
      }
    : undefined
}

const withDashboardGroup = (
  groups: NavigationGroup[],
  core: AppCoreKey,
  permissions: Set<string>,
): NavigationGroup[] => {
  const dashboardGroup = getDashboardGroup(core, permissions)
  return dashboardGroup ? [dashboardGroup, ...groups] : groups
}

const actionGroups: Record<'portal' | 'system', [string, string, [string, string, string][]][]> = {
  portal: [
    [
      'dashboard',
      'shell.navigation.dashboard',
      [['operations-dashboard', '/portal/dashboard', 'shell.navigation.dashboard']],
    ],
    [
      'orders',
      'shell.groups.legacyOrders',
      [
        ['orders', '/portal/orders', 'shell.navigation.orders'],
        ['integrations', '/portal/integrations', 'shell.navigation.integrations'],
        ['extensions', '/portal/extensions/clients', 'shell.navigation.integrations'],
        ['tracking', '/portal/extensions/tracking', 'legacyMenu.fulfillment'],
        ['chat', '/portal/chat', 'shell.navigation.chat'],
      ],
    ],
    [
      'team-tasks',
      'shell.groups.legacyTeamTasks',
      [
        ['design', '/portal/design/idea-tasks', 'shell.navigation.design'],
        ['production', '/portal/production', 'shell.navigation.production'],
        ['fulfillment', '/portal/fulfillment', 'legacyMenu.fulfillment'],
        ['shipments', '/portal/shipments', 'shell.navigation.shipments'],
        ['vendor-submissions', '/portal/vendor-submissions', 'shell.navigation.vendorSubmissions'],
      ],
    ],
    [
      'listing',
      'shell.groups.legacyListing',
      [
        ['shops', '/portal/shops', 'shell.navigation.shops'],
        ['catalog', '/portal/catalog', 'shell.navigation.catalog'],
        ['product-types', '/portal/catalog/product-types', 'shell.navigation.productTypes'],
        ['internal-templates', '/portal/catalog/templates', 'shell.navigation.internalTemplates'],
        ['mapping', '/portal/mapping', 'shell.navigation.mapping'],
        ['vendors', '/portal/vendors', 'shell.navigation.vendors'],
      ],
    ],
    [
      'finance',
      'shell.navigation.finance',
      [
        ['finance', '/portal/finance', 'shell.navigation.finance'],
        ['settlements', '/portal/finance/settlements', 'finance.settlements.settlement'],
        ['transactions', '/portal/finance/transactions', 'finance.transactions'],
        ['cash-flow', '/portal/finance/cash-flow', 'finance.cashFlow'],
      ],
    ],
    [
      'reports',
      'shell.navigation.reports',
      [['reports', '/portal/reports', 'shell.navigation.reports']],
    ],
  ],
  system: [
    [
      'dashboard',
      'shell.navigation.dashboard',
      [['system-dashboard', '/system/dashboard', 'shell.navigation.dashboard']],
    ],
    [
      'monitoring',
      'shell.groups.legacyMonitoring',
      [
        ['audit-log', '/portal/audit', 'shell.navigation.auditLog'],
        ['monitoring', '/portal/monitoring', 'shell.navigation.monitoring'],
      ],
    ],
    [
      'configuration',
      'shell.groups.legacyConfiguration',
      [
        ['accounts', '/auth/accounts', 'shell.navigation.accounts'],
        ['access-control', '/auth/access-control', 'shell.navigation.accessControl'],
        ['media', '/portal/media', 'shell.navigation.media'],
        ['customers', '/portal/customers', 'shell.navigation.customers'],
        ['customizations', '/portal/customizations', 'shell.navigation.customizations'],
        ['work-scores', '/portal/work-scores', 'shell.navigation.workScores'],
      ],
    ],
  ],
}

export function getContextNavigation(core: AppCoreKey, account: CurrentAccount): NavigationGroup[] {
  const permissions = effectivePermissions(account)
  const globalPermissions = new Set(account.permissions)
  if (account.actionRbac && core !== 'hr') {
    return actionGroups[core]
      .map(([key, labelKey, items]) => ({
        key,
        labelKey,
        standalone: key === 'dashboard',
        items: items
          .filter(
            ([, path]) =>
              account.roles.includes('SUPER_ADMIN') || canOpenActionPage(path, permissions),
          )
          .map(([itemKey, path, label]) => ({ key: itemKey, path, labelKey: label })),
      }))
      .filter((group) => group.items.length)
  }
  const canAccessFinance = hasFinanceAccess(account)
  if (core === 'portal') {
    return withDashboardGroup(
      [
        {
          key: 'orders',
          labelKey: 'shell.groups.legacyOrders',
          items: [
            permissions.has('ORDERS:READ') || permissions.has('ORDERS:WRITE')
              ? {
                  key: 'orders',
                  path: workspaceRouteLinks.orders,
                  labelKey: 'shell.navigation.orders',
                }
              : null,
            ['ORDERS:READ', 'ORDERS:WRITE', 'CATALOG:WRITE'].some((permission) =>
              permissions.has(permission),
            )
              ? {
                  key: 'integrations',
                  path: '/portal/integrations',
                  labelKey: 'shell.navigation.integrations',
                }
              : null,
          ].flatMap((item) => item ?? []),
        },
        {
          key: 'team-tasks',
          labelKey: 'shell.groups.legacyTeamTasks',
          items: [
            ['DESIGN:READ', 'DESIGN:WRITE', 'DESIGN:WORK', 'DESIGN:REVIEW'].some((permission) =>
              permissions.has(permission),
            )
              ? {
                  key: 'design',
                  path: '/portal/design/idea-tasks',
                  labelKey: 'shell.navigation.design',
                }
              : null,
            ['DESIGN:PSD_REQUEST'].some((permission) => permissions.has(permission))
              ? {
                  key: 'psd-requests',
                  path: '/portal/design/psd-tasks',
                  labelKey: 'legacyMenu.psdTasks',
                }
              : null,
            [
              'PRODUCTION:READ',
              'PRODUCTION:WRITE',
              'PRODUCTION:SCALE_WORK',
              'PRODUCTION:SCALE_ASSIGN',
              'PRODUCTION:QC_REVIEW',
              'DESIGN:WORK',
              'DESIGN:REVIEW',
            ].some((permission) => permissions.has(permission))
              ? {
                  key: 'production',
                  path: '/portal/production',
                  labelKey: 'shell.navigation.production',
                }
              : null,
            fulfillmentWorkbenchPermissions.some((permission) => permissions.has(permission))
              ? {
                  key: 'fulfillment',
                  path: workspaceRouteLinks.fulfillment,
                  labelKey: 'legacyMenu.fulfillment',
                }
              : null,
          ].flatMap((item) => item ?? []),
        },
        {
          key: 'listing',
          labelKey: 'shell.groups.legacyListing',
          items: [
            permissions.has('SHOPS:READ')
              ? { key: 'shops', path: '/portal/shops', labelKey: 'shell.navigation.shops' }
              : null,
            permissions.has('CATALOG:READ') || permissions.has('CATALOG:WRITE')
              ? { key: 'catalog', path: '/portal/catalog', labelKey: 'shell.navigation.catalog' }
              : null,
          ].filter((item): item is NavigationItem => item !== null),
        },
        {
          key: 'cost-centers',
          labelKey: 'shell.groups.legacyCostCenters',
          items: [
            permissions.has('CATALOG:READ') || permissions.has('CATALOG:WRITE')
              ? {
                  key: 'product-types',
                  path: '/portal/catalog/product-types',
                  labelKey: 'shell.navigation.productTypes',
                }
              : null,
            permissions.has('CATALOG:READ') || permissions.has('CATALOG:WRITE')
              ? {
                  key: 'internal-templates',
                  path: '/portal/catalog/templates',
                  labelKey: 'shell.navigation.internalTemplates',
                }
              : null,
            permissions.has('MAPPING:READ') || permissions.has('MAPPING:WRITE')
              ? { key: 'mapping', path: '/portal/mapping', labelKey: 'shell.navigation.mapping' }
              : null,
          ].filter((item): item is NavigationItem => item !== null),
        },
        {
          key: 'finance',
          labelKey: 'shell.navigation.finance',
          items: [
            canAccessFinance
              ? { key: 'finance', path: '/portal/finance', labelKey: 'shell.navigation.finance' }
              : null,
            canAccessFinance
              ? {
                  key: 'settlements',
                  path: '/portal/finance/settlements',
                  labelKey: 'finance.settlements.settlement',
                }
              : null,
          ].filter((item): item is NavigationItem => item !== null),
        },
        {
          key: 'reports',
          labelKey: 'shell.navigation.reports',
          items: [
            permissions.has('REPORTS:READ')
              ? { key: 'reports', path: '/portal/reports', labelKey: 'shell.navigation.reports' }
              : null,
          ].filter((item): item is NavigationItem => item !== null),
        },
      ].filter(({ items }) => items.length),
      'portal',
      permissions,
    )
  }
  if (core === 'system') {
    if (!systemPermissions.some((permission) => permissions.has(permission))) return []
    return withDashboardGroup(
      [
        {
          key: 'monitoring',
          labelKey: 'shell.groups.legacyMonitoring',
          items: [
            permissions.has('AUDIT:READ')
              ? { key: 'audit-log', path: '/portal/audit', labelKey: 'shell.navigation.auditLog' }
              : null,
            permissions.has('AUDIT:READ')
              ? {
                  key: 'monitoring',
                  path: '/portal/monitoring',
                  labelKey: 'shell.navigation.monitoring',
                }
              : null,
          ].filter((item): item is NavigationItem => item !== null),
        },
        {
          key: 'configuration',
          labelKey: 'shell.groups.legacyConfiguration',
          items: [
            permissions.has('AUTH:READ') || permissions.has('AUTH:WRITE')
              ? { key: 'accounts', path: '/auth/accounts', labelKey: 'shell.navigation.accounts' }
              : null,
            permissions.has('AUTH:READ') || permissions.has('AUTH:WRITE')
              ? {
                  key: 'access-control',
                  path: '/auth/access-control',
                  labelKey: 'shell.navigation.accessControl',
                }
              : null,
            globalPermissions.has('MEDIA:READ')
              ? { key: 'media', path: '/portal/media', labelKey: 'shell.navigation.media' }
              : null,
            permissions.has('CUSTOMERS:READ')
              ? {
                  key: 'customers',
                  path: '/portal/customers',
                  labelKey: 'shell.navigation.customers',
                }
              : null,
            permissions.has('ORDERS:READ') || permissions.has('ORDERS:WRITE')
              ? {
                  key: 'customizations',
                  path: '/portal/customizations',
                  labelKey: 'shell.navigation.customizations',
                }
              : null,
            ['WORK_SCORES:READ', 'WORK_SCORES:ADJUST', 'DESIGN:WORK'].some((permission) =>
              permissions.has(permission),
            )
              ? {
                  key: 'work-scores',
                  path: '/portal/work-scores',
                  labelKey: 'shell.navigation.workScores',
                }
              : null,
          ].filter((item): item is NavigationItem => item !== null),
        },
      ].filter(({ items }) => items.length),
      'system',
      permissions,
    )
  }

  const routes = getHrNavigation(getHrAccess(account), { includeSelf: true })
  const groups: NavigationGroup[] = [
    {
      key: 'personal',
      labelKey: 'shell.groups.personal',
      items: routes.filter(({ workspace }) => workspace === 'self').map(toItem),
    },
    {
      key: 'team',
      labelKey: 'shell.groups.team',
      items: routes.filter(({ workspace }) => workspace === 'team').map(toItem),
    },
    {
      key: 'operations',
      labelKey: 'shell.groups.hrOperations',
      items: routes.filter(({ workspace }) => workspace === 'operations').map(toItem),
    },
    {
      key: 'payroll',
      labelKey: 'shell.groups.payroll',
      items: routes.filter(({ workspace }) => workspace === 'payroll').map(toItem),
    },
  ]
  if (
    account.actionRbac
      ? canOpenActionPage('/organization', permissions) || account.roles.includes('SUPER_ADMIN')
      : organizationPermissions.some((permission) => globalPermissions.has(permission))
  ) {
    groups[2].items.push({
      key: 'organization',
      path: '/organization',
      labelKey: 'shell.navigation.organization',
    })
  }
  return withDashboardGroup(
    groups.filter(({ items }) => items.length),
    'hr',
    account.actionRbac &&
      !globalPermissions.has('HR_DASHBOARD:READ') &&
      !account.roles.includes('SUPER_ADMIN')
      ? new Set()
      : globalPermissions,
  )
}

export function getAvailableCores(account: CurrentAccount) {
  return (['portal', 'hr', 'system'] as const)
    .filter((key) => getContextNavigation(key, account).length)
    .map((key) => ({ key, labelKey: `shell.cores.${key}` }))
}

export function getCoreForPath(pathname: string): AppCoreKey | undefined {
  if (pathname.startsWith('/operations-dashboard') || pathname.startsWith('/foundation'))
    return 'portal'
  if (pathname.startsWith('/system/dashboard')) return 'system'
  if (
    pathname.startsWith('/portal/media') ||
    pathname.startsWith('/portal/customers') ||
    pathname.startsWith('/portal/customizations') ||
    pathname.startsWith('/portal/work-scores') ||
    pathname.startsWith('/portal/monitoring') ||
    pathname.startsWith('/portal/audit')
  )
    return 'system'
  if (pathname.startsWith('/portal')) return 'portal'
  if (pathname.startsWith('/hr') || pathname.startsWith('/organization')) return 'hr'
  if (pathname.startsWith('/auth')) return 'system'
  return undefined
}

export function getDefaultWorkspacePath(account: CurrentAccount) {
  const availableCores = getAvailableCores(account)
  const permissions = effectivePermissions(account)
  const core =
    availableCores.find(({ key }) => key === 'portal')?.key ??
    (hasExplicitHrAccess(permissions)
      ? availableCores.find(({ key }) => key === 'hr')?.key
      : availableCores.find(({ key }) => key === 'system')?.key) ??
    availableCores.find(({ key }) => key === 'hr')?.key
  if (!core) return '/operations-dashboard'
  const groups = getContextNavigation(core, account)
  if (core === 'portal') {
    return (
      groups.find(({ key }) => key === 'orders')?.items[0]?.path ??
      groups.find(({ key }) => key !== 'dashboard')?.items[0]?.path ??
      groups[0]?.items[0]?.path ??
      '/portal/orders'
    )
  }
  if (core === 'hr') {
    if (groups[0]?.key === 'dashboard') return groups[0].items[0]?.path ?? '/operations-dashboard'
    const priority = ['operations', 'payroll', 'team', 'personal']
    return (
      priority
        .map((key) => groups.find((group) => group.key === key)?.items[0]?.path)
        .find(Boolean) ?? '/operations-dashboard'
    )
  }
  return (
    groups.find(({ key }) => key !== 'dashboard')?.items[0]?.path ??
    groups[0]?.items[0]?.path ??
    '/operations-dashboard'
  )
}

export function getNavigationGroupForItem(groups: NavigationGroup[], itemKey?: string) {
  return groups.find((group) => group.items.some(({ key }) => key === itemKey))?.key
}

function toItem(route: ReturnType<typeof getHrNavigation>[number]): NavigationItem {
  const rootLabels: Record<string, string> = {
    self: 'shell.navigation.myDay',
    team: 'shell.navigation.teamOverview',
    operations: 'shell.navigation.hrOverview',
  }
  return { key: route.key, path: route.path, labelKey: rootLabels[route.key] ?? route.labelKey }
}
