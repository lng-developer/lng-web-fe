import { useTranslation } from 'react-i18next'
import { Button } from 'antd'

import { FeedbackAlert } from '@/shared/ui'

export function ReportLoadError({
  onRetry,
  isRetrying,
  title,
}: {
  onRetry: () => void
  isRetrying?: boolean
  title?: string
}) {
  const { t } = useTranslation()

  return (
    <FeedbackAlert
      type="error"
      title={title ?? t('reports.loadError')}
      action={
        <Button type="link" loading={isRetrying} onClick={onRetry}>
          {t('reports.retry')}
        </Button>
      }
    />
  )
}
