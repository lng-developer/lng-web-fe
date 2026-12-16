import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppShell } from '@/app/layout/AppShell'
import styles from '@/app/layout/AppShell.module.scss'
import { AppProviders } from '@/app/providers/AppProviders'
import {
  getTeamsOAuthStatus,
  startTeamsOAuth,
} from '@/features/integration/teams/api/teamsOAuthApi'
import { getChatUnreadCount, markChatConversationRead } from '@/features/portal/chat/api/chatApi'
import i18n from '@/shared/i18n/i18n'
import { queryClient } from '@/shared/query/queryClient'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { WorkspaceRefreshContext } from '@/shared/ui/workspaceRefreshContext'

vi.mock('@/app/layout/AppSidebar', () => ({
  AppSidebar: () => <nav aria-label="Test navigation" />,
}))
vi.mock('@/app/layout/AppRail', () => ({
  AppRail: () => <nav aria-label="Test core rail" />,
}))
vi.mock('@/app/layout/AccountMenu', () => ({
  AccountMenu: () => <button type="button">Test account</button>,
}))
vi.mock('@/features/portal/chat/api/chatApi', () => ({
  getChatUnreadCount: vi.fn(async () => ({ unreadCount: 1 })),
  listChatConversations: vi.fn(async () => ({
    items: [
      {
        id: 'conversation-1',
        type: 'DIRECT',
        title: 'Design chat',
        shopId: null,
        relatedResource: null,
        participantAccountIds: ['account-1', 'account-2'],
        lastMessageAt: '2026-08-13T12:00:00.000Z',
        lastMessagePreview: 'New file is ready',
        lastMessageSenderAccountId: 'account-2',
        unreadCount: 1,
        hasUnreadFromOthers: true,
        createdAt: '2026-08-13T11:00:00.000Z',
        updatedAt: '2026-08-13T12:00:00.000Z',
      },
    ],
    pagination: { page: 1, limit: 8, total: 1 },
  })),
  listChatMessages: vi.fn(async () => ({
    items: [
      {
        id: 'message-1',
        conversationId: 'conversation-1',
        senderAccountId: 'account-2',
        body: 'New file is ready',
        assetIds: [],
        mentions: [],
        replyToMessageId: null,
        editedAt: null,
        deletedAt: null,
        createdAt: '2026-08-13T12:00:00.000Z',
        updatedAt: '2026-08-13T12:00:00.000Z',
      },
    ],
    pagination: { page: 1, limit: 25, total: 1 },
  })),
  listChatParticipants: vi.fn(async () => ({
    items: [{ id: 'account-2', email: 'designer@lng.co' }],
  })),
  markChatConversationRead: vi.fn(async () => ({
    conversationId: 'conversation-1',
    accountId: 'account-1',
    lastReadAt: '2026-08-13T12:01:00.000Z',
  })),
  sendChatMessage: vi.fn(),
}))
vi.mock('@/features/integration/teams/api/teamsOAuthApi', () => ({
  getTeamsOAuthStatus: vi.fn(async () => ({
    enabled: true,
    userLinked: false,
    grantStatus: 'NOT_CONNECTED',
  })),
  startTeamsOAuth: vi.fn(),
}))

function RefreshableTestPage({ load }: { load: () => Promise<string> }) {
  const data = useQuery({ queryKey: ['test-page-data'], queryFn: load })

  return (
    <>
      <WorkspaceRefresh queries={[data]} />
      <h1>{data.data}</h1>
      <Link to="/create">Create record</Link>
    </>
  )
}

