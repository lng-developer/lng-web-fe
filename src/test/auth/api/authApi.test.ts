import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async () => {
  const actual = await vi.importActual<typeof import('@/shared/api')>('@/shared/api')
  return {
    ...actual,
    apiClient: { get: vi.fn(), post: vi.fn() },
  }
})

import {
  changeOwnPassword,
  getCurrentAccount,
  login,
  logout,
  restoreSession,
} from '@/features/auth/api/authApi'
import { requireWorkspace } from '@/features/auth/guards/accountSetupGuards'
import { hrKeys } from '@/features/hr/api/hrKeys'
import { chatKeys } from '@/features/portal/chat/api/chatKeys'
import { notificationKeys } from '@/features/notifications/api/notificationKeys'
import { apiClient, ApiError } from '@/shared/api'
import { queryClient } from '@/shared/query/queryClient'
import {
  getAccessToken,
  getAccount,
  getGlobalPermissions,
  getPermissions,
  setAccessToken,
  setHasRefreshSession,
} from '@/shared/auth/session'

describe('workspace session bootstrap', () => {
  const account = { id: 'self', email: 'self@example.com', mustChangePassword: false }
  const identity = { account, roles: [], permissions: [], scopes: [], profileSetupRequired: false }
  const bootstrap = {
    profile: { id: 'self-profile', accountId: 'self' },
    teams: { enabled: true, userLinked: true, grantStatus: 'CONNECTED' },
    chat: { unreadCount: 2 },
    notifications: { unreadCount: 0 },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    queryClient.clear()
    setAccessToken(null)
    setHasRefreshSession(true)
    vi.mocked(apiClient.post).mockResolvedValue({ data: { ...identity, accessToken: 'restored' } })
    vi.mocked(apiClient.get).mockResolvedValue({ data: { ...identity, bootstrap } })
  })

  it('hydrates the shell on refresh and does not overwrite live counts on revalidation', async () => {
    const session = await requireWorkspace()
    expect(apiClient.post).toHaveBeenCalledTimes(1)
    expect(apiClient.post).toHaveBeenCalledWith('/api/auth/refresh')
    expect(apiClient.get).toHaveBeenCalledTimes(1)
    expect(apiClient.get).toHaveBeenCalledWith('/api/auth/me?bootstrap=1')
    expect(session).not.toHaveProperty('bootstrap')
    expect(queryClient.getQueryData(hrKeys.myProfile())).toEqual(bootstrap.profile)
    expect(queryClient.getQueryData(['teams-oauth-status', 'self'])).toEqual(bootstrap.teams)
    expect(queryClient.getQueryData(chatKeys.unread)).toEqual({ unreadCount: 2 })
    expect(queryClient.getQueryData(notificationKeys.unread)).toEqual({ unreadCount: 0 })
    queryClient.setQueryData(chatKeys.unread, { unreadCount: 5 })
    await requireWorkspace()
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/auth/me')
    expect(queryClient.getQueryData(chatKeys.unread)).toEqual({ unreadCount: 5 })
  })

  it('leaves missing sections empty for normal query fallback on older servers', async () => {
    queryClient.setQueryData(chatKeys.unread, { unreadCount: 13 })
    vi.mocked(apiClient.get).mockResolvedValue({ data: identity })
    await expect(requireWorkspace()).resolves.toMatchObject(identity)
    expect(queryClient.getQueryData(chatKeys.unread)).toBeUndefined()
    expect(queryClient.getQueryData(hrKeys.myProfile())).toBeUndefined()
  })

  it('hydrates only returned sections after login', async () => {
    await login('self', 'password')
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { ...identity, bootstrap: { chat: bootstrap.chat } },
    })
    await requireWorkspace()
    expect(queryClient.getQueryData(chatKeys.unread)).toEqual({ unreadCount: 2 })
    expect(queryClient.getQueryData(notificationKeys.unread)).toBeUndefined()
  })

  it('keeps live notifications on revalidation even when chat was unavailable', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { ...identity, bootstrap: { notifications: bootstrap.notifications } },
    })
    await requireWorkspace()
    queryClient.setQueryData(notificationKeys.unread, { unreadCount: 9 })
    await requireWorkspace()
    expect(apiClient.get).toHaveBeenLastCalledWith('/api/auth/me')
    expect(queryClient.getQueryData(notificationKeys.unread)).toEqual({ unreadCount: 9 })
  })

  it('discards a bootstrap response that arrives after an account switch', async () => {
    await login('self', 'password')
    let finish!: () => void
    vi.mocked(apiClient.get).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ data: { ...identity, bootstrap } })
        }),
    )
    const pending = requireWorkspace()
    vi.mocked(apiClient.post).mockResolvedValue({
      data: {
        ...identity,
        account: { ...account, id: 'other' },
        accessToken: 'other-token',
      },
    })
    await login('other', 'password')
    finish()
    await expect(pending).rejects.toBeDefined()
    expect(getAccount()?.id).toBe('other')
    expect(getAccessToken()).toBe('other-token')
    expect(queryClient.getQueryData(hrKeys.myProfile())).toBeUndefined()
    expect(queryClient.getQueryData(chatKeys.unread)).toBeUndefined()
  })
})

