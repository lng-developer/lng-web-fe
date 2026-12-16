import { ClockCircleOutlined, SyncOutlined } from '@ant-design/icons'
import { Tag } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'
import { ExtensionAutomationTab } from '@/features/portal/integrations/components/ExtensionAutomationTab'
import { MetricCard, PageHeader } from '@/shared/ui'

import styles from './ExtensionSchedulesPage.module.scss'
import { useExtensionSchedulesPage } from './useExtensionSchedulesPage'

export const ExtensionSchedulesPage = ({
  embedded = false,
}: { readonly embedded?: boolean } = {}) => {
  const [values, handles] = useExtensionSchedulesPage()
  const {
    account,
    canWrite,
    canWriteFinance,
    filteredAgents,
    schedules,
    trackingSchedules,
    financeSchedules,
    shopNames,
    platformFilter,
    searchQuery,
    activeSchedulesCount,
    orderSchedulesCount,
    financeSchedulesCount,
    isLoading,
    isSavingSchedule,
    isSavingTrackingSchedule,
    isSavingFinanceSchedule,
    isCreatingCommand,
  } = values
  const {
    t,
    onPlatformChange,
    onSearchChange,
    onSaveSchedule,
    onSaveTrackingSchedule,
    onRequestTrackingScheduleNow,
    onSaveFinanceSchedule,
    onCreateCommand,
  } = handles

  return (
    <div className={styles.page}>
      <WorkspaceRefresh queries={values.refreshQueries} />
      {!embedded ? (
        <PageHeader
          title={t('legacyMenu.configAuto', { defaultValue: 'Automation Schedules' })}
          description={t('portal.extensions.schedules.subtitle', {
            defaultValue:
              'Configure recurring automated background tasks for order ingestion and finance reporting by shop.',
          })}
        />
      ) : null}

      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<ClockCircleOutlined />}
          label={t('portal.extensions.metrics.activeSchedules', {
            defaultValue: 'Active Schedules',
          })}
          value={activeSchedulesCount}
          variant={activeSchedulesCount > 0 ? 'info' : 'neutral'}
        />
        <MetricCard
          icon={<SyncOutlined />}
          label={t('portal.extensions.metrics.orderSchedules', {
            defaultValue: 'Order Sync Schedules',
          })}
          value={orderSchedulesCount}
          variant="neutral"
        />
        <MetricCard
          icon={
            <Tag color="green" className={styles.metricTag}>
              FIN
            </Tag>
          }
          label={t('portal.extensions.metrics.financeSchedules', {
            defaultValue: 'Finance Schedules',
          })}
          value={financeSchedulesCount}
          variant="neutral"
        />
      </div>

      <ExtensionFilterBar
        platformFilter={platformFilter}
        onPlatformChange={onPlatformChange}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <ExtensionAutomationTab
        account={account}
        agents={filteredAgents}
        schedules={schedules}
        trackingSchedules={trackingSchedules}
        financeSchedules={financeSchedules}
        isLoading={isLoading}
        shopNames={shopNames}
        canWriteOrders={canWrite}
        canWriteFinance={canWriteFinance}
        isSavingSchedule={isSavingSchedule}
        isSavingTrackingSchedule={isSavingTrackingSchedule}
        isSavingFinanceSchedule={isSavingFinanceSchedule}
        isCreatingCommand={isCreatingCommand}
        onSaveSchedule={onSaveSchedule}
        onSaveTrackingSchedule={onSaveTrackingSchedule}
        onRequestTrackingScheduleNow={onRequestTrackingScheduleNow}
        onSaveFinanceSchedule={onSaveFinanceSchedule}
        onCreateCommand={onCreateCommand}
      />
    </div>
  )
}
