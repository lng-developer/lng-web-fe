import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLoaderData, useLocation, useNavigate, useNavigation } from 'react-router-dom'
import { MenuOutlined } from '@ant-design/icons'
import type { Query, QueryKey } from '@tanstack/react-query'
import { Button, Drawer, Grid, Layout, Select, Typography } from 'antd'

import { getCurrentAccount, type CurrentAccount } from '@/features/auth/api/authApi'
import { queryClient } from '@/shared/query/queryClient'
import { NotificationCenter } from '@/features/notifications/components/NotificationCenter'
import { useImportantNotificationWatcher } from '@/features/notifications/hooks/useImportantNotificationWatcher'
import { canActionAccess } from '@/shared/auth/permissions'
import { ChatShell } from '@/features/portal/chat/components/ChatShell'
import {
  useChatUnreadCount,
  useUnreadSocketSync,
} from '@/features/portal/chat/realtime/useUnreadSocketSync'
import { GlobalActivityTray } from '@/shared/activity'
import { useDocumentTitleBadge } from '@/shared/hooks/useDocumentTitleBadge'
import { LanguageSwitch } from '@/shared/i18n/LanguageSwitch'
import { useTitleFlashStore } from '@/shared/notification'
import { ThemeSwitch } from '@/shared/theme/ThemeSwitch'
import { TimeZoneSwitch } from '@/shared/theme/TimeZoneSwitch'
import { ContentErrorBoundary } from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import {
  WorkspaceRefreshContext,
  WorkspaceRefreshRegistryContext,
} from '@/shared/ui/workspaceRefreshContext'

import { AccountMenu } from './AccountMenu'
import { TeamsSetupPrompt } from './TeamsSetupPrompt'
import {
  type AppCoreKey,
  getAvailableCores,
  hasFinanceAccess,
  getContextNavigation,
  getCoreForPath,
} from './appNavigation'
import styles from './AppShell.module.scss'
import { isCompactBreakpoint } from './appShellResponsive'
import { AppSidebar } from './AppSidebar'
import { getRememberedCoreRoute, rememberCoreRoute } from './coreRouteMemory'
import { LegacySidebar } from './LegacySidebar'
import { NavigationSearch } from './NavigationSearch'
import { resolvePageTitle } from './pageTitle'
import { getSidebarRouteState } from './sidebarRouteState'

const { Content, Header } = Layout

const isShellBackgroundQuery = (queryKey: QueryKey, pathname: string) => {
  const [root, second, third] = queryKey
  if (root === 'notifications' || root === 'teams-oauth-status' || root === 'teams-chat-sync') {
    return true
  }
  if (root === 'chat') {
    return pathname !== '/portal/chat' || second === 'unread'
  }
  if (root === 'hr' && second === 'employee-profiles' && third === 'me') {
    return true
  }
  return false
}

function WorkspaceNavigationProgress() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const location = useLocation()

  if (navigation.state !== 'loading' || navigation.location.pathname === location.pathname) {
    return null
  }

  return (
    <div role="progressbar" aria-label={t('shell.loadingPage')} className={styles.routeProgress} />
  )
}

