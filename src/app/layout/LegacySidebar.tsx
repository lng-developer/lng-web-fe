import {
  cloneElement,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AccountBookOutlined,
  ApartmentOutlined,
  AppstoreAddOutlined,
  BgColorsOutlined,
  BookOutlined,
  BulbOutlined,
  CalendarOutlined,
  CarOutlined,
  ClockCircleOutlined,
  ContactsOutlined,
  DashboardOutlined,
  DesktopOutlined,
  DollarOutlined,
  DoubleLeftOutlined,
  DoubleRightOutlined,
  ExperimentOutlined,
  FileDoneOutlined,
  FileImageOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  FormatPainterOutlined,
  FundOutlined,
  HistoryOutlined,
  InboxOutlined,
  LineChartOutlined,
  NotificationOutlined,
  PictureOutlined,
  PropertySafetyOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  ShoppingOutlined,
  SwapOutlined,
  SyncOutlined,
  TeamOutlined,
  TrophyOutlined,
  UnorderedListOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Badge, Layout, Menu, Tooltip } from 'antd'

import { fulfillmentWorkbenchPermissions, workspaceRouteLinks } from '@/app/router/workspaceRoutes'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { canOpenActionPage } from '@/shared/auth/pageAccess'
import { brandAssets } from '@/shared/config/brandAssets'
import { useSidebarBadges } from './useSidebarBadges'
import { useRoutePreloadIntent } from './useRoutePreloadIntent'

import {
  canReadHrDashboard,
  canReadOperationsDashboard,
  effectivePermissions,
  getCoreForPath,
  hasExplicitHrAccess,
  type NavigationGroup,
  type NavigationItem,
} from './appNavigation'
import { getRememberedCoreRoute } from './coreRouteMemory'
import styles from './LegacySidebar.module.scss'

const { Sider } = Layout

type LegacyMenuItem = {
  key: string
  labelKey: string
  icon: ReactNode
  className?: string
  tooltipKey?: string
  children?: LegacyMenuItem[]
}

type LegacyRailItem = {
  key: string
  labelKey: string
  icon: ReactNode
  path?: string
}

const topMenus: LegacyRailItem[] = [
  {
    key: 'dashboard',
    path: '/portal/dashboard',
    labelKey: 'shell.navigation.dashboard',
    icon: <DashboardOutlined />,
  },
  { key: 'sales', labelKey: 'legacyMenu.sales', icon: <FundOutlined /> },
  { key: 'fulfillment', labelKey: 'legacyMenu.fulfillment', icon: <AccountBookOutlined /> },
  { key: 'design', labelKey: 'legacyMenu.design', icon: <BgColorsOutlined /> },
  { key: 'vendor', labelKey: 'legacyMenu.vendor', icon: <ShopOutlined /> },
  { key: 'extensions', labelKey: 'legacyMenu.extensions', icon: <AppstoreAddOutlined /> },
]

const hrTopMenus: LegacyRailItem[] = [
  {
    key: 'hr-dashboard',
    path: '/hr/dashboard',
    labelKey: 'shell.navigation.dashboard',
    icon: <DashboardOutlined />,
  },
  { key: 'hr', labelKey: 'shell.cores.hr', icon: <TeamOutlined /> },
]

const bottomMenus: LegacyRailItem[] = [
  { key: 'system', labelKey: 'legacyMenu.setting', icon: <SettingOutlined /> },
]
const emptyBottomMenuGroups: Partial<Record<'portal' | 'hr' | 'system', NavigationGroup[]>> = {
  portal: [],
  hr: [],
  system: [],
}

