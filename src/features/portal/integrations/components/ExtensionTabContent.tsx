import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertOutlined,
  DesktopOutlined,
  SyncOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { Segmented } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { Shop } from '@/features/portal/shops/api/shopApi'
import { MetricCard } from '@/shared/ui'

import type { ExtensionCommand } from '../api/integrationApi'
import { useExtensionWorkbench } from '../hooks/useExtensionWorkbench'
import styles from '../pages/IntegrationWorkbenchPage.module.scss'
import { ExtensionAutomationTab } from './ExtensionAutomationTab'
import { ExtensionCommandDrawer } from './ExtensionCommandDrawer'
import { ExtensionOperationsTab } from './ExtensionOperationsTab'
import ListingImageSyncPanel from '../listing-images/components/ListingImageSyncPanel'

export type ExtensionSubTab = 'operations' | 'automation'

export interface ExtensionTabContentProps {
  readonly account: CurrentAccount
  readonly shops: Shop[]
  readonly isShopsLoading: boolean
  readonly shopNames: Map<string, string>
  readonly setupShopOptions: Array<{ label: string; value: string }>
  readonly writableShops: Shop[]
  readonly canWrite: boolean
  readonly canWriteFinance: boolean
}

export function ExtensionTabContent({
  account,
  shops,
  isShopsLoading,
  shopNames,
  setupShopOptions,
  writableShops,
  canWrite,
  canWriteFinance,
}: ExtensionTabContentProps) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const canOperate = [
    'EXTENSION_AGENTS:READ_MANAGEMENT',
    'EXTENSION_TOKENS:CREATE',
    'EXTENSION_COMMANDS:LIST',
  ].some((code) => can(code, canWrite))
  const [activeExtensionTab, setActiveExtensionTab] = useState<ExtensionSubTab>(
    canOperate ? 'operations' : 'automation',
  )
  const [selectedCommand, setSelectedCommand] = useState<ExtensionCommand>()
  const canPreviewTracking = useMemo(
    () =>
      [...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)].some(
        (permission) => permission === 'SHIPMENTS:READ' || permission === 'SHIPMENTS:WRITE',
      ),
    [account.permissions, account.scopes],
  )

  const {
    tokenForm,
    createdToken,
    setCreatedToken,
    createToken,
    extensionAgents,
    extensionManagementAgents,
    extensionCommands,
    extensionOrderSchedules,
    extensionFinanceSchedules,
    createCommand,
    revokeToken,
    saveOrderSchedule,
    saveFinanceSchedule,
  } = useExtensionWorkbench({ account, canWrite, canWriteFinance })

  const managementAgents = useMemo(
    () => extensionManagementAgents.data?.items ?? [],
    [extensionManagementAgents.data?.items],
  )
  const schedules = useMemo(
    () => extensionOrderSchedules.data?.items ?? [],
    [extensionOrderSchedules.data?.items],
  )
  const financeSchedules = useMemo(
    () => extensionFinanceSchedules.data?.items ?? [],
    [extensionFinanceSchedules.data?.items],
  )
  const commands = useMemo(
    () => extensionCommands.data?.items ?? [],
    [extensionCommands.data?.items],
  )

  const onlineAgentsCount = useMemo(
    () => managementAgents.filter((agent) => agent.status === 'ONLINE').length,
    [managementAgents],
  )
  const activeSchedulesCount = useMemo(
    () =>
      schedules.filter((schedule) => schedule.enabled).length +
      financeSchedules.filter((schedule) => schedule.enabled).length,
    [schedules, financeSchedules],
  )
  const failedCommandsCount = useMemo(
    () =>
      commands.filter((command) => ['FAILED', 'PARTIAL_FAILED'].includes(command.status)).length,
    [commands],
  )

  return (
    <div className={styles.tabSection}>
      <div className={styles.importSummary}>
        <MetricCard
          className={styles.compactMetric}
          icon={<DesktopOutlined />}
          label={t('portal.integrations.extension.metrics.onlineAgents', {
            defaultValue: 'Online extensions',
          })}
          variant={onlineAgentsCount > 0 ? 'success' : 'neutral'}
          value={
            managementAgents.length === 0
              ? '0'
              : `${onlineAgentsCount} / ${managementAgents.length}`
          }
        />
        <MetricCard
          className={styles.compactMetric}
          icon={<SyncOutlined />}
          label={t('portal.integrations.extension.metrics.activeSchedules', {
            defaultValue: 'Active schedules',
          })}
          variant={activeSchedulesCount > 0 ? 'info' : 'neutral'}
          value={activeSchedulesCount}
        />
        <MetricCard
          className={styles.compactMetric}
          icon={<ThunderboltOutlined />}
          label={t('portal.integrations.extension.metrics.totalCommands', {
            defaultValue: 'Commands run',
          })}
          variant="neutral"
          value={commands.length}
        />
        <MetricCard
          className={styles.compactMetric}
          icon={<AlertOutlined />}
          label={t('portal.integrations.extension.metrics.failedCommands', {
            defaultValue: 'Needs attention',
          })}
          variant={failedCommandsCount > 0 ? 'danger' : 'success'}
          value={failedCommandsCount}
        />
      </div>
      <div className={styles.segmentedWrapper}>
        <Segmented
          value={activeExtensionTab}
          onChange={(tab) => setActiveExtensionTab(tab as ExtensionSubTab)}
          options={[
            ...(canOperate
              ? [{ value: 'operations', label: t('portal.integrations.tabs.operations') }]
              : []),
            { value: 'automation', label: t('portal.integrations.tabs.automation') },
          ]}
        />
      </div>
      {activeExtensionTab === 'operations' ? (
        <ExtensionOperationsTab
          account={account}
          tokenForm={tokenForm}
          createdToken={createdToken}
          onCreatedTokenChange={setCreatedToken}
          onCreateToken={(values) => createToken.mutate(values)}
          isCreatingToken={createToken.isPending}
          createTokenError={createToken.error}
          shops={shops}
          isShopsLoading={isShopsLoading}
          shopNames={shopNames}
          setupShopOptions={setupShopOptions}
          writableShops={writableShops}
          managementAgents={managementAgents}
          isManagementAgentsLoading={extensionManagementAgents.isLoading}
          commands={extensionCommands.data?.items ?? []}
          isCommandsLoading={extensionCommands.isLoading}
          createCommandError={createCommand.error}
          isCreatingCommand={createCommand.isPending}
          onCreateCommand={(input) => createCommand.mutate(input)}
          onRevokeToken={(tokenId) => revokeToken.mutate(tokenId)}
          onSelectCommand={setSelectedCommand}
          noOnlineAgents={extensionAgents.data?.items.length === 0}
          canPreviewTracking={canPreviewTracking}
        />
      ) : (
        <ExtensionAutomationTab
          account={account}
          agents={managementAgents}
          schedules={schedules}
          financeSchedules={financeSchedules}
          isLoading={
            extensionManagementAgents.isLoading ||
            extensionOrderSchedules.isLoading ||
            extensionFinanceSchedules.isLoading
          }
          shopNames={shopNames}
          canWriteOrders={canWrite}
          canWriteFinance={canWriteFinance}
          isSavingSchedule={saveOrderSchedule.isPending}
          isSavingFinanceSchedule={saveFinanceSchedule.isPending}
          isCreatingCommand={createCommand.isPending}
          onSaveSchedule={(input) => saveOrderSchedule.mutate(input)}
          onSaveFinanceSchedule={(input) => saveFinanceSchedule.mutate(input)}
          onCreateCommand={(input) => createCommand.mutate(input)}
        />
      )}
      <ExtensionCommandDrawer
        command={commands.find((command) => command.id === selectedCommand?.id) ?? selectedCommand}
        onClose={() => setSelectedCommand(undefined)}
      />
      {activeExtensionTab === 'automation' ? (
        <ListingImageSyncPanel account={account} agents={managementAgents} shopNames={shopNames} />
      ) : null}
    </div>
  )
}
