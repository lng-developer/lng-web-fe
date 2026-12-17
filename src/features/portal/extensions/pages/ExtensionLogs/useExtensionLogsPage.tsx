import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'

import { extensionKeys } from '@/features/portal/extensions/api/extensionKeys'
import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'
import {
  type ExtensionCommand,
  type ExtensionImportDays,
  listExtensionCommands,
} from '@/features/portal/integrations/api/integrationApi'
import { canReadFinanceImports } from '@/features/portal/integrations/auth/integrationAccess'
import type { FinanceImportSourceType } from '@/features/portal/integrations/hooks/useFinanceImports'
import { shouldPollExtensionCommands } from '@/features/portal/integrations/hooks/extensionCommandPolling'
import { canUseScopedPermission, useActionAccess } from '@/shared/auth/permissions'

const financeCommandSources: Partial<Record<ExtensionCommand['type'], FinanceImportSourceType>> = {
  IMPORT_ADS_SPEND: 'ADS',
  IMPORT_TRANSACTIONS: 'TRANSACTIONS',
  IMPORT_SETTLEMENTS: 'SETTLEMENTS',
}

const emptyCommands: ExtensionCommand[] = []

export const useExtensionLogsPage = () => {
  const can = useActionAccess()
  const { t } = useTranslation()
  const {
    account,
    canWrite,
    canReadCommands,
    refreshWorkers,
    workersError,
    workersLoading,
    activeShopsQuery,
    shopNames,
    shopPlatforms,
    onlineManagementAgents,
    extensionManagementAgents,
    createCommand,
  } = useExtensionHub()
  const [selectedCommand, setSelectedCommand] = useState<ExtensionCommand>()
  const [params, setParams] = useState({ page: 1, limit: 100 })
  const extensionCommands = useQuery({
    queryKey: extensionKeys.commands(params),
    queryFn: () => listExtensionCommands(params),
    enabled: canReadCommands,
    retry: false,
    refetchInterval: (query) =>
      shouldPollExtensionCommands(query.state.data?.items) ? 10_000 : false,
  })
  const commands = canReadCommands
    ? (extensionCommands.data?.items ?? emptyCommands)
    : emptyCommands
  const total = extensionCommands.data?.pagination.total
  const isError = extensionCommands.isError || workersError
  const hasData =
    canReadCommands &&
    extensionCommands.data &&
    extensionManagementAgents.data &&
    activeShopsQuery.data
  const pagination =
    total == null || !canReadCommands || (!hasData && isError)
      ? false
      : {
          current: params.page,
          pageSize: params.limit,
          total,
          onChange: (page: number, limit: number) => setParams({ page, limit }),
        }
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
    can(
      'ORDER_IMPORTS:READ_PROGRESS',
      ['ORDERS:READ', 'ORDERS:WRITE'].some((permission) =>
        canUseScopedPermission(account, permission, {
          scopeType: 'shop',
          scopeId: currentCommand.shopId,
        }),
      ),
      { scopeType: 'shop', scopeId: currentCommand.shopId },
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
        const query = searchQuery.trim().toLowerCase()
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

  const runningCount = displayedCommands.filter(
    (c) => c.status === 'RUNNING' || c.status === 'CLAIMED',
  ).length
  const succeededCount = displayedCommands.filter((c) => c.status === 'SUCCEEDED').length
  const queuedCount = displayedCommands.filter((c) => c.status === 'QUEUED').length
  const failedCommandsCount = displayedCommands.filter(
    (c) => c.status === 'FAILED' || c.status === 'PARTIAL_FAILED',
  ).length

  const onRefresh = () => {
    if (!canReadCommands) return
    void extensionCommands.refetch()
    refreshWorkers()
  }

  const onRetry = (command: ExtensionCommand) => {
    if (
      !can('EXTENSION_COMMANDS:' + command.type, canWrite, {
        scopeType: 'shop',
        scopeId: command.shopId,
      })
    )
      return
    createCommand.mutate({
      agentId: command.agentId,
      type: command.type,
      numDays: command.numDays as ExtensionImportDays | undefined,
      maxOrders: command.maxOrders ?? undefined,
    })
  }

  const financeDetails =
    currentCommand &&
    financeSource &&
    account &&
    can('FINANCE_IMPORTS:READ', canReadFinanceImports(account), {
      scopeType: 'shop',
      scopeId: currentCommand.shopId,
    })
      ? { account, command: currentCommand, sourceType: financeSource }
      : undefined

  return [
    {
      refreshQueries: [activeShopsQuery, extensionManagementAgents, extensionCommands],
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
      hasData: Boolean(hasData),
      isError,
      pagination,
      totalCommands: canReadCommands ? total : undefined,
      runningCount,
      inProgressCount: runningCount + queuedCount,
      succeededCount,
      failedCommandsCount,
      isLoading:
        workersLoading || extensionCommands.isLoading || displayedCommands !== filteredCommands,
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
      onRetry:
        canWrite ||
        commands.some((cmd) =>
          can('EXTENSION_COMMANDS:' + cmd.type, false, { scopeType: 'shop', scopeId: cmd.shopId }),
        )
          ? onRetry
          : undefined,
    },
  ] as const
}
