import { AlertOutlined, CheckCircleOutlined, CommentOutlined } from '@ant-design/icons'
import { Alert } from 'antd'

import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'
import { MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionMessagesTable } from './components/ExtensionMessagesTable/ExtensionMessagesTable'
import styles from './ExtensionMessagesPage.module.scss'
import { useExtensionMessagesPage } from './useExtensionMessagesPage'

export const ExtensionMessagesPage = () => {
  const [values, handles] = useExtensionMessagesPage()
  const { platformFilter, filteredRows, monitoredShopsCount, onlineAgentsCount } = values
  const { t, onPlatformChange } = handles

  return (
    <div className={styles.page}>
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
        message={t('portal.extensions.messages.slaAlertTitle', {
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
          value={monitoredShopsCount}
          variant="neutral"
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          label={t('portal.extensions.metrics.onlineAgents', { defaultValue: 'Online Agents' })}
          value={onlineAgentsCount}
          variant="success"
        />
      </div>

      <ExtensionFilterBar platformFilter={platformFilter} onPlatformChange={onPlatformChange} />

      <ExtensionMessagesTable rows={filteredRows} />
    </div>
  )
}
