import { ClockCircleOutlined, DesktopOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Tag } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'
import { ExtensionAutomationAgentCard } from '@/features/portal/integrations/components/ExtensionAutomationAgentCard'
import { DetailDrawer, FeedbackAlert, MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionClientsTable } from './components/ExtensionClientsTable/ExtensionClientsTable'
import { ExtensionTokenModal } from './components/ExtensionTokenModal/ExtensionTokenModal'
import styles from './ExtensionClientsPage.module.scss'
import { useExtensionClientsPage } from './useExtensionClientsPage'

export const ExtensionClientsPage = () => {
  const can = useActionAccess()
  const [values, handles] = useExtensionClientsPage()
  const {
    account,
    canWrite,
    canWriteFinance,
    canAccessSchedules,
    platformFilter,
    searchQuery,
    tokenModalOpen,
    filteredAgents,
    schedules,
    trackingSchedules,
    financeSchedules,
    activeSchedulesCount,
    configuredAgent,
    configuredOrderSchedule,
    configuredTrackingSchedule,
    configuredFinanceSchedulesBySource,
    shopNames,
    shopPlatforms,
    setupShopOptions,
    tokenForm,
    createdToken,
    totalAgentsCount,
    onlineAgentsCount,
    amazonAgentsCount,
    etsyAgentsCount,
    isLoading,
    workersError,
    isCommandPending,
    isRevokePending,
    isCreatingToken,
    isSavingSchedule,
    isSavingTrackingSchedule,
    isSavingFinanceSchedule,
  } = values
  const {
    t,
    onPlatformChange,
    onSearchChange,
    onOpenTokenModal,
    onCloseTokenModal,
    onClearCreatedToken,
    onCreateToken,
    onRevokeToken,
    onRefresh,
    onPing,
    onSyncNow,
    onOpenConfig,
    onCloseConfig,
    onSaveSchedule,
    onSaveTrackingSchedule,
    onRequestTrackingScheduleNow,
    onSaveFinanceSchedule,
    onCreateCommand,
  } = handles

  const configuredShopName = configuredAgent
    ? (shopNames.get(configuredAgent.shopId) ?? configuredAgent.shopId)
    : ''

  return (
    <div className={styles.page}>
      <WorkspaceRefresh queries={values.refreshQueries} />
      <PageHeader
        title={t('legacyMenu.clientsAutomation', { defaultValue: 'Clients & Automation' })}
        description={t('portal.extensions.clients.subtitle', {
          defaultValue:
            'Monitor connected worker bots across Amazon & Etsy, configure auto schedules, and manage client access tokens.',
        })}
        actions={
          can('EXTENSION_TOKENS:CREATE', canWrite) ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={onOpenTokenModal}>
              {t('portal.extensions.tokens.generate', { defaultValue: 'Generate Bot Token' })}
            </Button>
          ) : null
        }
      />

      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<DesktopOutlined />}
          label={t('portal.extensions.metrics.onlineClients', { defaultValue: 'Online Clients' })}
          value={workersError ? '—' : `${onlineAgentsCount} / ${totalAgentsCount}`}
          loading={isLoading}
          variant={onlineAgentsCount > 0 ? 'success' : 'neutral'}
        />
        <MetricCard
          icon={
            <Tag color="orange" className={styles.metricTag}>
              AMZ
            </Tag>
          }
          label={t('portal.extensions.metrics.amazonClients', { defaultValue: 'Amazon Workers' })}
          value={workersError ? '—' : amazonAgentsCount}
          loading={isLoading}
          variant="neutral"
        />
        <MetricCard
          icon={
            <Tag color="volcano" className={styles.metricTag}>
              ETSY
            </Tag>
          }
          label={t('portal.extensions.metrics.etsyClients', { defaultValue: 'Etsy Workers' })}
          value={workersError ? '—' : etsyAgentsCount}
          loading={isLoading}
          variant="neutral"
        />
        {canAccessSchedules ? (
          <MetricCard
            icon={<ClockCircleOutlined />}
            label={t('portal.extensions.metrics.activeSchedules', {
              defaultValue: 'Active Schedules',
            })}
            value={workersError ? '—' : activeSchedulesCount}
            loading={isLoading}
            variant={activeSchedulesCount > 0 ? 'info' : 'neutral'}
          />
        ) : null}
      </div>

      <ExtensionFilterBar
        platformFilter={platformFilter}
        onPlatformChange={onPlatformChange}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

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
        <ExtensionClientsTable
          agents={filteredAgents}
          schedules={schedules}
          trackingSchedules={trackingSchedules}
          financeSchedules={financeSchedules}
          canAccessSchedules={canAccessSchedules}
          shopNames={shopNames}
          shopPlatforms={shopPlatforms}
          canWrite={canWrite}
          isLoading={isLoading}
          isCommandPending={isCommandPending}
          isRevokePending={isRevokePending}
          onPing={onPing}
          onSyncNow={onSyncNow}
          onConfigure={onOpenConfig}
          onRevokeToken={onRevokeToken}
        />
      )}

      {canAccessSchedules ? (
        <DetailDrawer
          open={Boolean(configuredAgent)}
          defaultMode="drawer"
          drawerWidth={640}
          width={720}
          title={
            configuredAgent
              ? `${t('legacyMenu.configAuto', { defaultValue: 'Config Auto' })} · ${configuredShopName}`
              : t('legacyMenu.configAuto', { defaultValue: 'Config Auto' })
          }
          onClose={onCloseConfig}
        >
          {configuredAgent ? (
            <ExtensionAutomationAgentCard
              agent={configuredAgent}
              account={account}
              shopNames={shopNames}
              orderSchedule={configuredOrderSchedule}
              trackingSchedule={configuredTrackingSchedule}
              financeSchedulesBySource={configuredFinanceSchedulesBySource}
              canWriteOrders={canWrite}
              canWriteFinance={canWriteFinance}
              isSavingSchedule={isSavingSchedule}
              isSavingTrackingSchedule={isSavingTrackingSchedule}
              isSavingFinanceSchedule={isSavingFinanceSchedule}
              isCreatingCommand={isCommandPending}
              onSaveSchedule={onSaveSchedule}
              onSaveTrackingSchedule={onSaveTrackingSchedule}
              onRequestTrackingScheduleNow={onRequestTrackingScheduleNow}
              onSaveFinanceSchedule={onSaveFinanceSchedule}
              onCreateCommand={onCreateCommand}
            />
          ) : null}
        </DetailDrawer>
      ) : null}

      <ExtensionTokenModal
        open={tokenModalOpen}
        onClose={onCloseTokenModal}
        form={tokenForm}
        shopOptions={setupShopOptions}
        onCreateToken={onCreateToken}
        isCreatingToken={isCreatingToken}
        createdToken={createdToken}
        onClearCreatedToken={onClearCreatedToken}
      />
    </div>
  )
}
