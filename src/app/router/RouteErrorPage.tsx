import { useTranslation } from 'react-i18next'
import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router-dom'
import { Button } from 'antd'
import { ApiError } from '@/shared/api/apiError'
import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import { ServerFailure } from '@/shared/ui/FeedbackState'
import { NotFoundPage } from './NotFoundPage'
import { SessionExpiredPage } from './SessionExpiredPage'

export function RouteErrorPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const error = useRouteError()
  const status = error instanceof ApiError || isRouteErrorResponse(error) ? error.status : undefined
  if (status === 403) return <AccessDeniedResult />
  if (status === 404) return <NotFoundPage />
  if (status === 401) return <SessionExpiredPage />
  const requestId =
    error &&
    typeof error === 'object' &&
    'requestId' in error &&
    typeof error.requestId === 'string'
      ? error.requestId
      : undefined
  return (
    <main>
      <ServerFailure
        requestId={requestId}
        retry={() => window.location.reload()}
        back={<Button onClick={() => navigate(-1)}>{t('errors.goBack')}</Button>}
      />
    </main>
  )
}
