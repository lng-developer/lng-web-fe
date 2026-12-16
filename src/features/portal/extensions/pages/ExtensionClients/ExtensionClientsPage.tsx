import { useSearchParams } from 'react-router-dom'
import { DesktopOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Tabs, Tag } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'
import { ExtensionSchedulesPage } from '@/features/portal/extensions/pages/ExtensionSchedules/ExtensionSchedulesPage'
import { useHasAnyPermission } from '@/shared/auth/permissions'
import { FeedbackAlert, MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionClientsTable } from './components/ExtensionClientsTable/ExtensionClientsTable'
import { ExtensionTokenModal } from './components/ExtensionTokenModal/ExtensionTokenModal'
import styles from './ExtensionClientsPage.module.scss'
import { useExtensionClientsPage } from './useExtensionClientsPage'

export const ExtensionClientsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const canAccessSchedules = useHasAnyPermission([
    'ORDERS:READ',
    'ORDERS:WRITE',
    'FINANCE:READ',
    'FINANCE:WRITE',
  ])
  const tabParam = searchParams.get('tab')
  const activeTab = tabParam === 'schedules' && canAccessSchedules ? 'schedules' : 'clients'
  const [values, handles] = useExtensionClientsPage()
  const {
    canWrite,
    platformFilter,
    searchQuery,
    tokenModalOpen,
    filteredAgents,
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
  } = handles

  const clientsContent = (
    <>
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
          shopNames={shopNames}
          shopPlatforms={shopPlatforms}
          canWrite={canWrite}
          isLoading={isLoading}
          isCommandPending={isCommandPending}
          isRevokePending={isRevokePending}
          onPing={onPing}
          onSyncNow={onSyncNow}
          onRevokeToken={onRevokeToken}
        />
      )}
    </>
  )

  return (
    <div className={styles.page}>
      {activeTab === 'clients' ? <WorkspaceRefresh queries={values.refreshQueries} /> : null}
      <PageHeader
        title={t('legacyMenu.clientsAutomation', { defaultValue: 'Clients & Automation' })}
        description={t('portal.extensions.clients.subtitle', {
          defaultValue:
            'Monitor connected worker bots across Amazon & Etsy, verify online heartbeats, and manage client access tokens.',
        })}
        actions={
          activeTab === 'clients' && canWrite ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={onOpenTokenModal}>
              {t('portal.extensions.tokens.generate', { defaultValue: 'Generate Bot Token' })}
            </Button>
          ) : null
        }
      />

      {canAccessSchedules ? (
        <Tabs
          activeKey={activeTab}
          onChange={(nextKey) =>
            setSearchParams(nextKey === 'clients' ? {} : { tab: nextKey }, { replace: true })
          }
          items={[
            {
              key: 'clients',
              label: t('legacyMenu.manageClients', { defaultValue: 'Manage Clients' }),
              children: activeTab === 'clients' ? clientsContent : null,
            },
            {
              key: 'schedules',
              label: t('legacyMenu.configAuto', { defaultValue: 'Config Auto' }),
              children: activeTab === 'schedules' ? <ExtensionSchedulesPage embedded /> : null,
            },
          ]}
        />
      ) : (
        clientsContent
      )}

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
