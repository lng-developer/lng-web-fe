import { useTranslation } from 'react-i18next'
import { Button } from 'antd'

import { DashboardVisual } from '@/features/foundation/DashboardVisual'
import { EmptyState, FeedbackAlert, LoadingState } from '@/shared/ui'

import { useSystemDashboardQuery } from '../hooks'

export function SystemDashboardPage() {
  const { t } = useTranslation()
  const dashboard = useSystemDashboardQuery()
  const { accounts, health, recentAudit } = dashboard.data ?? {}
  const loadError = dashboard.isError && (
    <FeedbackAlert
      type="error"
      title={dashboard.error?.message || t('errors.unexpected')}
      action={
        <Button type="link" loading={dashboard.isFetching} onClick={() => void dashboard.refetch()}>
          {t('common.retry')}
        </Button>
      }
    />
  )

  if (dashboard.isLoading) return <LoadingState variant="page" />
  if (!accounts && !health && !recentAudit) {
    return loadError || <EmptyState title={t('foundation.noData')} />
  }

  const queueData = []
  if (recentAudit)
    queueData.push({ label: t('systemDashboard.recentAudit'), value: recentAudit.items.length })
  if (accounts)
    queueData.push({ label: t('systemDashboard.activeAccounts'), value: accounts.active })

  return (
    <>
      {loadError}
      <DashboardVisual
        title={t('systemDashboard.title')}
        dateLabel={t('systemDashboard.description')}
        cards={[
          [String(accounts?.total ?? '—'), t('systemDashboard.accounts')],
          [String(accounts?.active ?? '—'), t('systemDashboard.activeAccounts')],
          [health?.status ?? '—', t('systemDashboard.health')],
          [String(recentAudit?.items.length ?? '—'), t('systemDashboard.recentAudit')],
        ]}
        queueTitle={t('systemDashboard.recentAudit')}
        queueData={queueData}
        summaryTitle={t('systemDashboard.infrastructure')}
        summaryData={
          health
            ? [
                { label: 'MongoDB', value: health.infrastructure.mongo === 'CONNECTED' ? 1 : 0 },
                { label: 'Redis', value: health.infrastructure.redis === 'CONNECTED' ? 1 : 0 },
              ]
            : []
        }
        targetTitle={t('systemDashboard.health')}
        targetPercent={health ? (health.status === 'ok' ? 100 : 0) : null}
        targetLabel={health?.status ?? '—'}
        recentTitle={t('systemDashboard.recentAudit')}
        recentRows={recentAudit?.items.map((item) => item.action) ?? []}
        sideTitle={t('systemDashboard.infrastructure')}
        sideRows={[
          `MongoDB: ${health?.infrastructure.mongo ?? '—'}`,
          `Redis: ${health?.infrastructure.redis ?? '—'}`,
        ]}
      />
    </>
  )
}
