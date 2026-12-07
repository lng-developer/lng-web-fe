import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'
import type {
  ExtensionCommand,
  ExtensionImportDays,
} from '@/features/portal/integrations/api/integrationApi'
import { canReadFinanceImports } from '@/features/portal/integrations/auth/integrationAccess'
import type { FinanceImportSourceType } from '@/features/portal/integrations/hooks/useFinanceImports'
import { canUseScopedPermission } from '@/shared/auth/permissions'

const financeCommandSources: Partial<Record<ExtensionCommand['type'], FinanceImportSourceType>> = {
  IMPORT_ADS_SPEND: 'ADS',
  IMPORT_TRANSACTIONS: 'TRANSACTIONS',
  IMPORT_SETTLEMENTS: 'SETTLEMENTS',
}

const emptyCommands: ExtensionCommand[] = []

export const useExtensionLogsPage = () => {
  const { t } = useTranslation()
  const {
    account,
    canWrite,
    commands,
    extensionCommands,
    shopNames,
    shopPlatforms,
    onlineManagementAgents,
    extensionManagementAgents,
    createCommand,
    selectedCommand,
    setSelectedCommand,
    failedCommandsCount,
  } = useExtensionHub()

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  const currentCommand = selectedCommand
    ? (commands.find((command) => command.id === selectedCommand.id) ?? selectedCommand)
    : undefined
  const financeSource = currentCommand && financeCommandSources[currentCommand.type]
  const importJobId =
    !financeSource &&
    currentCommand?.importJobId &&
    ['ORDERS:READ', 'ORDERS:WRITE'].some((permission) =>
      canUseScopedPermission(account, permission, {
        scopeType: 'shop',
        scopeId: currentCommand.shopId,
      }),
    )
      ? currentCommand.importJobId
      : undefined
  const onCloseDetails = () => setSelectedCommand(undefined)

  const agentLabelById = useMemo(() => {
    return new Map(onlineManagementAgents.map((a) => [a.id, a.label || a.clientId]))
  }, [onlineManagementAgents])

  const extensionContext =
    importJobId && currentCommand
      ? {
          commandId: currentCommand.id,
          shop: shopNames.get(currentCommand.shopId) || currentCommand.shopId,
          client: agentLabelById.get(currentCommand.agentId) || currentCommand.agentId,
        }
      : undefined

  const filteredCommands = useMemo(() => {
    return commands.filter((cmd) => {
      if (!agentLabelById.has(cmd.agentId)) return false

      const platform = (cmd.provider || shopPlatforms.get(cmd.shopId) || 'AMAZON').toUpperCase()
      if (platformFilter !== 'ALL' && platform !== platformFilter) {
        return false
      }
      if (statusFilter !== 'ALL' && cmd.status !== statusFilter) {
        return false
      }
      if (typeFilter !== 'ALL' && cmd.type !== typeFilter) {
        return false
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const shopName = shopNames.get(cmd.shopId)?.toLowerCase() ?? ''
        const agentName = (agentLabelById.get(cmd.agentId) ?? '').toLowerCase()
        const cmdId = (cmd.id ?? '').toLowerCase()
        return cmdId.includes(query) || shopName.includes(query) || agentName.includes(query)
      }
      return true
    })
  }, [
    commands,
    platformFilter,
    statusFilter,
    typeFilter,
    searchQuery,
    shopPlatforms,
    shopNames,
    agentLabelById,
  ])
  const displayedCommands = useDeferredValue(filteredCommands, emptyCommands)

  const runningCount = useMemo(
    () => commands.filter((c) => c.status === 'RUNNING' || c.status === 'CLAIMED').length,
    [commands],
  )
  const succeededCount = useMemo(
    () => commands.filter((c) => c.status === 'SUCCEEDED').length,
    [commands],
  )
  const queuedCount = useMemo(
    () => commands.filter((c) => c.status === 'QUEUED').length,
    [commands],
  )

  const onRefresh = () => {
    void extensionCommands.refetch()
    void extensionManagementAgents.refetch()
  }

  const onRetry = (command: ExtensionCommand) => {
    createCommand.mutate({
      agentId: command.agentId,
      type: command.type,
      numDays: command.numDays as ExtensionImportDays | undefined,
      maxOrders: command.maxOrders ?? undefined,
    })
  }

  const financeDetails =
    currentCommand && financeSource && account && canReadFinanceImports(account)
      ? { account, command: currentCommand, sourceType: financeSource }
      : undefined

  return [
    {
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
      totalCommands: commands.length,
      runningCount,
      inProgressCount: runningCount + queuedCount,
      succeededCount,
      failedCommandsCount,
      isRefreshing: extensionCommands.isFetching || extensionManagementAgents.isFetching,
      isLoading:
        extensionCommands.isLoading ||
        extensionManagementAgents.isLoading ||
        displayedCommands !== filteredCommands,
      isRetrying: createCommand.isPending,
    },
    {
      t,
      onPlatformChange: setPlatformFilter,
      onStatusChange: setStatusFilter,
      onTypeChange: setTypeFilter,
      onSearchChange: setSearchQuery,
      onRefresh,
      onViewDetails: setSelectedCommand,
      onCloseDetails,
      onRetry: canWrite ? onRetry : undefined,
    },
  ] as const
}
