import { useTranslation } from 'react-i18next'
import { isRouteErrorResponse, useNavigate, useRevalidator, useRouteError } from 'react-router-dom'
import { Button, Result, Space, Typography } from 'antd'

import { ApiError } from '@/shared/api'

import styles from './ErrorPages.module.scss'

export function RouteErrorPage() {
  const { t } = useTranslation()
  const error = useRouteError()
  const navigate = useNavigate()
  const revalidator = useRevalidator()
  const message =
    error instanceof ApiError || error instanceof Error
      ? error.message
      : isRouteErrorResponse(error)
        ? error.data?.message || error.statusText
        : undefined
  const isModuleLoadError =
    error instanceof Error &&
    /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(
      error.message,
    )
  const requestId =
    error && typeof error === 'object' && 'requestId' in error
      ? String(error.requestId || '')
      : undefined

  return (
    <main className={styles.errorShell}>
      <section className={`${styles.errorCard} ${styles.routeErrorCard}`}>
        <Result
          status="error"
          title={
            <Typography.Title level={2}>
              {isModuleLoadError ? t('errors.pageLoadTitle') : t('errors.serverTitle')}
            </Typography.Title>
          }
          subTitle={
            <div className={styles.errorDescription}>
              <Typography.Text>
                {isModuleLoadError ? t('errors.pageLoadHint') : t('errors.technicalHint')}
              </Typography.Text>
              <br />
              <Space orientation="vertical" size={4}>
                {message && !isModuleLoadError ? (
                  <Typography.Text>{message}</Typography.Text>
                ) : null}
                {requestId ? (
                  <Typography.Text type="secondary">
                    {t('errors.requestId')}: {requestId}
                  </Typography.Text>
                ) : null}
              </Space>
            </div>
          }
          extra={
            <Space className={styles.errorActions}>
              <Button onClick={() => navigate(-1)}>{t('errors.goBack')}</Button>
              <Button
                type="primary"
                loading={revalidator.state !== 'idle'}
                onClick={() => window.location.reload()}
              >
                {t('errors.tryAgain')}
              </Button>
            </Space>
          }
        />
      </section>
    </main>
  )
}
