import { useActionAccess } from '@/shared/auth/permissions'
import { useEffect, useState } from 'react'
import { Alert, Button } from 'antd'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import {
  getTeamsOAuthStatus,
  startTeamsOAuth,
} from '@/features/integration/teams/api/teamsOAuthApi'

const dismissalKey = (accountId: string) => `teams-setup-prompt-dismissed:${accountId}`

function readDismissal(accountId: string) {
  try {
    return sessionStorage.getItem(dismissalKey(accountId)) === 'true'
  } catch {
    return false
  }
}

export function TeamsSetupPrompt({ accountId }: { accountId: string }) {
  const can = useActionAccess()
  const queryClient = useQueryClient()
  const [dismissed, setDismissed] = useState(() => readDismissal(accountId))
  const status = useQuery({
    queryKey: ['teams-oauth-status', accountId],
    queryFn: getTeamsOAuthStatus,
    enabled: !dismissed && can('TEAMS:READ_OAUTH_STATUS', true),
    staleTime: 5 * 60 * 1000,
  })
  const needsSetup =
    status.data?.enabled && status.data.userLinked && status.data.grantStatus !== 'CONNECTED'

  useEffect(() => {
    if (dismissed || !needsSetup) return
    const refreshStatus = () =>
      void queryClient.invalidateQueries({ queryKey: ['teams-oauth-status', accountId] })
    window.addEventListener('focus', refreshStatus)
    return () => window.removeEventListener('focus', refreshStatus)
  }, [accountId, queryClient, dismissed, needsSetup])

  if (!needsSetup || dismissed || !can('TEAMS:START_OAUTH', true)) return null

  const connect = async () => {
    const popup = window.open('', 'teams-oauth', 'popup,width=560,height=720')
    try {
      const { authorizationUrl } = await startTeamsOAuth()
      if (popup) popup.location.assign(authorizationUrl)
      else window.location.assign(authorizationUrl)
    } catch {
      popup?.close()
    }
  }

  const dismiss = () => {
    try {
      sessionStorage.setItem(dismissalKey(accountId), 'true')
    } catch {
      // Session storage is optional for this non-blocking prompt.
    }
    setDismissed(true)
  }

  return (
    <Alert
      banner
      closable
      title={
        status.data?.grantStatus === 'REAUTH_REQUIRED'
          ? 'Reconnect Teams to resume synchronization.'
          : 'Connect Teams to synchronize chat.'
      }
      action={
        <Button size="small" type="primary" onClick={() => void connect()}>
          Connect Teams
        </Button>
      }
      onClose={dismiss}
    />
  )
}