const detailMenus: Record<string, LegacyMenuItem[]> = {
  sales: [
    {
      key: workspaceRouteLinks.orders,
      labelKey: 'legacyMenu.orders',
      icon: <InboxOutlined />,
      children: [
        {
          key: workspaceRouteLinks.ordersBySalesChannel('amazon'),
          labelKey: 'legacyMenu.amazon',
          icon: <ShopOutlined />,
        },
        {
          key: workspaceRouteLinks.ordersBySalesChannel('etsy'),
          labelKey: 'legacyMenu.etsy',
          icon: <ShopOutlined />,
        },
        {
          key: workspaceRouteLinks.ordersBySalesChannel('shopify'),
          labelKey: 'legacyMenu.shopify',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: workspaceRouteLinks.teamTasks,
      labelKey: 'legacyMenu.teamTasks',
      icon: <BookOutlined />,
    },
    {
      key: 'listing',
      labelKey: 'legacyMenu.listing',
      icon: <UnorderedListOutlined />,
      children: [
        {
          key: '/portal/catalog',
          labelKey: 'shell.navigation.catalog',
          icon: <UnorderedListOutlined />,
        },
        {
          key: '/portal/listing/amazon',
          labelKey: 'legacyMenu.amzListing',
          icon: <ShopOutlined />,
        },
        {
          key: '/portal/listing/etsy',
          labelKey: 'legacyMenu.etsyListing',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: 'cost-centers',
      labelKey: 'legacyMenu.costCenters',
      icon: <PropertySafetyOutlined />,
      children: [
        {
          key: '/portal/catalog/product-types',
          labelKey: 'shell.navigation.productTypes',
          icon: <InboxOutlined />,
        },
        {
          key: '/portal/catalog/templates',
          labelKey: 'shell.navigation.internalTemplates',
          icon: <FileImageOutlined />,
        },
        {
          key: '/portal/mapping',
          labelKey: 'shell.navigation.mapping',
          icon: <SwapOutlined />,
        },
      ],
    },
    {
      key: 'reports',
      labelKey: 'legacyMenu.reports',
      icon: <FileDoneOutlined />,
      children: [
        {
          key: '/portal/reports',
          labelKey: 'reports.tabs.workspace',
          icon: <FileDoneOutlined />,
        },
        {
          key: 'reports-order-cost',
          labelKey: 'legacyMenu.ordersCost',
          icon: <ShoppingOutlined />,
          className: styles.reportChannel,
          children: [
            {
              key: '/portal/reports/amazon/order-cost',
              labelKey: 'legacyMenu.amazon',
              icon: <ShopOutlined />,
              className: styles.reportChannelItem,
            },
            {
              key: '/portal/reports/etsy/order-cost',
              labelKey: 'legacyMenu.etsy',
              icon: <ShopOutlined />,
              className: styles.reportChannelItem,
            },
          ],
        },
        {
          key: 'reports-ads',
          labelKey: 'legacyMenu.adsReport',
          icon: <NotificationOutlined />,
          className: styles.reportChannel,
          children: [
            {
              key: '/portal/reports/amazon/ads',
              labelKey: 'legacyMenu.amazon',
              icon: <ShopOutlined />,
              className: styles.reportChannelItem,
            },
            {
              key: '/portal/reports/etsy/ads',
              labelKey: 'legacyMenu.etsy',
              icon: <ShopOutlined />,
              className: styles.reportChannelItem,
            },
          ],
        },
        {
          key: '/portal/reports/product-sales',
          labelKey: 'reports.productSales.title',
          icon: <ShoppingOutlined />,
        },
        {
          key: 'reports-sales',
          labelKey: 'legacyMenu.saleReport',
          icon: <FileSearchOutlined />,
          className: styles.reportChannel,
          children: [
            {
              key: '/portal/reports/amazon/sales',
              labelKey: 'legacyMenu.amazon',
              icon: <ShopOutlined />,
              className: styles.reportChannelItem,
            },
            {
              key: '/portal/reports/etsy/sales',
              labelKey: 'legacyMenu.etsy',
              icon: <ShopOutlined />,
              className: styles.reportChannelItem,
            },
          ],
        },
      ],
    },
    {
      key: '/portal/monitoring',
      labelKey: 'legacyMenu.monitoring',
      icon: <SyncOutlined />,
    },
    {
      key: 'configuration',
      labelKey: 'legacyMenu.configuration',
      icon: <SettingOutlined />,
      children: [
        {
          key: '/portal/shops',
          labelKey: 'shell.navigation.shops',
          icon: <ShopOutlined />,
        },
        {
          key: '/portal/integrations',
          labelKey: 'shell.navigation.integrations',
          icon: <AppstoreAddOutlined />,
        },
      ],
    },
  ],
  fulfillment: [
    {
      key: workspaceRouteLinks.fulfillment,
      labelKey: 'legacyMenu.fulfillment',
      icon: <CarOutlined />,
    },
    {
      key: workspaceRouteLinks.vendorSubmissions,
      labelKey: 'shell.navigation.vendorSubmissions',
      icon: <InboxOutlined />,
    },
    {
      key: 'scale',
      labelKey: 'legacyMenu.scale',
      icon: <AccountBookOutlined />,
      children: [
        {
          key: '/portal/production/scale?salesChannelCode=AMAZON',
          labelKey: 'legacyMenu.amazonScale',
          icon: <ShopOutlined />,
        },
        {
          key: '/portal/production/scale?salesChannelCode=ETSY',
          labelKey: 'legacyMenu.etsyScale',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: 'qc',
      labelKey: 'legacyMenu.qc',
      icon: <ExperimentOutlined />,
      children: [
        {
          key: '/portal/production/qc?salesChannelCode=AMAZON',
          labelKey: 'legacyMenu.amazonQc',
          icon: <ShopOutlined />,
        },
        {
          key: '/portal/production/qc?salesChannelCode=ETSY',
          labelKey: 'legacyMenu.etsyQc',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: '/portal/production/scores',
      labelKey: 'portal.production.scores',
      icon: <FundOutlined />,
    },
  ],
  design: [
    {
      key: '/portal/design/idea-tasks',
      labelKey: 'portal.design.ideaTasks',
      icon: <BulbOutlined />,
      children: [
        {
          key: workspaceRouteLinks.designIdeaTasksBySalesChannel('amazon'),
          labelKey: 'portal.design.amazonTasks',
          icon: <ShopOutlined />,
        },
        {
          key: workspaceRouteLinks.designIdeaTasksBySalesChannel('etsy'),
          labelKey: 'portal.design.etsyTasks',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: '/portal/design/psd-tasks',
      labelKey: 'portal.design.psdTasks',
      icon: <FileImageOutlined />,
      children: [
        {
          key: workspaceRouteLinks.designPsdTasksBySalesChannel('amazon'),
          labelKey: 'portal.design.amazonTasks',
          icon: <ShopOutlined />,
        },
        {
          key: workspaceRouteLinks.designPsdTasksBySalesChannel('etsy'),
          labelKey: 'portal.design.etsyTasks',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: '/portal/design/png-tasks',
      labelKey: 'portal.design.pngTasks',
      icon: <PictureOutlined />,
      children: [
        {
          key: workspaceRouteLinks.designPngTasksBySalesChannel('amazon'),
          labelKey: 'portal.design.amazonTasks',
          icon: <ShopOutlined />,
        },
        {
          key: workspaceRouteLinks.designPngTasksBySalesChannel('etsy'),
          labelKey: 'portal.design.etsyTasks',
          icon: <ShopOutlined />,
        },
      ],
    },
    {
      key: '/portal/design/scores',
      labelKey: 'portal.design.scores',
      icon: <TrophyOutlined />,
    },
    {
      key: '/portal/design/files',
      labelKey: 'portal.design.designFiles',
      icon: <FileImageOutlined />,
    },
    {
      key: '/portal/media',
      labelKey: 'shell.navigation.media',
      icon: <PictureOutlined />,
    },
  ],
  vendor: [
    {
      key: '/portal/vendors',
      labelKey: 'shell.navigation.vendors',
      icon: <UnorderedListOutlined />,
    },
    {
      key: '/portal/vendors?tab=products',
      labelKey: 'legacyMenu.vendorProducts',
      icon: <FileTextOutlined />,
    },
    {
      key: '/portal/vendors?tab=migration',
      labelKey: 'portal.vendors.tabs.migration',
      icon: <InboxOutlined />,
    },
  ],
  extensions: [
    {
      key: '/portal/extensions/clients',
      labelKey: 'legacyMenu.clientsAutomation',
      icon: <DesktopOutlined />,
    },
    {
      key: '/portal/extensions/tracking',
      labelKey: 'legacyMenu.trackingAutomation',
      icon: <CarOutlined />,
    },
    {
      key: '/portal/extensions/logs',
      labelKey: 'legacyMenu.syncJobsLogs',
      icon: <FileDoneOutlined />,
    },
  ],
}

const financeMenuItem: LegacyMenuItem = {
  key: 'finance',
  labelKey: 'shell.navigation.finance',
  icon: <DollarOutlined />,
  children: [
    {
      key: '/portal/finance',
      labelKey: 'finance.tabs.overview',
      tooltipKey: 'finance.tooltips.overview',
      icon: <DollarOutlined />,
    },
    {
      key: '/portal/finance/settlements',
      labelKey: 'finance.settlements.settlement',
      tooltipKey: 'finance.tooltips.settlement',
      icon: <DollarOutlined />,
    },
    {
      key: '/portal/finance/cash-flow',
      labelKey: 'finance.cashFlow',
      tooltipKey: 'finance.tooltips.cashFlow',
      icon: <DollarOutlined />,
    },
    {
      key: '/portal/finance/transactions',
      labelKey: 'finance.transactions',
      tooltipKey: 'finance.tooltips.transactions',
      icon: <DollarOutlined />,
    },
  ],
}

class ActionMenuPermissions extends Set<string> {}
const adminRoles = new Set(['SUPER_ADMIN', 'SUPER ADMIN', 'ADMIN'])

function getPermissionsSet(account?: CurrentAccount): Set<string> | null {
  if (!account) return null
  const isAdmin = account.roles?.some((role) => adminRoles.has(role.toUpperCase()))
  if (account.actionRbac && !account.roles.includes('SUPER_ADMIN')) {
    return new ActionMenuPermissions(effectivePermissions(account))
  }
  if (isAdmin) return null
  return effectivePermissions(account)
}

function canAccessItemDirectly(
  item: LegacyMenuItem,
  permissions: Set<string>,
  financeVisible: boolean,
): boolean {
  const key = item.key
  if (permissions instanceof ActionMenuPermissions) {
    if (item.children?.length) return true
    if (key === '/portal/reports')
      return [
        'READ_DAILY',
        'READ_SELLER',
        'READ_SELLER_DAILY',
        'READ_COVERAGE',
        'READ_ORDER_PROFIT',
        'READ_TEAM',
        'READ_ADS_DAILY',
        'READ_ADS_CHANNEL',
      ].some((action) => permissions.has('REPORTS:' + action))
    return key.startsWith('/') && canOpenActionPage(key, permissions)
  }

  if (key === 'finance' || key.startsWith('/portal/finance')) {
    return financeVisible
  }

  if (key === workspaceRouteLinks.orders || key.startsWith('/portal/orders')) {
    return permissions.has('ORDERS:READ') || permissions.has('ORDERS:WRITE')
  }

  if (key === workspaceRouteLinks.teamTasks || key === '/portal/team-tasks') {
    return permissions.has('ORDERS:READ') || permissions.has('ORDERS:WRITE')
  }

  if (key === 'listing' || key.startsWith('/portal/listing')) {
    return permissions.has('CATALOG:READ') || permissions.has('CATALOG:WRITE')
  }

  if (key === '/portal/catalog/product-types' || key === '/portal/catalog/templates') {
    return permissions.has('CATALOG:READ') || permissions.has('CATALOG:WRITE')
  }

  if (key.startsWith('/portal/catalog')) {
    return permissions.has('CATALOG:READ') || permissions.has('CATALOG:WRITE')
  }

  if (key === '/portal/mapping' || key.startsWith('/portal/mapping')) {
    return permissions.has('MAPPING:READ') || permissions.has('MAPPING:WRITE')
  }

  if (key === 'reports' || key.startsWith('reports-') || key.startsWith('/portal/reports')) {
    return permissions.has('REPORTS:READ')
  }

  if (
    key === '/portal/monitoring' ||
    key.startsWith('/portal/monitoring') ||
    key.startsWith('/auth/monitoring') ||
    key.startsWith('/auth/audit-log') ||
    key.startsWith('/portal/audit')
  ) {
    return permissions.has('AUDIT:READ')
  }

  if (key === '/portal/shops' || key.startsWith('/portal/shops')) {
    return permissions.has('SHOPS:READ')
  }

  if (key === '/portal/integrations' || key.startsWith('/portal/integrations')) {
    return (
      permissions.has('ORDERS:READ') ||
      permissions.has('ORDERS:WRITE') ||
      permissions.has('CATALOG:WRITE')
    )
  }

  if (key === workspaceRouteLinks.fulfillment) {
    return fulfillmentWorkbenchPermissions.some((permission) => permissions.has(permission))
  }

  if (key === '/portal/shipments' || key.startsWith('/portal/shipments')) {
    return permissions.has('SHIPMENTS:READ') || permissions.has('SHIPMENTS:WRITE')
  }

  if (
    key === '/portal/production/scores' ||
    key.startsWith('/portal/production/scores') ||
    key === '/portal/work-scores' ||
    key.startsWith('/portal/work-scores')
  ) {
    return [
      'PRODUCTION:READ',
      'PRODUCTION:WRITE',
      'PRODUCTION:SCALE_WORK',
      'WORK_SCORES:READ',
      'WORK_SCORES:ADJUST',
    ].some((p) => permissions.has(p))
  }

  if (
    key === 'scale' ||
    key.startsWith('/portal/production/scale') ||
    key === 'qc' ||
    key.startsWith('/portal/production/qc') ||
    key.startsWith('/portal/production')
  ) {
    return [
      'PRODUCTION:READ',
      'PRODUCTION:WRITE',
      'PRODUCTION:SCALE_WORK',
      'PRODUCTION:SCALE_ASSIGN',
      'PRODUCTION:QC_REVIEW',
      'DESIGN:WORK',
      'DESIGN:REVIEW',
    ].some((p) => permissions.has(p))
  }

  if (key === '/portal/work-scores' || key.startsWith('/portal/work-scores')) {
    return ['WORK_SCORES:READ', 'WORK_SCORES:ADJUST', 'DESIGN:WORK', 'PRODUCTION:SCALE_WORK'].some(
      (p) => permissions.has(p),
    )
  }

  if (key === '/portal/vendor-submissions' || key.startsWith('/portal/vendor-submissions')) {
    return permissions.has('VENDOR_SUBMISSIONS:READ')
  }

  if (
    (key.startsWith('/portal/design/psd') || key.startsWith('/portal/design/files')) &&
    permissions.has('DESIGN:PSD_REQUEST')
  )
    return true

  if (
    key === '/portal/design/idea-tasks' ||
    key.startsWith('/portal/design/idea') ||
    key === '/portal/design/psd-tasks' ||
    key.startsWith('/portal/design/psd') ||
    key === '/portal/design/png-tasks' ||
    key.startsWith('/portal/design/png') ||
    key === '/portal/design/files' ||
    key.startsWith('/portal/design/files')
  ) {
    return ['DESIGN:READ', 'DESIGN:WRITE', 'DESIGN:WORK', 'DESIGN:REVIEW'].some((p) =>
      permissions.has(p),
    )
  }

  if (key === '/portal/design/scores' || key.startsWith('/portal/design/scores')) {
    return [
      'DESIGN:READ',
      'DESIGN:WRITE',
      'DESIGN:WORK',
      'DESIGN:REVIEW',
      'WORK_SCORES:READ',
      'WORK_SCORES:ADJUST',
    ].some((p) => permissions.has(p))
  }

  if (key === '/portal/media' || key.startsWith('/portal/media')) {
    return permissions.has('MEDIA:READ')
  }

  if (key === '/portal/vendors' || key.startsWith('/portal/vendors')) {
    return permissions.has('VENDORS:READ') || permissions.has('VENDORS:WRITE')
  }

  if (key.startsWith('/portal/extensions')) {
    return permissions.has('ORDERS:WRITE') || permissions.has('CATALOG:WRITE')
  }

  if (key === 'cost-centers' || key === 'configuration') {
    return true
  }

  return true
}

function filterLegacyMenuItems(
  items: LegacyMenuItem[],
  permissions: Set<string> | null,
  financeVisible: boolean,
): LegacyMenuItem[] {
  if (!permissions) return items

  const result: LegacyMenuItem[] = []
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      const filteredChildren = filterLegacyMenuItems(item.children, permissions, financeVisible)
      if (filteredChildren.length > 0 && canAccessItemDirectly(item, permissions, financeVisible)) {
        result.push({
          ...item,
          children: filteredChildren,
        })
      }
    } else if (canAccessItemDirectly(item, permissions, financeVisible)) {
      result.push(item)
    }
  }
  return result
}

function getDetailMenu(menuKey: string, financeVisible: boolean, permissions?: Set<string> | null) {
  const items = detailMenus[menuKey]
  if (!items) return undefined
  const allItems = menuKey === 'sales' && financeVisible ? [...items, financeMenuItem] : items
  return filterLegacyMenuItems(allItems, permissions ?? null, financeVisible)
}

function toMenuItems(
  items: LegacyMenuItem[],
  t: (key: string) => string,
  badgeCounts: Partial<Record<string, number>> = {},
): Parameters<typeof Menu>[0]['items'] {
  return items.map((item) => {
    const labelNode = (
      <span className={styles.menuLabel}>
        <span className={styles.menuLabelText}>
          {item.children ? t(item.labelKey) : <Link to={item.key}>{t(item.labelKey)}</Link>}
        </span>
        {(badgeCounts[item.key] ?? 0) > 0 ? (
          <span className={styles.menuBadge}>
            <Badge count={badgeCounts[item.key]} overflowCount={99} />
          </span>
        ) : null}
      </span>
    )

    return {
      key: item.key,
      icon: item.icon
        ? cloneElement(item.icon as ReactElement<{ 'aria-hidden'?: boolean }>, {
            'aria-hidden': true,
          })
        : undefined,
      className: item.className,
      label: item.tooltipKey ? (
        <Tooltip title={t(item.tooltipKey)} placement="right" mouseEnterDelay={0.3}>
          {labelNode}
        </Tooltip>
      ) : (
        labelNode
      ),
      children: item.children ? toMenuItems(item.children, t, badgeCounts) : undefined,
    }
  })
}

function matchesRoute(key: string, pathname: string, search: string) {
  if (!key.startsWith('/')) return false
  if (
    key === workspaceRouteLinks.fulfillment &&
    (pathname === workspaceRouteLinks.shipments ||
      (pathname === workspaceRouteLinks.vendorSubmissions &&
        new URLSearchParams(search).has('resourceId')) ||
      pathname.startsWith(workspaceRouteLinks.shipments + '/'))
  ) {
    return true
  }
  if (
    key === '/portal/dashboard' &&
    (pathname === '/operations-dashboard' || pathname === '/foundation')
  ) {
    return true
  }
  if (key === '/portal/reports') return pathname === key
  if (key.includes('?')) {
    const [keyPath, keyQuery] = key.split('?')
    if (pathname !== keyPath && !pathname.startsWith(`${keyPath}/`)) {
      return false
    }
    const keyParams = new URLSearchParams(keyQuery)
    const currentParams = new URLSearchParams(search)
    for (const [paramName, paramValue] of keyParams.entries()) {
      if (currentParams.get(paramName)?.toUpperCase() !== paramValue.toUpperCase()) {
        return false
      }
    }
    return true
  }
  return pathname === key || pathname.startsWith(`${key}/`)
}

function findOpenKeys(
  items: LegacyMenuItem[],
  pathname: string,
  search: string,
): string[] | undefined {
  for (const item of items) {
    const childKeys = item.children && findOpenKeys(item.children, pathname, search)
    if (childKeys) return [item.key, ...childKeys]
    if (matchesRoute(item.key, pathname, search)) return []
  }
}

function getRouteMenuState(
  pathname: string,
  search: string,
  bottomMenuGroups: Partial<Record<'portal' | 'hr' | 'system', NavigationGroup[]>>,
  financeVisible = false,
  permissions?: Set<string> | null,
) {
  if (pathname === '/hr/dashboard') {
    return { menuKey: 'hr-dashboard', openKeys: [] }
  }
  if (
    pathname === '/portal/dashboard' ||
    pathname === '/operations-dashboard' ||
    pathname === '/foundation'
  ) {
    return { menuKey: 'dashboard', openKeys: [] }
  }

  for (const menuKey of Object.keys(detailMenus)) {
    const items = getDetailMenu(menuKey, financeVisible, permissions) ?? []
    const openKeys = findOpenKeys(items, pathname, search)
    if (openKeys) return { menuKey, openKeys }
  }

  const core = getCoreForPath(pathname)
  const menuKey = core === 'hr' ? 'hr' : core === 'system' ? 'system' : 'sales'
  const items =
    getDetailMenu(menuKey, financeVisible, permissions) ??
    (menuKey === 'hr' || menuKey === 'system'
      ? toLegacyMenuItems(bottomMenuGroups[menuKey] ?? [])
      : [])
  return { menuKey, openKeys: findOpenKeys(items, pathname, search) ?? [] }
}

function iconForNavigationItem(item: NavigationItem) {
  if (item.key.includes('dashboard')) return <DashboardOutlined />
  if (item.key.includes('schedule')) return <CalendarOutlined />
  if (item.key.includes('attendance')) return <ClockCircleOutlined />
  if (item.key.includes('request') || item.key.includes('approval')) return <FileTextOutlined />
  if (item.key.includes('payroll')) return <DollarOutlined />
  if (item.key.includes('member') || item.key === 'team') return <TeamOutlined />
  if (item.key === 'organization') return <ApartmentOutlined />
  if (item.key === 'audit-log' || item.path.includes('audit')) return <HistoryOutlined />
  if (item.key === 'monitoring' || item.path.includes('monitoring')) return <LineChartOutlined />
  if (item.key === 'accounts' || item.path.includes('accounts')) return <TeamOutlined />
  if (item.key === 'access-control' || item.path.includes('access'))
    return <SafetyCertificateOutlined />
  if (item.key === 'media' || item.path.includes('media')) return <PictureOutlined />
  if (item.key === 'customers' || item.path.includes('customers')) return <ContactsOutlined />
  if (item.key === 'customizations' || item.path.includes('customizations'))
    return <FormatPainterOutlined />
  if (
    item.key === 'work-scores' ||
    item.path.includes('work-scores') ||
    item.path.includes('scores')
  )
    return <TrophyOutlined />
  if (item.path.startsWith('/auth')) return <SafetyCertificateOutlined />
  return <UserOutlined />
}

function iconForNavigationGroup(key: string) {
  if (key === 'dashboard') return <DashboardOutlined />
  if (key === 'personal') return <UserOutlined />
  if (key === 'team') return <TeamOutlined />
  if (key === 'operations') return <CalendarOutlined />
  if (key === 'payroll') return <DollarOutlined />
  if (key === 'monitoring') return <HistoryOutlined />
  if (key === 'configuration') return <SettingOutlined />
  return <UserOutlined />
}

function toLegacyMenuItems(groups: NavigationGroup[] = []): LegacyMenuItem[] {
  return groups
    .filter((group) => group.key !== 'dashboard')
    .flatMap((group) => {
      const items = group.items
        .filter((item) => item.path !== '/hr/dashboard' && item.path !== '/portal/dashboard')
        .map((item) => ({
          key: item.path,
          labelKey: item.labelKey,
          icon: iconForNavigationItem(item),
        }))
      if (group.standalone) return items
      if (!items.length) return []
      return [
        {
          key: `legacy-group:${group.key}`,
          labelKey: group.labelKey,
          icon: iconForNavigationGroup(group.key),
          children: items,
        },
      ]
    })
}

function getInitialPortalMenu(
  pathname: string,
  search: string,
  permissions?: Set<string> | null,
  financeVisible = false,
): string {
  for (const [menuKey, items] of Object.entries(detailMenus)) {
    const filtered = filterLegacyMenuItems(items, permissions ?? null, financeVisible)
    if (findOpenKeys(filtered, pathname, search) !== undefined) {
      return menuKey
    }
  }
  const saved = localStorage.getItem('lng:last-portal-menu')
  if (saved && detailMenus[saved]) {
    const savedFiltered = getDetailMenu(saved, financeVisible, permissions)
    if (savedFiltered && savedFiltered.length > 0) {
      return saved
    }
  }
  for (const menuKey of ['sales', 'fulfillment', 'design', 'vendor', 'extensions']) {
    const filtered = getDetailMenu(menuKey, financeVisible, permissions)
    if (filtered && filtered.length > 0) {
      return menuKey
    }
  }
  return 'sales'
}

export function LegacySidebar({
  collapsed,
  onCollapsedChange,
  bottomMenus: bottomMenuGroups = emptyBottomMenuGroups,
  financeVisible = false,
  account,
  preloadRoute,
}: {
  collapsed: boolean
  onCollapsedChange: (value: boolean) => void
  bottomMenus?: Partial<Record<'portal' | 'hr' | 'system', NavigationGroup[]>>
  accountLabel?: string
  financeVisible?: boolean
  account?: CurrentAccount
  preloadRoute?: (path: string) => void
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const preloadIntent = useRoutePreloadIntent(preloadRoute)
  const permissions = useMemo(() => getPermissionsSet(account), [account])
  const [activeMenu, setActiveMenu] = useState(
    () =>
      getRouteMenuState(
        location.pathname,
        location.search,
        bottomMenuGroups,
        financeVisible,
        permissions,
      ).menuKey,
  )
  const [lastPortalMenu, setLastPortalMenu] = useState<string>(() =>
    getInitialPortalMenu(location.pathname, location.search, permissions, financeVisible),
  )
  const badgeCounts = useSidebarBadges({
    account,
    permissions,
    collapsed,
    activeMenu,
  })
  const [activeMode, setActiveMode] = useState<'portal' | 'hr'>(() => {
    const isHr =
      location.pathname.startsWith('/hr') || location.pathname.startsWith('/organization')
    return isHr ? 'hr' : 'portal'
  })
  const [openKeys, setOpenKeys] = useState<string[]>(() => {
    const routeState = getRouteMenuState(
      location.pathname,
      location.search,
      bottomMenuGroups,
      financeVisible,
      permissions,
    )
    return routeState.openKeys
  })

  useEffect(() => {
    const routeState = getRouteMenuState(
      location.pathname,
      location.search,
      bottomMenuGroups,
      financeVisible,
      permissions,
    )
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveMenu(routeState.menuKey)
    const core = getCoreForPath(location.pathname)
    if (core === 'hr') {
      setActiveMode('hr')
    } else if (core === 'portal') {
      setActiveMode('portal')
      if (routeState.menuKey !== 'dashboard' && detailMenus[routeState.menuKey]) {
        setLastPortalMenu(routeState.menuKey)
        localStorage.setItem('lng:last-portal-menu', routeState.menuKey)
      }
    }
    // When entering dashboard, preserve previous openKeys so the most recent menu state is kept
    if (routeState.menuKey !== 'dashboard' && routeState.menuKey !== 'hr-dashboard') {
      setOpenKeys((keys) =>
        keys.length === routeState.openKeys.length &&
        keys.every((key, index) => key === routeState.openKeys[index])
          ? keys
          : routeState.openKeys,
      )
    }
  }, [bottomMenuGroups, financeVisible, location.pathname, location.search, permissions])

  const visibleTopMenus = useMemo(() => {
    const list = activeMode === 'hr' ? hrTopMenus : topMenus
    if (!permissions) return list
    return list.filter((item) => {
      if (item.key === 'dashboard') {
        return canReadOperationsDashboard(permissions)
      }
      if (item.key === 'hr-dashboard') {
        return canReadHrDashboard(permissions)
      }
      if (item.key === 'hr') {
        return (bottomMenuGroups.hr ?? []).length > 0
      }
      const children = getDetailMenu(item.key, financeVisible, permissions)
      return Boolean(children && children.length > 0)
    })
  }, [activeMode, bottomMenuGroups.hr, financeVisible, permissions])

  const visibleBottomMenus = useMemo(() => {
    if (!permissions) return bottomMenus
    return bottomMenus.filter((item) => {
      if (item.key === 'system') {
        return (bottomMenuGroups.system ?? []).length > 0
      }
      return true
    })
  }, [bottomMenuGroups.system, permissions])

  const hasHrAccess = useMemo(() => {
    if (!permissions) return true
    return hasExplicitHrAccess(permissions) || (bottomMenuGroups.hr ?? []).length > 0
  }, [bottomMenuGroups.hr, permissions])

  const currentPortalMenu = activeMenu === 'dashboard' ? lastPortalMenu : activeMenu

  const normalizedHrGroups = useMemo(() => {
    const rawGroups = (bottomMenuGroups.hr ?? []).filter(
      (g) => g.key !== 'dashboard' && g.items.length > 0,
    )
    const hasOperations = rawGroups.some((g) => g.key === 'operations')
    const payrollGroup = rawGroups.find((g) => g.key === 'payroll')

    if (hasOperations && payrollGroup) {
      return rawGroups
        .filter((g) => g.key !== 'payroll')
        .map((g) => {
          if (g.key === 'operations') {
            const hasPayrollItem = g.items.some((item) => item.path === '/hr/payroll')
            return hasPayrollItem ? g : { ...g, items: [...g.items, ...payrollGroup.items] }
          }
          return g
        })
    }
    return rawGroups
  }, [bottomMenuGroups.hr])

  const [activeHrWorkspace, setActiveHrWorkspace] = useState<string>(() => {
    const matching = normalizedHrGroups.find((g) =>
      g.items.some((item) => matchesRoute(item.path, location.pathname, location.search)),
    )
    return matching?.key ?? normalizedHrGroups[0]?.key ?? 'personal'
  })

  useEffect(() => {
    if (activeMode !== 'hr') return
    const matching = normalizedHrGroups.find((g) =>
      g.items.some((item) => matchesRoute(item.path, location.pathname, location.search)),
    )
    if (matching && matching.key !== activeHrWorkspace) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveHrWorkspace(matching.key)
    }
  }, [activeMode, activeHrWorkspace, location.pathname, location.search, normalizedHrGroups])

  const currentHrGroup = useMemo(() => {
    return normalizedHrGroups.find((g) => g.key === activeHrWorkspace) ?? normalizedHrGroups[0]
  }, [activeHrWorkspace, normalizedHrGroups])

  const hrMenuItems = useMemo(() => {
    if (!currentHrGroup) return []
    return (currentHrGroup.items ?? []).map((item) => ({
      key: item.path,
      icon: iconForNavigationItem(item),
      label: (
        <span className={styles.menuLabel}>
          <span className={styles.menuLabelText}>
            <Link to={item.path}>{t(item.labelKey)}</Link>
          </span>
        </span>
      ),
    }))
  }, [currentHrGroup, t])

  const selectedHrKeys = useMemo(() => {
    const currentPath = location.pathname
    const items = currentHrGroup?.items ?? []
    const exact = items.find((item) => item.path === currentPath)
    if (exact) return [exact.path]
    const rootPaths = new Set(['/hr/me', '/hr/team', '/hr/operations'])
    const prefix = items.find(
      (item) => !rootPaths.has(item.path) && currentPath.startsWith(`${item.path}/`),
    )
    if (prefix) return [prefix.path]
    const fallbackRoot = items.find(
      (item) => rootPaths.has(item.path) && currentPath.startsWith(item.path),
    )
    if (fallbackRoot) return [fallbackRoot.path]
    return [currentPath]
  }, [currentHrGroup, location.pathname])

  const isSystemActive = activeMenu === 'system'

  const systemMenuItems = useMemo(() => {
    const groups = bottomMenuGroups.system ?? []
    return groups
      .filter((group) => group.key !== 'dashboard')
      .flatMap((group) => {
        const items = group.items
          .filter((item) => item.path !== '/portal/dashboard')
          .map((item) => ({
            key: item.path,
            icon: iconForNavigationItem(item),
            label: (
              <span className={styles.menuLabel}>
                <span className={styles.menuLabelText}>
                  <Link to={item.path}>{t(item.labelKey)}</Link>
                </span>
              </span>
            ),
          }))
        if (!items.length) return []
        return [
          {
            type: 'group' as const,
            key: `system-group:${group.key}`,
            label: (
              <span className={styles.systemGroupTitle}>
                <span className={styles.systemGroupIcon}>{iconForNavigationGroup(group.key)}</span>
                <span>{t(group.labelKey)}</span>
              </span>
            ),
            children: items,
          },
        ]
      })
  }, [bottomMenuGroups.system, t])

  const handleSelectHrWorkspace = (workspaceKey: string) => {
    setActiveHrWorkspace(workspaceKey)
    const targetGroup = normalizedHrGroups.find((g) => g.key === workspaceKey)
    if (targetGroup && targetGroup.items.length > 0) {
      const inTarget = targetGroup.items.some((item) =>
        matchesRoute(item.path, location.pathname, location.search),
      )
      if (!inTarget) {
        navigate(targetGroup.items[0].path)
      }
    }
  }

  const menuItems = useMemo(() => {
    const activeDetailMenu =
      activeMenu === 'system'
        ? toLegacyMenuItems(bottomMenuGroups.system ?? [])
        : activeMode === 'hr'
          ? toLegacyMenuItems(bottomMenuGroups.hr ?? [])
          : (getDetailMenu(currentPortalMenu, financeVisible, permissions) ??
            getDetailMenu(lastPortalMenu, financeVisible, permissions) ??
            [])
    return toMenuItems(activeDetailMenu, t, badgeCounts)
  }, [
    activeMenu,
    activeMode,
    badgeCounts,
    bottomMenuGroups,
    currentPortalMenu,
    financeVisible,
    lastPortalMenu,
    permissions,
    t,
  ])

  const selectedPortalKeys = useMemo(() => {
    let bestKey: string | undefined
    let bestScore = -1

    function searchItems(items?: typeof menuItems) {
      if (!items) return
      for (const item of items) {
        if (!item) continue
        const itemKey = String(item.key ?? '')
        const children = (item as { children?: typeof menuItems }).children
        if (children && children.length > 0) {
          searchItems(children)
        } else if (matchesRoute(itemKey, location.pathname, location.search)) {
          const score = itemKey.includes('?') ? 2 : 1
          if (score > bestScore) {
            bestScore = score
            bestKey = itemKey
          }
        }
      }
    }

    searchItems(menuItems)
    return bestKey ? [bestKey] : [location.pathname + location.search]
  }, [location.pathname, location.search, menuItems])

  const handleSwitchMode = (mode: 'portal' | 'hr') => {
    if (mode === activeMode) return
    setActiveMode(mode)
    if (collapsed) {
      onCollapsedChange(false)
    }
    if (mode === 'hr') {
      const remembered = localStorage.getItem('lng:last-route:hr')
      const target =
        (remembered &&
        remembered !== '/hr' &&
        remembered !== '/hr/' &&
        (remembered.startsWith('/hr/') || remembered.startsWith('/organization'))
          ? remembered
          : undefined) ||
        getRememberedCoreRoute('hr', bottomMenuGroups.hr ?? []) ||
        bottomMenuGroups.hr?.[0]?.items?.[0]?.path ||
        '/hr/dashboard'
      const targetRouteState = getRouteMenuState(
        target,
        '',
        bottomMenuGroups,
        financeVisible,
        permissions,
      )
      setActiveMenu(targetRouteState.menuKey)
      if (targetRouteState.menuKey !== 'hr-dashboard') {
        setOpenKeys(targetRouteState.openKeys)
      }
      navigate(target)
    } else {
      const remembered = localStorage.getItem('lng:last-route:portal')
      const target =
        (remembered &&
        (remembered.startsWith('/portal') || remembered.startsWith('/operations-dashboard'))
          ? remembered
          : undefined) ||
        getRememberedCoreRoute('portal', bottomMenuGroups.portal ?? []) ||
        (permissions && !canReadOperationsDashboard(permissions)
          ? bottomMenuGroups.portal?.[0]?.items?.[0]?.path || '/portal/orders'
          : '/portal/dashboard')
      const targetRouteState = getRouteMenuState(
        target,
        '',
        bottomMenuGroups,
        financeVisible,
        permissions,
      )
      setActiveMenu(targetRouteState.menuKey)
      if (targetRouteState.menuKey !== 'dashboard') {
        setOpenKeys(targetRouteState.openKeys)
      }
      navigate(target)
    }
  }

  const handleLogoClick = () => {
    if (collapsed) {
      onCollapsedChange(false)
    }
    if (activeMode === 'hr') {
      const target =
        permissions && !canReadHrDashboard(permissions)
          ? bottomMenuGroups.hr?.[0]?.items?.[0]?.path || '/hr/me'
          : '/hr/dashboard'
      navigate(target)
    } else {
      const canAccessDashboard = !permissions || canReadOperationsDashboard(permissions)
      const target = canAccessDashboard
        ? '/portal/dashboard'
        : bottomMenuGroups.portal?.[0]?.items?.[0]?.path || '/portal/orders'
      navigate(target)
    }
  }

  return (
    <aside
      className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''}`}
      aria-label={t('shell.navigation.cores')}
      {...preloadIntent}
    >
      <div className={styles.identity}>
        <div
          className={styles.logo}
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={handleLogoClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleLogoClick()
            }
          }}
          aria-label={t('app.name', { defaultValue: 'Ecomatrix' })}
          title={t('shell.navigation.dashboard', { defaultValue: 'Dashboard' })}
        >
          <span className={styles.logoMark}>
            <img src={brandAssets.logoWide} alt={t('app.name')} />
          </span>
        </div>
        {!collapsed && hasHrAccess && (
          <div className={styles.coreSwitch} role="group" aria-label={t('shell.navigation.cores')}>
            <button
              type="button"
              aria-label={t('shell.switchToPortal')}
              className={
                activeMode === 'portal' ? styles.coreSwitchActive : styles.coreSwitchOption
              }
              onClick={() => handleSwitchMode('portal')}
            >
              {t('shell.cores.portal', { defaultValue: 'Portal' })}
            </button>
            <button
              type="button"
              aria-label={t('shell.switchToHr')}
              className={activeMode === 'hr' ? styles.coreSwitchActive : styles.coreSwitchOption}
              onClick={() => handleSwitchMode('hr')}
            >
              {t('shell.cores.hr', { defaultValue: 'HR' })}
            </button>
          </div>
        )}
      </div>
      <Layout className={styles.menuLayout}>
        <div className={styles.rail}>
          <nav className={styles.railMenu} aria-label={t('shell.navigation.cores')}>
            {collapsed && hasHrAccess && (
              <Tooltip
                title={
                  activeMode === 'portal'
                    ? t('shell.switchToHr', { defaultValue: 'Switch to HR' })
                    : t('shell.switchToPortal', { defaultValue: 'Switch to Portal' })
                }
                placement="right"
              >
                <button
                  type="button"
                  aria-label={t(
                    activeMode === 'portal' ? 'shell.switchToHr' : 'shell.switchToPortal',
                  )}
                  className={styles.compactCoreSwitch}
                  onClick={() => handleSwitchMode(activeMode === 'portal' ? 'hr' : 'portal')}
                >
                  {activeMode === 'hr' ? 'HR' : 'PORTAL'}
                </button>
              </Tooltip>
            )}
            {visibleTopMenus.map((item) => (
              <button
                key={item.key}
                className={item.key === activeMenu ? styles.railButtonActive : styles.railButton}
                type="button"
                aria-label={t(item.labelKey)}
                onClick={() => {
                  setActiveMenu(item.key)
                  if (
                    item.key !== 'dashboard' &&
                    item.key !== 'hr-dashboard' &&
                    detailMenus[item.key]
                  ) {
                    setLastPortalMenu(item.key)
                    localStorage.setItem('lng:last-portal-menu', item.key)
                  }
                  if (collapsed) {
                    onCollapsedChange(false)
                  }
                  if (item.key === 'sales') {
                    setOpenKeys((prev) =>
                      Array.from(new Set([...prev, workspaceRouteLinks.orders])),
                    )
                  }
                  if (item.path) {
                    navigate(item.path)
                  } else if (item.key === 'hr' && location.pathname === '/hr/dashboard') {
                    const remembered = localStorage.getItem('lng:last-route:hr')
                    const target =
                      (remembered &&
                      remembered !== '/hr' &&
                      remembered !== '/hr/' &&
                      remembered !== '/hr/dashboard' &&
                      (remembered.startsWith('/hr/') || remembered.startsWith('/organization'))
                        ? remembered
                        : undefined) ||
                      bottomMenuGroups.hr?.find((g) => g.key !== 'dashboard')?.items?.[0]?.path ||
                      '/hr/me'
                    navigate(target)
                  } else if (
                    item.key === 'extensions' &&
                    !location.pathname.startsWith('/portal/extensions')
                  ) {
                    navigate('/portal/extensions/clients')
                  }
                }}
              >
                {item.icon}
              </button>
            ))}
            <div className={styles.railSpacer} />
            {visibleBottomMenus.map((item) => (
              <button
                key={item.key}
                className={item.key === activeMenu ? styles.railButtonActive : styles.railButton}
                type="button"
                aria-label={t(item.labelKey)}
                onClick={() => {
                  setActiveMenu(item.key)
                  if (collapsed) {
                    onCollapsedChange(false)
                  }
                  if (item.path) {
                    navigate(item.path)
                  }
                }}
              >
                {item.icon}
              </button>
            ))}
          </nav>
        </div>
        <Sider className={styles.detailSider} width={202} collapsedWidth={0} collapsed={collapsed}>
          {(() => {
            const isHrActive = activeMode === 'hr' && activeMenu !== 'system'
            return (
              <>
                {isHrActive && normalizedHrGroups.length > 1 && (
                  <div
                    className={styles.hrWorkspaceSwitcher}
                    role="tablist"
                    aria-label={t('shell.workspace')}
                  >
                    {normalizedHrGroups.map((group) => {
                      const isActive = group.key === activeHrWorkspace
                      const shortKey =
                        group.key === 'operations'
                          ? 'shell.groups.hrOperationsShort'
                          : `shell.groups.${group.key}Short`
                      const label = t(shortKey, { defaultValue: t(group.labelKey) })
                      return (
                        <button
                          key={group.key}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          className={isActive ? styles.hrWorkspaceTabActive : styles.hrWorkspaceTab}
                          onClick={() => handleSelectHrWorkspace(group.key)}
                          title={t(group.labelKey)}
                        >
                          <span className={styles.hrWorkspaceIcon}>
                            {iconForNavigationGroup(group.key)}
                          </span>
                          <span className={styles.hrWorkspaceLabel}>{label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
                {isHrActive && normalizedHrGroups.length === 1 && (
                  <div className={styles.hrSingleWorkspaceHeader}>
                    <span className={styles.hrWorkspaceIcon}>
                      {iconForNavigationGroup(normalizedHrGroups[0].key)}
                    </span>
                    <span className={styles.hrWorkspaceLabel}>
                      {t(normalizedHrGroups[0].labelKey)}
                    </span>
                  </div>
                )}
                {isSystemActive && (
                  <div className={styles.systemHeader}>
                    <span className={styles.systemHeaderIcon}>
                      <SettingOutlined />
                    </span>
                    <span className={styles.systemHeaderLabel}>
                      {t('shell.groups.system', { defaultValue: 'Quản trị hệ thống' })}
                    </span>
                  </div>
                )}
                <Menu
                  className={styles.detailMenu}
                  mode="inline"
                  openKeys={isHrActive || isSystemActive ? [] : openKeys}
                  onOpenChange={isHrActive || isSystemActive ? undefined : setOpenKeys}
                  selectedKeys={isHrActive ? selectedHrKeys : selectedPortalKeys}
                  items={isHrActive ? hrMenuItems : isSystemActive ? systemMenuItems : menuItems}
                  onClick={({ key, domEvent }) => {
                    const target = domEvent.target
                    // Links handle their own navigation, including modified clicks.
                    if (
                      domEvent.defaultPrevented ||
                      (target instanceof Element && target.closest('a[href]'))
                    ) {
                      return
                    }
                    void navigate(String(key))
                  }}
                />
              </>
            )
          })()}
        </Sider>
      </Layout>
      <button
        className={styles.collapseButton}
        type="button"
        aria-label={t(collapsed ? 'shell.expand' : 'shell.collapse')}
        onClick={() => onCollapsedChange(!collapsed)}
      >
        {collapsed ? <DoubleRightOutlined /> : <DoubleLeftOutlined />}
      </button>
    </aside>
  )
}