describe('logout', () => {
  beforeEach(() => {
    setAccessToken('access-token')
    setHasRefreshSession(false)
    vi.clearAllMocks()
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        account: { id: 'account-1', email: 'staff@lng.co', mustChangePassword: false },
        roles: [],
        permissions: [],
        scopes: [],
        profileSetupRequired: false,
      },
    })
  })

  it('revokes the cookie session and clears the in-memory access token', async () => {
    vi.mocked(apiClient.post).mockResolvedValue(undefined)
    queryClient.setQueryData(['private-data'], { owner: 'previous-account' })

    await logout()

    expect(apiClient.post).toHaveBeenCalledWith('/api/auth/logout')
    expect(getAccessToken()).toBeNull()
    expect(queryClient.getQueryData(['private-data'])).toBeUndefined()
  })

  it('restores the access token from the refresh cookie', async () => {
    setAccessToken(null)
    setHasRefreshSession(true)
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { accessToken: 'restored-access', permissions: ['AUTH:WRITE'] },
    })
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        account: { id: 'account-1', email: 'staff@lng.co', mustChangePassword: false },
        roles: [],
        permissions: ['AUTH:WRITE'],
        scopes: [],
        profileSetupRequired: false,
      },
    })

    await restoreSession()

    expect(apiClient.post).toHaveBeenCalledWith('/api/auth/refresh')
    expect(getAccessToken()).toBe('restored-access')
    expect(getPermissions()).toEqual(['AUTH:WRITE'])
    expect(getGlobalPermissions()).toEqual(['AUTH:WRITE'])
  })

  it('does not restore old cached data when an in-flight query finishes after logout', async () => {
    let resolveRequest!: (value: string) => void
    const response = new Promise<string>((resolve) => {
      resolveRequest = resolve
    })
    const request = queryClient
      .fetchQuery({ queryKey: ['old-session'], queryFn: () => response })
      .catch(() => undefined)
    vi.mocked(apiClient.post).mockResolvedValue(undefined)
    await logout()
    resolveRequest('old private data')
    await request
    expect(queryClient.getQueryData(['old-session'])).toBeUndefined()
  })

  it('preserves required profile setup when restoring the refresh session', async () => {
    setAccessToken(null)
    setHasRefreshSession(true)
    vi.mocked(apiClient.post).mockResolvedValue({
      data: {
        accessToken: 'restored-access',
        account: { id: 'account-1', email: 'luannd@lngwork.co', mustChangePassword: false },
        roles: ['USER'],
        permissions: ['ORDERS:READ'],
        scopes: [],
      },
    })
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        account: { id: 'account-1', email: 'luannd@lngwork.co', mustChangePassword: false },
        roles: ['USER'],
        permissions: ['ORDERS:READ'],
        scopes: [],
        profileSetupRequired: true,
      },
    })

    await expect(restoreSession()).resolves.toMatchObject({ profileSetupRequired: true })

    expect(apiClient.get).toHaveBeenCalledWith('/api/auth/me')
  })

  it('clears a stale access token when refresh is rejected', async () => {
    setAccessToken(null)
    setHasRefreshSession(true)
    vi.mocked(apiClient.post).mockRejectedValue(new ApiError('Unauthorized', { status: 401 }))

    await expect(restoreSession()).rejects.toThrow('Unauthorized')

    expect(getAccessToken()).toBeNull()
    expect(getPermissions()).toEqual([])
  })

  it('clears local access even when logout cannot reach the backend', async () => {
    vi.mocked(apiClient.post).mockRejectedValue(new Error('Network error'))

    await expect(logout()).rejects.toThrow('Network error')

    expect(getAccessToken()).toBeNull()
  })

  it('keeps scoped permissions available to permission-driven pages', async () => {
    setAccessToken(null)
    setHasRefreshSession(true)
    vi.mocked(apiClient.post).mockResolvedValue({
      data: {
        accessToken: 'scoped-access',
        permissions: [],
        scopes: [{ permissions: ['HR_ATTENDANCE:READ'] }],
      },
    })
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        account: { id: 'account-1', email: 'staff@lng.co', mustChangePassword: false },
        roles: [],
        permissions: [],
        scopes: [
          {
            assignmentId: 'assignment-1',
            scopeType: 'team',
            scopeId: 'team-1',
            resourceId: 'team-1',
            roles: [],
            permissions: ['HR_ATTENDANCE:READ'],
          },
        ],
        profileSetupRequired: false,
      },
    })

    await restoreSession()

    expect(getPermissions()).toEqual(['HR_ATTENDANCE:READ'])
    expect(getGlobalPermissions()).toEqual([])
  })

  it('loads the current setup state', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        account: { id: 'account-1', email: 'staff@lng.co', mustChangePassword: false },
        roles: [],
        permissions: [],
        profileSetupRequired: true,
      },
    })

    await expect(getCurrentAccount()).resolves.toMatchObject({ profileSetupRequired: true })
    expect(apiClient.get).toHaveBeenCalledWith('/api/auth/me')
  })

  it('changes the current account password', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { id: 'account-1', email: 'staff@lng.co', mustChangePassword: false },
    })

    await expect(changeOwnPassword('123456', 'new-password')).resolves.toMatchObject({
      mustChangePassword: false,
    })
    expect(apiClient.post).toHaveBeenCalledWith('/api/auth/me/change-password', {
      currentPassword: '123456',
      newPassword: 'new-password',
    })
  })
})
