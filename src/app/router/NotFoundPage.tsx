import { useTranslation } from 'react-i18next'
import { useRouteLoaderData } from 'react-router-dom'
import { Button } from 'antd'
import { NavigationSearch } from '@/app/layout/NavigationSearch'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import styles from '@/shared/ui/FeedbackState.module.scss'
import { FeedbackState } from '@/shared/ui/FeedbackState'

export function NotFoundPage() {
  const { t } = useTranslation()
  const workspace = useRouteLoaderData('workspace')
  const missing = useRouteLoaderData('missing')
  const account = (workspace ?? missing) as CurrentAccount | undefined
  return (
    <main>
      <FeedbackState
        image="missing"
        code={404}
        label={t('feedbackStates.missing')}
        title={t('feedbackStates.lost')}
        description={t('feedbackStates.lostHint')}
        actions={<Button href="/operations-dashboard">{t('notFound.backHome')}</Button>}
      >
        {account && (
          <div className={styles.meta}>
            <NavigationSearch account={account} />
          </div>
        )}
      </FeedbackState>
    </main>
  )
}