export function AppShell({ preloadRoute }: { preloadRoute?: (path: string) => void }) {
  const { t } = useTranslation()
  const screens = Grid.useBreakpoint()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const [refreshSlot, setRefreshSlot] = useState<HTMLDivElement | null>(null)
  const [customRefreshCount, setCustomRefreshCount] = useState(0)
  const location = useLocation()
  const registerCustomRefresh = useCallback(() => {
    setCustomRefreshCount((count) => count + 1)
    return () => setCustomRefreshCount((count) => Math.max(0, count - 1))
  }, [])
  const isFallbackPageQuery = useCallback(
    (query: Query) => !isShellBackgroundQuery(query.queryKey, location.pathname),
    [location.pathname],
  )
  const navigate = useNavigate()
  const initial = useLoaderData() as CurrentAccount
  const [updated, setUpdated] = useState<CurrentAccount>()
  const account = updated?.account.id === initial.account.id ? updated : initial
  const accessKey = account.actionRbac
    ? JSON.stringify([account.roles, account.permissions, account.scopes])
    : ''
  useEffect(() => {
    if (!accessKey) return
    let pending = false
    let mounted = true
    const refreshAccess = async () => {
      if (pending) return
      pending = true
      try {
        const next = await getCurrentAccount()
        if (!mounted || next.account.id !== account.account.id) return
        if (
          JSON.stringify([next.roles, next.permissions, next.scopes]) !== accessKey ||
          !next.actionRbac
        ) {
          queryClient.clear()
          setUpdated(next)
        }
      } catch {
        // A rejected request stays rejected. The normal auth interceptor handles expired sessions.
      } finally {
        pending = false
      }
    }
    window.addEventListener('auth:forbidden', refreshAccess)
    window.addEventListener('focus', refreshAccess)
    return () => {
      mounted = false
      window.removeEventListener('auth:forbidden', refreshAccess)
      window.removeEventListener('focus', refreshAccess)
    }
  }, [accessKey, account.account.id])
  const { socketReady, unreadEnabled } = useUnreadSocketSync(account.account.id)
  const cores = useMemo(() => getAvailableCores(account), [account])

  const showChat = canActionAccess(account, 'CHAT:LIST_CONVERSATIONS', true)
  const showNotifications = canActionAccess(account, 'NOTIFICATIONS:READ_SELF', true)
  const notificationUnreadCount = useImportantNotificationWatcher(
    unreadEnabled && showNotifications,
  )
  const chatUnreadCount = useChatUnreadCount(unreadEnabled && showChat, socketReady)
  const routeCore = getCoreForPath(location.pathname)
  const activeCore = routeCore ?? cores[0]?.key
  const usesPortalShell = routeCore === 'portal' || routeCore === 'system'
  const isCompact = isCompactBreakpoint(screens)
  const groups = useMemo(
    () => (activeCore ? getContextNavigation(activeCore, account) : []),
    [account, activeCore],
  )
  const legacyBottomMenus = useMemo(
    () => ({
      portal: getContextNavigation('portal', account),
      hr: getContextNavigation('hr', account),
      system: getContextNavigation('system', account),
    }),
    [account],
  )
  const { selectedKey } = getSidebarRouteState(location.pathname, groups)
  const isPortalWorkbench =
    location.pathname.startsWith('/portal/orders') ||
    location.pathname.startsWith('/portal/catalog/') ||
    location.pathname.startsWith('/portal/listing') ||
    location.pathname.startsWith('/portal/shops') ||
    location.pathname.startsWith('/portal/vendors') ||
    location.pathname.startsWith('/portal/customers') ||
    location.pathname.startsWith('/portal/design') ||
    location.pathname.startsWith('/portal/production') ||
    location.pathname.startsWith('/portal/shipments') ||
    location.pathname.startsWith('/portal/fulfillment') ||
    location.pathname.startsWith('/portal/work-scores') ||
    location.pathname.startsWith('/portal/vendor-submissions') ||
    location.pathname.startsWith('/portal/mapping')
  const isFixedWorkspace = location.pathname === '/portal/chat' || isPortalWorkbench
  const activeItem = groups.flatMap((group) => group.items).find(({ key }) => key === selectedKey)
  const pageTitle = resolvePageTitle(location.pathname, {
    activeLabelKey: activeItem?.labelKey,
    groups,
    t,
  })

  useEffect(() => {
    if (routeCore) rememberCoreRoute(routeCore, location.pathname, groups)
  }, [groups, location.pathname, routeCore])
  const totalUnread = chatUnreadCount + notificationUnreadCount
  const flashMessage = useTitleFlashStore((s) => s.flashMessage)
  const clearFlashMessage = useTitleFlashStore((s) => s.clearFlashMessage)

  useDocumentTitleBadge({
    pageTitle,
    appName: t('app.name', { defaultValue: 'Ecomatrix' }),
    unreadCount: totalUnread,
    flashMessage,
    onClearFlash: clearFlashMessage,
  })

  const changeCore = useCallback(
    (core: AppCoreKey) => {
      const target = getRememberedCoreRoute(core, getContextNavigation(core, account))
      if (target) navigate(target)
    },
    [account, navigate],
  )

  const handleOpenMobileNavigation = useCallback(() => setMobileNavigationOpen(true), [])
  const handleCloseMobileNavigation = useCallback(() => setMobileNavigationOpen(false), [])

  return (
    <Layout className={usesPortalShell ? `${styles.shell} ${styles.portalShell}` : styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        {t('shell.skipToContent')}
      </a>
      {!isCompact && (
        <LegacySidebar
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          bottomMenus={legacyBottomMenus}
          accountLabel={account.account.email}
          financeVisible={hasFinanceAccess(account)}
          account={account}
          preloadRoute={preloadRoute}
        />
      )}
      {activeCore && isCompact && (
        <Drawer
          className={styles.mobileNavigationDrawer}
          open={mobileNavigationOpen}
          placement="left"
          title={t('shell.navigation.cores')}
          onClose={handleCloseMobileNavigation}
        >
          <Select
            aria-label={t('shell.navigation.cores')}
            className={styles.mobileCoreSelect}
            options={cores.map(({ key, labelKey }) => ({ label: t(labelKey), value: key }))}
            value={activeCore}
            onChange={(core) => changeCore(core as AppCoreKey)}
          />
          <AppSidebar
            accountLabel={account.account.email}
            coreLabel={t(`shell.cores.${activeCore}`)}
            groups={groups}
            selectedKey={selectedKey}
            collapsed={false}
            embedded
            navigationSearch=""
            onNavigate={handleCloseMobileNavigation}
            preloadRoute={preloadRoute}
          />
        </Drawer>
      )}

      <Layout
        className={
          !isCompact
            ? collapsed
              ? styles.legacyContentCollapsed
              : styles.legacyContentExpanded
            : undefined
        }
      >
        <Header className={styles.header}>
          <div className={styles.headerLeft}>
            {isCompact && (
              <Button
                aria-label={t('shell.openNavigation')}
                className={styles.mobileMenuButton}
                icon={<MenuOutlined />}
                type="text"
                onClick={handleOpenMobileNavigation}
              />
            )}
            <div className={styles.headerContext}>
              <Typography.Text className={styles.headerCore}>
                {activeCore ? t(`shell.cores.${activeCore}`) : t('app.name')}
              </Typography.Text>
              <Typography.Text strong className={styles.headerTitle}>
                {pageTitle}
              </Typography.Text>
            </div>
            <NavigationSearch account={account} className={styles.navSearch} />
          </div>
          <div className={styles.headerActions}>
            <div className={styles.headerTools}>
              <div ref={setRefreshSlot} className={styles.refreshSlot} />
              {customRefreshCount === 0 ? (
                <div className={styles.refreshSlot}>
                  <WorkspaceRefresh portal={false} predicate={isFallbackPageQuery} />
                </div>
              ) : null}
              {showChat && <ChatShell account={account} unreadCount={chatUnreadCount} />}
              {showNotifications && <NotificationCenter unreadCount={notificationUnreadCount} />}
              <span className={styles.toolDivider} aria-hidden />
              <TimeZoneSwitch />
              <ThemeSwitch />
              <LanguageSwitch />
            </div>
            <AccountMenu account={account} />
          </div>
          <WorkspaceNavigationProgress />
        </Header>

        <Content
          id="main-content"
          role="main"
          className={[
            styles.content,
            isFixedWorkspace ? styles.contentFixed : undefined,
            isPortalWorkbench ? styles.contentOrderWorkspace : undefined,
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {canActionAccess(account, 'TEAMS:READ_OAUTH_STATUS', true) && (
            <TeamsSetupPrompt key={account.account.id} accountId={account.account.id} />
          )}
          <div className={`${styles.workspace} ${isFixedWorkspace ? styles.workspaceFixed : ''}`}>
            <ContentErrorBoundary>
              <WorkspaceRefreshRegistryContext.Provider value={registerCustomRefresh}>
                <WorkspaceRefreshContext.Provider value={refreshSlot}>
                  <Outlet key={accessKey} />
                </WorkspaceRefreshContext.Provider>
              </WorkspaceRefreshRegistryContext.Provider>
            </ContentErrorBoundary>
          </div>
        </Content>
      </Layout>
      <GlobalActivityTray />
    </Layout>
  )
}
