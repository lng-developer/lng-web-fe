import { AlertOutlined, CheckCircleOutlined, CommentOutlined } from '@ant-design/icons'
import { Alert, Button } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'
import { FeedbackAlert, MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionMessagesTable } from './components/ExtensionMessagesTable/ExtensionMessagesTable'
import styles from './ExtensionMessagesPage.module.scss'
import { useExtensionMessagesPage } from './useExtensionMessagesPage'

export const ExtensionMessagesPage = () => {
  const [values, handles] = useExtensionMessagesPage()
  const {
    workersError,
    workersLoading,
    platformFilter,
    filteredRows,
    monitoredShopsCount,
    onlineAgentsCount,
  } = values
  const { t, refreshWorkers: onRefresh, onPlatformChange } = handles

  return (
    <div className={styles.page}>
      <WorkspaceRefresh queries={values.refreshQueries} />
      <PageHeader
        title={t('portal.extensions.messages.title', { defaultValue: 'Customer Message Center' })}
        description={t('portal.extensions.messages.subtitle', {
          defaultValue:
            'Monitor customer conversations, coordinate prompt CS responses, and synchronize messages across Etsy and Amazon Seller Central.',
        })}
      />

      <Alert
        type="warning"
        showIcon
        icon={<AlertOutlined />}
        title={t('portal.extensions.messages.slaAlertTitle', {
          defaultValue: '24-Hour Marketplace Response SLA',
        })}
        description={t('portal.extensions.messages.slaAlertDesc', {
          defaultValue:
            'Both Etsy (Star Seller) and Amazon (Buyer-Seller Messaging SLA) require responses within 24 hours including weekends. Use Extension Bot to notify customer support teams of pending customer questions.',
        })}
      />

      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<CommentOutlined />}
          label={t('portal.extensions.metrics.monitoredShops', { defaultValue: 'Active Stores' })}
          value={workersError ? '—' : monitoredShopsCount}
          loading={workersLoading}
          variant="neutral"
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          label={t('portal.extensions.metrics.onlineAgents', { defaultValue: 'Online Agents' })}
          value={workersError ? '—' : onlineAgentsCount}
          loading={workersLoading}
          variant="success"
        />
      </div>

      <ExtensionFilterBar platformFilter={platformFilter} onPlatformChange={onPlatformChange} />

      {workersError ? (
        <FeedbackAlert
          type="error"
          title={t('portal.extensions.tracking.unavailable')}
          action={
            <Button type="link" onClick={onRefresh}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : (
        <ExtensionMessagesTable loading={workersLoading} rows={filteredRows} />
      )}
    </div>
  )
}