describe('AppShell', () => {
  beforeEach(async () => {
    document.title = ''
    queryClient.clear()
    vi.clearAllMocks()
    await i18n.changeLanguage('en')
  })

  afterEach(() => {
    cleanup()
    queryClient.clear()
  })

  it('renders the shell and child route without importing application pages', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['HR_ATTENDANCE:WRITE'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'operations-dashboard', element: <h1>Foundation test page</h1> }],
        },
      ],
      { initialEntries: ['/operations-dashboard'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('banner')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveAttribute(
      'href',
      '#main-content',
    )
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
    expect(screen.getByRole('heading', { name: 'Foundation test page' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Refresh page data' })).toBeVisible()
    expect(await screen.findAllByRole('button', { name: 'Chat' })).not.toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Open navigation' })).toBeVisible()
  })

  it('refreshes the current page from the header beside Chat', async () => {
    let completeRefresh: (value: string) => void = () => {}
    const update = new Promise<string>((resolve) => {
      completeRefresh = resolve
    })
    const load = vi.fn().mockResolvedValueOnce('First result').mockReturnValueOnce(update)
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: [],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [
            { path: 'data', element: <RefreshableTestPage load={load} /> },
            { path: 'create', element: <h1>Create record</h1> },
          ],
        },
      ],
      { initialEntries: ['/data'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(
      await screen.findByRole('heading', { name: 'First result' }, { timeout: 5000 }),
    ).toBeVisible()
    const header = within(screen.getByRole('banner'))
    const refresh = header.getByRole('button', { name: 'Refresh page data' })
    const tools = within(refresh.closest<HTMLElement>(`.${styles.headerTools}`)!)
    expect(tools.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(
      [
        'Refresh page data',
        'Chat',
        'Open notifications',
        expect.stringMatching(/^PT\. Using US Pacific/),
        'Appearance',
        'Language',
      ],
    )
    const initialUnreadRequests = vi.mocked(getChatUnreadCount).mock.calls.length

    fireEvent.click(refresh)
    expect(refresh).toBeDisabled()
    expect(refresh).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('heading', { name: 'First result' })).toBeVisible()
    fireEvent.click(refresh)

    completeRefresh('Updated result')
    expect(await screen.findByRole('heading', { name: 'Updated result' })).toBeVisible()
    expect(refresh).toBeEnabled()
    expect(refresh).toHaveAttribute('aria-busy', 'false')
    expect(load).toHaveBeenCalledTimes(2)
    expect(getChatUnreadCount).toHaveBeenCalledTimes(initialUnreadRequests)

    fireEvent.click(screen.getByRole('link', { name: 'Create record' }))
    expect(await screen.findByRole('heading', { name: 'Create record' })).toBeVisible()
    const fallbackRefresh = header.getByRole('button', { name: 'Refresh page data' })
    expect(fallbackRefresh).toBeVisible()
    fireEvent.click(fallbackRefresh)
    await waitFor(() => expect(fallbackRefresh).toBeEnabled())
    expect(getChatUnreadCount).toHaveBeenCalledTimes(initialUnreadRequests)
  })

  it('skips disabled queries and unlocks refresh after a failed request', async () => {
    const slot = document.createElement('div')
    const skipped = vi.fn()
    const failed = vi.fn().mockRejectedValue(new Error('offline'))
    render(
      <AppProviders>
        <WorkspaceRefreshContext.Provider value={slot}>
          <WorkspaceRefresh
            queries={[
              { isEnabled: false, refetch: skipped },
              { isEnabled: true, refetch: failed },
            ]}
          />
        </WorkspaceRefreshContext.Provider>
      </AppProviders>,
    )
    const refresh = within(slot).getByRole('button', { name: 'Refresh page data' })
    fireEvent.click(refresh)
    await waitFor(() => expect(screen.getByText(i18n.t('shell.refreshError'))).toBeVisible())
    expect(failed).toHaveBeenCalledOnce()
    expect(skipped).not.toHaveBeenCalled()
    expect(refresh).toBeEnabled()
  })

  it('shows navigation progress while the next workspace is loading', async () => {
    let resolveNextPage = () => {}
    const nextPage = new Promise<null>((resolve) => {
      resolveNextPage = () => resolve(null)
    })
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: [],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [
            {
              path: 'portal/extensions/logs',
              element: <Link to="/portal/extensions/tracking">Open Tracking</Link>,
            },
            {
              path: 'portal/extensions/tracking',
              loader: () => nextPage,
              element: <h1>Tracking workspace</h1>,
            },
          ],
        },
      ],
      { initialEntries: ['/portal/extensions/logs'] },
    )
    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )
    fireEvent.click(await screen.findByRole('link', { name: 'Open Tracking' }))

    expect(await screen.findByRole('progressbar', { name: 'Loading page' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Tracking' })).toBeInTheDocument()
    resolveNextPage()

    expect(await screen.findByText('Tracking workspace')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar', { name: 'Loading page' })).not.toBeInTheDocument()
  })

  it('offers non-blocking Teams setup for an eligible account', async () => {
    vi.mocked(getTeamsOAuthStatus).mockResolvedValue({
      enabled: true,
      userLinked: true,
      grantStatus: 'NOT_CONNECTED',
    })
    vi.mocked(startTeamsOAuth).mockResolvedValue({
      authorizationUrl: 'https://login.microsoftonline.com/consent',
    })
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'staff@lngwork.co', mustChangePassword: false },
            roles: [],
            permissions: [],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'portal/orders', element: <h1>Orders test page</h1> }],
        },
      ],
      { initialEntries: ['/portal/orders'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('button', { name: 'Connect Teams' })).toBeVisible()
  })

  it('does not inherit a dismissed Teams prompt from another account', async () => {
    sessionStorage.setItem('teams-setup-prompt-dismissed', 'true')
    vi.mocked(getTeamsOAuthStatus).mockResolvedValue({
      enabled: true,
      userLinked: true,
      grantStatus: 'NOT_CONNECTED',
    })
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-2', email: 'other@lngwork.co', mustChangePassword: false },
            roles: [],
            permissions: [],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'portal/orders', element: <h1>Orders test page</h1> }],
        },
      ],
      { initialEntries: ['/portal/orders'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('button', { name: 'Connect Teams' })).toBeVisible()
  })

  it('opens unread quick chat from the floating badge', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['HR_ATTENDANCE:WRITE'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'operations-dashboard', element: <h1>Foundation test page</h1> }],
        },
      ],
      { initialEntries: ['/operations-dashboard'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(2))
    fireEvent.click(screen.getAllByRole('button', { name: 'Chat' })[1])
    expect(await screen.findByRole('region', { name: 'designer@lng.co' })).toBeVisible()
    expect(markChatConversationRead).toHaveBeenCalledWith('conversation-1')
    expect(router.state.location.pathname).toBe('/operations-dashboard')

    fireEvent.focus(screen.getByRole('textbox', { name: 'Message' }))
    await waitFor(() => expect(markChatConversationRead).toHaveBeenCalledWith('conversation-1'))

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'designer@lng.co' })).not.toBeInTheDocument(),
    )

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(2))
    fireEvent.click(screen.getAllByRole('button', { name: 'Chat' })[1])
    expect(await screen.findByRole('region', { name: 'designer@lng.co' })).toBeVisible()
  })

  it('closes the chat preview when the page scrolls', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['HR_ATTENDANCE:WRITE'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'operations-dashboard', element: <h1>Foundation test page</h1> }],
        },
      ],
      { initialEntries: ['/operations-dashboard'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    const previewText = (_: string, node: Element | null) =>
      Boolean(node?.textContent?.includes('designer@lng.co: New file is ready'))

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Chat' })).toHaveLength(2))
    fireEvent.click(screen.getAllByRole('button', { name: 'Chat' })[0])
    expect((await screen.findAllByText(previewText))[0]).toBeVisible()
    fireEvent.scroll(window)
    await waitFor(() => expect(screen.queryAllByText(previewText)).toHaveLength(0))
  })

  it('updates the browser tab title from the active navigation page', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['ORDERS:READ'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'portal/orders', element: <h1>Orders test page</h1> }],
        },
      ],
      { initialEntries: ['/portal/orders'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: 'Orders test page' })).toBeVisible()
    await waitFor(() => expect(document.title).toBe('(1) Orders | Ecomatrix'))
  })

  it('uses the compact Portal frame in Catalog and releases it when navigating to HR', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['CATALOG:READ'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [
            {
              path: 'portal/catalog',
              element: (
                <>
                  <h1>Catalog test page</h1>
                  <Link to="/hr/me">Open HR workspace</Link>
                </>
              ),
            },
            { path: 'hr/me', element: <h1>HR test page</h1> },
          ],
        },
      ],
      { initialEntries: ['/portal/catalog'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: 'Catalog test page' })).toBeVisible()
    expect(screen.getByRole('main').closest(`.${styles.portalShell}`)).toBeInTheDocument()
    expect(screen.getByRole('main')).not.toHaveClass(styles.contentFixed)

    fireEvent.click(screen.getByRole('link', { name: 'Open HR workspace' }))
    expect(await screen.findByRole('heading', { name: 'HR test page' })).toBeVisible()
    expect(screen.getByRole('main').closest(`.${styles.portalShell}`)).not.toBeInTheDocument()
  })

  it('does not auto-open quick chat on the full chat page', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['HR_ATTENDANCE:WRITE'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'portal/chat', element: <h1>Full chat page</h1> }],
        },
      ],
      { initialEntries: ['/portal/chat'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: 'Full chat page' })).toBeVisible()
    expect(screen.queryByRole('region', { name: 'designer@lng.co' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Chat' })).toBeVisible()
  })

  it('updates document title correctly for /portal/monitoring', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/',
          loader: () => ({
            account: { id: 'account-1', email: 'admin@lng.co', mustChangePassword: false },
            roles: [],
            permissions: ['AUDIT:READ'],
            scopes: [],
            profileSetupRequired: false,
          }),
          HydrateFallback: () => null,
          element: <AppShell />,
          children: [{ path: 'portal/monitoring', element: <h1>Monitoring test page</h1> }],
        },
      ],
      { initialEntries: ['/portal/monitoring'] },
    )

    render(
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>,
    )

    expect(await screen.findByRole('heading', { name: 'Monitoring test page' })).toBeVisible()
    expect(screen.getByRole('main').closest(`.${styles.portalShell}`)).toBeInTheDocument()
    await waitFor(() => {
      expect(document.title).toBe('(1) Monitoring | Ecomatrix')
    })
  })
})
