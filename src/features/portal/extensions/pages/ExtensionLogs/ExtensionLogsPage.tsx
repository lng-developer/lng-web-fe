import {
  AlertOutlined,
  CheckCircleOutlined,
  SyncOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Button } from 'antd'

import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { ExtensionCommandDrawer } from '@/features/portal/integrations/components/ExtensionCommandDrawer'
import { ImportJobPanel } from '@/features/portal/integrations/pages/ImportJobPanel'
import { FeedbackAlert, MetricCard, PageHeader } from '@/shared/ui'

import { ExtensionFinanceCommandDetail } from './components/ExtensionFinanceCommandDetail/ExtensionFinanceCommandDetail'
import { ExtensionLogFilters } from './components/ExtensionLogFilters/ExtensionLogFilters'
import { ExtensionLogsTable } from './components/ExtensionLogsTable/ExtensionLogsTable'
import styles from './ExtensionLogsPage.module.scss'
import { useExtensionLogsPage } from './useExtensionLogsPage'

export const ExtensionLogsPage = () => {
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
    <div className={styles.page}>
      <WorkspaceRefresh queries={values.refreshQueries} />
      <PageHeader
        title={t('legacyMenu.logManager', { defaultValue: 'Command Log Manager' })}
        description={t('portal.extensions.logs.subtitle')}
      />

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
    </div>
  )
}
