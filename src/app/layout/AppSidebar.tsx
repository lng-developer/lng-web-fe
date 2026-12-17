import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Layout, Menu, type MenuProps, Typography } from 'antd'

import { useThemePreference } from '@/shared/theme/themeContext'

import type { NavigationGroup } from './appNavigation'
import styles from './AppShell.module.scss'
import { getNavigationGroupIcon, getNavigationItemIcon } from './navigationIcons'
import { useRoutePreloadIntent } from './useRoutePreloadIntent'

export function AppSidebar({
  accountLabel,
  coreLabel,
  groups,
  selectedKey,
  collapsed,
  embedded = false,
  navigationSearch,
  onNavigate,
  preloadRoute,
}: {
  accountLabel?: string
  coreLabel: string
  groups: NavigationGroup[]
  selectedKey?: string
  collapsed: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  embedded?: boolean
  navigationSearch: string
  onNavigate?: () => void
  preloadRoute?: (path: string) => void
}) {
  const { t } = useTranslation()
  const { resolved } = useThemePreference()
  const preloadIntent = useRoutePreloadIntent(preloadRoute)
  const selectedGroupKey = useMemo(
    () =>
      groups.find(
        (group) => !group.standalone && group.items.some((item) => item.key === selectedKey),
      )?.key,
    [groups, selectedKey],
  )

  const visibleGroups = useMemo(() => {
    const searchTerm = navigationSearch
    const normalizedSearch = searchTerm.trim().toLowerCase()
    if (!searchTerm) return groups
    return groups
      .map((group) => {
        const label = t(group.labelKey).toLowerCase()
        const filteredItems = group.items.filter((item) =>
          t(item.labelKey).toLowerCase().includes(normalizedSearch),
        )
        if (label.includes(normalizedSearch) || filteredItems.length) {
          return {
            ...group,
            items: filteredItems.length
              ? filteredItems
              : label.includes(normalizedSearch)
                ? group.items
                : [],
          }
        }
        return undefined
      })
      .filter((group): group is NavigationGroup => Boolean(group))
      .filter((group) => group.items.length)
  }, [groups, navigationSearch, t])

  const items: MenuProps['items'] = useMemo(
    () =>
      visibleGroups.flatMap((group): NonNullable<MenuProps['items']> => {
        if (group.standalone) {
          const [item] = group.items
          return item
            ? [
                {
                  key: item.key,
                  icon: getNavigationItemIcon(item.key),
                  label: (
                    <Link to={item.path} onClick={onNavigate}>
                      {t(item.labelKey)}
                    </Link>
                  ),
                },
              ]
            : []
        }
        return [
          {
            key: `group:${group.key}`,
            icon: getNavigationGroupIcon(group.key),
            label: t(group.labelKey),
            children: group.items.map((item) => ({
              key: item.key,
              icon: getNavigationItemIcon(item.key),
              label: (
                <Link to={item.path} onClick={onNavigate}>
                  {t(item.labelKey)}
                </Link>
              ),
            })),
          },
        ]
      }),
    [onNavigate, t, visibleGroups],
  )

  const navigation = (
    <nav
      aria-label={t('shell.navigation.primary')}
      className={embedded ? styles.mobileNavigation : styles.navigation}
      {...preloadIntent}
    >
      <Menu
        key={selectedGroupKey ?? 'no-selected-group'}
        style={{ border: 'none' }}
        mode="inline"
        inlineCollapsed={collapsed}
        triggerSubMenuAction="hover"
        defaultOpenKeys={selectedGroupKey ? [`group:${selectedGroupKey}`] : undefined}
        selectedKeys={selectedKey ? [selectedKey] : []}
        items={items}
      />
    </nav>
  )

  if (embedded) return navigation

  return (
    <Layout.Sider
      aria-label={coreLabel}
      className={styles.sidebar}
      width={202}
      collapsedWidth={52}
      collapsed={collapsed}
      theme={resolved}
    >
      <div className={styles.sidebarIdentity}>
        <Typography.Text strong className={styles.sidebarIdentityName}>
          {t('shell.legacySystemName')}
        </Typography.Text>
        {accountLabel && (
          <Typography.Text className={styles.sidebarIdentityAccount}>
            {accountLabel}
          </Typography.Text>
        )}
      </div>
      {navigation}
    </Layout.Sider>
  )
}
