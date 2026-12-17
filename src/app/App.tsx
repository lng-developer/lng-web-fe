import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'

import { SESSION_EXPIRED_EVENT } from '@/shared/auth/session'
import { queryClient } from '@/shared/query/queryClient'

import { AppProviders } from './providers/AppProviders'
import { ReleaseNotice } from './ReleaseNotice'
import { router } from './router/router'

export function App() {
  useEffect(() => {
    const showSessionExpired = () => {
      queryClient.clear()
      if (
        !['/login', '/forgot-password', '/reset-password', '/401'].includes(
          router.state.location.pathname,
        )
      )
        void router.navigate('/401', { replace: true })
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, showSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, showSessionExpired)
  }, [])

  return (
    <AppProviders>
      {import.meta.env.VITE_RELEASE_ID && (
        <ReleaseNotice current={import.meta.env.VITE_RELEASE_ID} />
      )}
      <RouterProvider router={router} />
    </AppProviders>
  )
}
