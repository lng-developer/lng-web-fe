import { forgetSessionReturn, sessionReturn } from '@/shared/auth/sessionResume'
import { ApiResponse } from '@/server/type'
import type { EmployeeProfile } from '@/features/hr/api/hrApi'
import { hrKeys } from '@/features/hr/api/hrKeys'
import type { TeamsOAuthStatus } from '@/features/integration/teams/api/teamsOAuthApi'
import { notificationKeys } from '@/features/notifications/api/notificationKeys'
import { chatKeys } from '@/features/portal/chat/api/chatKeys'
import { apiClient, ApiError } from '@/shared/api'
import { queryClient } from '@/shared/query/queryClient'
import {
  getAccessToken,
  getAccount,
  hasRefreshSession,
  setAccessToken,
  setAccount,
  setGlobalPermissions,
  setHasRefreshSession,
  setPermissions,
  setRoles,
} from '@/shared/auth/session'
export type ScopedAccess = {
  assignmentId: string
  validFrom?: string
  validUntil?: string
  scopeType: string
  scopeId: string | null
  resourceId: string | null
  roles: string[]
  permissions: string[]
}
export type AuthSession = {
  actionRbac?: boolean
  accessToken: string
  tokenType: 'Bearer'
  account: {
    id: string
    email: string
    mustChangePassword: boolean
    passwordSetupRequired?: boolean
  }
  roles: string[]
  permissions: string[]
  scopes?: ScopedAccess[]
}
export type CurrentAccount = Omit<AuthSession, 'accessToken' | 'tokenType'> & {
  scopes: ScopedAccess[]
  profileSetupRequired: boolean
}
type WorkspaceBootstrap = {
  profile?: EmployeeProfile
  teams?: TeamsOAuthStatus
  chat?: { unreadCount: number }
  notifications?: { unreadCount: number }
}

// A pending restore must never repopulate the cache after logout or another login.
let activeSession = { workspaceLoaded: false }

const effectivePermissions = (session: Pick<AuthSession, 'permissions' | 'scopes'>) => [
  ...new Set([
    ...session.permissions,
    ...(session.scopes ?? []).flatMap((scope) => scope.permissions),
  ]),
]
function applyIdentity(session: AuthSession | CurrentAccount) {
  const scopeKey = session.scopes?.length ? JSON.stringify(session.scopes) : undefined
  setAccount({
    ...session.account,
    ...(scopeKey && { scopeKey }),
    ...(session.actionRbac && {
      actionRbac: true,
      scopes: session.scopes ?? [],
      permissions: session.permissions,
      roles: session.roles,
    }),
  })
  setRoles(session.roles)
  setPermissions(effectivePermissions(session))
  setGlobalPermissions(session.permissions)
}

function beginSession(session: AuthSession) {
  if (!sessionReturn(session.account?.id)) forgetSessionReturn()
  activeSession = { workspaceLoaded: false }
  queryClient.clear()
  setAccessToken(session.accessToken)
  setHasRefreshSession(true)
  applyIdentity(session)
  return session
}

export async function login(identifier: string, password: string) {
  const response = await apiClient.post<ApiResponse<AuthSession>>('/api/auth/login', {
    identifier,
    password,
  })
  return beginSession((response as unknown as ApiResponse<AuthSession>).data)
}

export async function loginWithGoogle(credential: { idToken?: string; accessToken?: string }) {
  const response = await apiClient.post<ApiResponse<AuthSession>>('/api/auth/google', credential)
  return beginSession((response as unknown as ApiResponse<AuthSession>).data)
}

export async function loginWithMicrosoft(idToken: string) {
  const response = await apiClient.post<ApiResponse<AuthSession>>('/api/auth/microsoft', {
    idToken,
  })
  return beginSession((response as unknown as ApiResponse<AuthSession>).data)
}

export async function logout() {
  forgetSessionReturn()
  try {
    await apiClient.post('/api/auth/logout')
  } finally {
    activeSession = { workspaceLoaded: false }
    queryClient.clear()
    setAccessToken(null)
    setHasRefreshSession(false)
    forgetSessionReturn()
  }
}

export async function restoreSession(bootstrap = false) {
  let session = activeSession
  const accessToken = getAccessToken()
  if (!accessToken && !hasRefreshSession()) throw new ApiError('Session not found', { status: 401 })

  try {
    if (!accessToken) {
      const response = await apiClient.post<ApiResponse<AuthSession>>('/api/auth/refresh')
      if (session !== activeSession) throw new Error('Session changed')
      beginSession((response as unknown as ApiResponse<AuthSession>).data)
      session = activeSession
    }
    const account = await getCurrentAccount(bootstrap && !session.workspaceLoaded)
    const currentToken = getAccessToken()
    if (!currentToken || session !== activeSession) throw new Error('Session changed')
    return { ...account, accessToken: currentToken, tokenType: 'Bearer' as const }
  } catch (error) {
    if (
      session === activeSession &&
      error instanceof ApiError &&
      (error.status === 401 || (!accessToken && error.status === 400))
    ) {
      queryClient.clear()
      setAccessToken(null)
      setHasRefreshSession(false)
    }
    throw error
  }
}

export async function getCurrentAccount(includeBootstrap = false) {
  const session = activeSession
  const token = getAccessToken()
  type AccountResponse = ApiResponse<CurrentAccount & { bootstrap?: WorkspaceBootstrap }>
  const response = await apiClient.get<AccountResponse>(
    includeBootstrap ? '/api/auth/me?bootstrap=1' : '/api/auth/me',
  )
  if (session !== activeSession || (token && !getAccessToken())) throw new Error('Session changed')
  const { bootstrap, ...account } = (response as unknown as AccountResponse).data
  const existingId = getAccount()?.id
  if (existingId && existingId !== account.account.id) queryClient.clear()
  applyIdentity(account)
  if (includeBootstrap && bootstrap && !session.workspaceLoaded) {
    session.workspaceLoaded = true
    const { profile, teams, chat, notifications } = bootstrap
    if (profile) queryClient.setQueryData(hrKeys.myProfile(), profile)
    if (teams) queryClient.setQueryData(['teams-oauth-status', account.account.id], teams)
    if (chat) queryClient.setQueryData(chatKeys.unread, chat)
    if (notifications) queryClient.setQueryData(notificationKeys.unread, notifications)
  }
  return account
}

export async function changeOwnPassword(currentPassword: string, newPassword: string) {
  const response = await apiClient.post<ApiResponse<AuthSession['account']>>(
    '/api/auth/me/change-password',
    { currentPassword, newPassword },
  )
  return (response as unknown as ApiResponse<AuthSession['account']>).data
}

export async function setInitialPassword(newPassword: string) {
  const response = await apiClient.post<ApiResponse<AuthSession['account']>>(
    '/api/auth/me/initial-password',
    { newPassword },
  )
  return (response as unknown as ApiResponse<AuthSession['account']>).data
}
