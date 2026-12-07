import { CarOutlined, CheckCircleOutlined } from '@ant-design/icons'

import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'
import { TrackingUploadPreviewModal } from '@/features/portal/integrations/components/TrackingUploadPreviewModal'
import { MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionTrackingTable } from './components/ExtensionTrackingTable/ExtensionTrackingTable'
import { ExtensionTrackingWorkflowCard } from './components/ExtensionTrackingWorkflowCard/ExtensionTrackingWorkflowCard'
import styles from './ExtensionTrackingPage.module.scss'
import { useExtensionTrackingPage } from './useExtensionTrackingPage'

export const ExtensionTrackingPage = () => {
  const [values, handles] = useExtensionTrackingPage()
  const {
    platformFilter,
    filteredRows,
    monitoredShopsCount,
    onlineSyncBotsCount,
    onlineManagementAgents,
    previewShopId,
    previewAgentId,
    previewMode,
    canSubmitPreview,
  } = values
  const { t, onPlatformChange, onPreview, onClosePreview } = handles

  return (
    <div className={styles.page}>
      <PageHeader
        title={t('portal.extensions.tracking.title', {
          defaultValue: 'Tracking & Dispatch Center',
        })}
        description={t('portal.extensions.tracking.subtitle', {
          defaultValue:
            'Review shipments ready to dispatch, preview tracking upload files, and synchronize fulfillment numbers to Etsy and Amazon.',
        })}
      />

      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<CarOutlined />}
          label={t('portal.extensions.metrics.monitoredShops', { defaultValue: 'Connected Shops' })}
          value={monitoredShopsCount}
          variant="neutral"
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          label={t('portal.extensions.metrics.onlineSyncBots', {
            defaultValue: 'Online Dispatch Bots',
          })}
          value={onlineSyncBotsCount}
          variant="success"
        />
      </div>

      <ExtensionTrackingWorkflowCard />

      <ExtensionFilterBar platformFilter={platformFilter} onPlatformChange={onPlatformChange} />

      <ExtensionTrackingTable rows={filteredRows} onPreview={onPreview} />

      {previewShopId ? (
        <TrackingUploadPreviewModal
          shopId={previewShopId}
          agentId={previewAgentId}
          onlineAgents={onlineManagementAgents}
          canSubmit={canSubmitPreview}
          mode={previewMode}
          onClose={onClosePreview}
        />
      ) : null}
    </div>
  )
}
