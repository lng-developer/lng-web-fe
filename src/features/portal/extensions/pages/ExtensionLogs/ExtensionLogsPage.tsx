import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import {
  AlertOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Button, Tabs } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { ExtensionImagesPage } from '@/features/portal/extensions/pages/ExtensionImages/ExtensionImagesPage'
import { ExtensionCommandDrawer } from '@/features/portal/integrations/components/ExtensionCommandDrawer'
import { ImportJobPanel } from '@/features/portal/integrations/pages/ImportJobPanel'
import { useHasAnyPermission, useActionAccess } from '@/shared/auth/permissions'
import { FeedbackAlert, MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionFinanceCommandDetail } from './components/ExtensionFinanceCommandDetail/ExtensionFinanceCommandDetail'
import { ExtensionLogFilters } from './components/ExtensionLogFilters/ExtensionLogFilters'
import { ExtensionLogsTable } from './components/ExtensionLogsTable/ExtensionLogsTable'
import styles from './ExtensionLogsPage.module.scss'
import { useExtensionLogsPage } from './useExtensionLogsPage'

const ExtensionCommandLogsContent = () => {
  const [values, handles] = useExtensionLogsPage()
  const {
    account,
    currentCommand,
    financeDetails,
    importJobId,
    extensionContext,
    platformFilter,
    statusFilter,
    typeFilter,
    searchQuery,
    displayedCommands,
    shopNames,
    shopPlatforms,
    agentLabelById,
    totalCommands,
    hasData,
    pagination,
    isError,
    runningCount,
    inProgressCount,
    succeededCount,
    failedCommandsCount,
    isLoading,
    isRetrying,
  } = values
  const {
    t,
    onPlatformChange,
    onStatusChange,
    onTypeChange,
    onSearchChange,
    onRefresh,
    onViewDetails,
    onCloseDetails,
    onRetry,
  } = handles

  const loadError = isError ? (
    <FeedbackAlert
      type="error"
      title={t('portal.extensions.logs.unavailable')}
      action={
        <Button type="link" onClick={onRefresh}>
          {t('common.retry')}
        </Button>
      }
    />
  ) : undefined

  return (
    <>
      <WorkspaceRefresh queries={values.refreshQueries} />
      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<ThunderboltOutlined />}
          label={t('portal.extensions.metrics.totalCommands', { defaultValue: 'Total Commands' })}
          value={totalCommands ?? '—'}
          loading={isLoading}
          variant="neutral"
        />
        <MetricCard
          icon={<SyncOutlined spin={runningCount > 0} />}
          label={t('portal.extensions.metrics.runningCommands', {
            defaultValue: 'In Progress / Queued',
          })}
          value={hasData ? inProgressCount : '—'}
          loading={isLoading}
          variant={runningCount > 0 ? 'info' : 'neutral'}
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          label={t('portal.extensions.metrics.succeededCommands', { defaultValue: 'Succeeded' })}
          value={hasData ? succeededCount : '—'}
          loading={isLoading}
          variant="success"
        />
        <MetricCard
          icon={<AlertOutlined />}
          label={t('portal.extensions.metrics.failedCommands', { defaultValue: 'Needs Attention' })}
          value={hasData ? failedCommandsCount : '—'}
          loading={isLoading}
          variant={failedCommandsCount > 0 ? 'danger' : 'neutral'}
        />
      </div>

      <ExtensionLogFilters
        platformFilter={platformFilter}
        statusFilter={statusFilter}
        typeFilter={typeFilter}
        searchQuery={searchQuery}
        onPlatformChange={onPlatformChange}
        onStatusChange={onStatusChange}
        onTypeChange={onTypeChange}
        onSearchChange={onSearchChange}
      />

      {hasData && loadError}
      <ExtensionLogsTable
        error={!hasData ? loadError : undefined}
        pagination={pagination}
        commands={displayedCommands}
        shopNames={shopNames}
        shopPlatforms={shopPlatforms}
        agentLabelById={agentLabelById}
        isLoading={isLoading}
        isRetrying={isRetrying}
        onViewDetails={onViewDetails}
        onRetry={onRetry}
      />

      {financeDetails ? (
        <ExtensionFinanceCommandDetail
          key={financeDetails.command.id}
          account={financeDetails.account}
          command={financeDetails.command}
          sourceType={financeDetails.sourceType}
          onClose={onCloseDetails}
        />
      ) : importJobId && currentCommand ? (
        <ImportJobPanel
          account={account}
          jobId={importJobId}
          commandError={currentCommand.errorMessage}
          extensionContext={extensionContext}
          presentation="panel"
          open
          onClose={onCloseDetails}
        />
      ) : (
        <ExtensionCommandDrawer
          command={currentCommand}
          showImportJobLink={false}
          onClose={onCloseDetails}
        />
      )}
    </>
  )
}

export const ExtensionLogsPage = () => {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const can = useActionAccess()
  const canViewCommands = can(
    'EXTENSION_COMMANDS:LIST',
    useHasAnyPermission(['ORDERS:READ', 'ORDERS:WRITE', 'FINANCE:READ', 'FINANCE:WRITE']),
  )
  const canViewImages = can(
    'LISTING_IMAGE_SYNC:LIST',
    useHasAnyPermission(['CATALOG:READ', 'CATALOG:WRITE']),
  )
  const tabParam = searchParams.get('tab')
  const activeTab =
    !canViewCommands && canViewImages
      ? 'images'
      : tabParam === 'images' && canViewImages
        ? 'images'
        : 'commands'

  return (
    <div className={styles.page}>
      <PageHeader
        title={t('legacyMenu.syncJobsLogs', { defaultValue: 'Sync Jobs & Logs' })}
        description={t('portal.extensions.logs.subtitle')}
      />

      {canViewCommands && canViewImages ? (
        <Tabs
          activeKey={activeTab}
          onChange={(nextKey) =>
            setSearchParams(nextKey === 'commands' ? {} : { tab: nextKey }, { replace: true })
          }
          items={[
            {
              key: 'commands',
              label: t('legacyMenu.logManager', { defaultValue: 'Log Manager' }),
              children: activeTab === 'commands' ? <ExtensionCommandLogsContent /> : null,
            },
            {
              key: 'images',
              label: t('legacyMenu.imageSync', { defaultValue: 'Image Sync' }),
              children: activeTab === 'images' ? <ExtensionImagesPage embedded /> : null,
            },
          ]}
        />
      ) : activeTab === 'images' ? (
        <ExtensionImagesPage embedded />
      ) : (
        <ExtensionCommandLogsContent />
      )}
    </div>
  )
}
