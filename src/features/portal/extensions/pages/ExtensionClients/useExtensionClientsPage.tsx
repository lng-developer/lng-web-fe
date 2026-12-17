import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'
import type {
  ExtensionFinanceSchedule,
  ExtensionFinanceScheduleSource,
} from '@/features/portal/integrations/api/integrationApi'
import { useHasAnyPermission, useActionAccess } from '@/shared/auth/permissions'

export const useExtensionClientsPage = () => {
  const { t } = useTranslation()
  const can = useActionAccess()
  const legacySchedules = useHasAnyPermission([
    'ORDERS:READ',
    'ORDERS:WRITE',
    'FINANCE:READ',
    'FINANCE:WRITE',
  ])
  const canAccessSchedules = [
    'ORDER_SCHEDULES:LIST',
    'FINANCE_SCHEDULES:LIST',
    'TRACKING_SCHEDULES:LIST',
  ].some((code) => can(code, legacySchedules))
  const {
    account,
    canWrite,
    canWriteFinance,
    managementAgents,
    onlineManagementAgents,
    extensionManagementAgents,
    activeShopsQuery,
    extensionOrderSchedules,
    extensionTrackingSchedules,
    extensionFinanceSchedules,
    schedules,
    trackingSchedules,
    financeSchedules,
    activeSchedulesCount,
    workersLoading,
    workersError,
    refreshWorkers,
    shopNames,
    shopPlatforms,
    setupShopOptions,
    tokenForm,
    createdToken,
    setCreatedToken,
    createToken,
    revokeToken,
    saveOrderSchedule,
    saveTrackingSchedule,
    saveFinanceSchedule,
    requestTrackingScheduleNow,
    createCommand,
    onlineAgentsCount,
  } = useExtensionHub({ loadSchedules: canAccessSchedules })

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [tokenModalOpen, setTokenModalOpen] = useState(false)
  const [configuredAgentId, setConfiguredAgentId] = useState<string | null>(null)

  const filteredAgents = useMemo(() => {
    return onlineManagementAgents.filter((agent) => {
      const shopPlatform = (
        agent.provider ||
        shopPlatforms.get(agent.shopId) ||
        'AMAZON'
      ).toUpperCase()
      if (platformFilter !== 'ALL' && shopPlatform !== platformFilter) {
        return false
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const shopName = shopNames.get(agent.shopId)?.toLowerCase() ?? ''
        const clientLabel = (agent.label ?? '').toLowerCase()
        const clientId = (agent.clientId ?? '').toLowerCase()
        return clientLabel.includes(query) || clientId.includes(query) || shopName.includes(query)
      }
      return true
    })
  }, [onlineManagementAgents, platformFilter, searchQuery, shopPlatforms, shopNames])

  const amazonAgentsCount = useMemo(() => {
    return managementAgents.filter((agent) => {
      const platform = (agent.provider || shopPlatforms.get(agent.shopId) || 'AMAZON').toUpperCase()
      return platform === 'AMAZON'
    }).length
  }, [managementAgents, shopPlatforms])

  const etsyAgentsCount = useMemo(() => {
    return managementAgents.filter((agent) => {
      const platform = (agent.provider || shopPlatforms.get(agent.shopId) || 'AMAZON').toUpperCase()
      return platform === 'ETSY'
    }).length
  }, [managementAgents, shopPlatforms])

  const configuredAgent = useMemo(
    () =>
      configuredAgentId
        ? (onlineManagementAgents.find((agent) => agent.id === configuredAgentId) ?? null)
        : null,
    [configuredAgentId, onlineManagementAgents],
  )

  const configuredOrderSchedule = useMemo(
    () => (configuredAgentId ? schedules.find((s) => s.agentId === configuredAgentId) : undefined),
    [configuredAgentId, schedules],
  )

  const configuredTrackingSchedule = useMemo(
    () =>
      configuredAgentId
        ? trackingSchedules.find((s) => s.agentId === configuredAgentId)
        : undefined,
    [configuredAgentId, trackingSchedules],
  )

  const configuredFinanceSchedulesBySource = useMemo(() => {
    const map = new Map<ExtensionFinanceScheduleSource, ExtensionFinanceSchedule>()
    if (!configuredAgentId) return map
    for (const item of financeSchedules) {
      if (item.agentId === configuredAgentId) map.set(item.source, item)
    }
    return map
  }, [configuredAgentId, financeSchedules])

  const onPing = (agentId: string) => {
    createCommand.mutate({ agentId, type: 'TEST_CONNECTION' })
  }

  const onSyncNow = (agentId: string) => {
    createCommand.mutate({ agentId, type: 'IMPORT_NEW_ORDERS', numDays: 1 })
  }

  return [
    {
      refreshQueries: canAccessSchedules
        ? [
            activeShopsQuery,
            extensionManagementAgents,
            extensionOrderSchedules,
            extensionTrackingSchedules,
            extensionFinanceSchedules,
          ]
        : [activeShopsQuery, extensionManagementAgents],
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
      totalAgentsCount: managementAgents.length,
      onlineAgentsCount,
      amazonAgentsCount,
      etsyAgentsCount,
      isLoading: workersLoading,
      workersError,
      isCommandPending: createCommand.isPending,
      isRevokePending: revokeToken.isPending,
      isCreatingToken: createToken.isPending,
      isSavingSchedule: saveOrderSchedule.isPending,
      isSavingTrackingSchedule: saveTrackingSchedule.isPending,
      isSavingFinanceSchedule: saveFinanceSchedule.isPending,
    },
    {
      t,
      onPlatformChange: setPlatformFilter,
      onSearchChange: setSearchQuery,
      onOpenTokenModal: () => setTokenModalOpen(true),
      onCloseTokenModal: () => setTokenModalOpen(false),
      onClearCreatedToken: () => setCreatedToken(undefined),
      onCreateToken: createToken.mutate,
      onRevokeToken: revokeToken.mutate,
      onRefresh: refreshWorkers,
      onPing,
      onSyncNow,
      onOpenConfig: (agentId: string) => setConfiguredAgentId(agentId),
      onCloseConfig: () => setConfiguredAgentId(null),
      onSaveSchedule: saveOrderSchedule.mutate,
      onSaveTrackingSchedule: saveTrackingSchedule.mutate,
      onRequestTrackingScheduleNow: requestTrackingScheduleNow.mutate,
      onSaveFinanceSchedule: saveFinanceSchedule.mutate,
      onCreateCommand: createCommand.mutate,
    },
  ] as const
}
