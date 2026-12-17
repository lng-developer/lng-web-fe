import { useEffect, useState } from 'react'
import { sessionReturn, forgetSessionReturn } from '@/shared/auth/sessionResume'
import { Navigate, useRouteLoaderData } from 'react-router-dom'

import { getDefaultWorkspacePath } from '@/app/layout/appNavigation'
import type { CurrentAccount } from '@/features/auth/api/authApi'

export function WorkspaceIndexRedirect() {
  const account = useRouteLoaderData('workspace') as CurrentAccount
  const [resume] = useState(() => sessionReturn(account.account.id))
  useEffect(() => {
    if (!resume?.orders) forgetSessionReturn()
  }, [resume])
  return <Navigate to={resume?.path ?? getDefaultWorkspacePath(account)} replace />
}
