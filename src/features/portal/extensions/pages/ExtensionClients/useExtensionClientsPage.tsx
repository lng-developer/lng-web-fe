import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'

export const useExtensionClientsPage = () => {
  const { t } = useTranslation()
  const {
    canWrite,
    managementAgents,
    onlineManagementAgents,
    extensionManagementAgents,
    activeShopsQuery,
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
    createCommand,
    onlineAgentsCount,
  } = useExtensionHub()

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [tokenModalOpen, setTokenModalOpen] = useState(false)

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

  const onPing = (agentId: string) => {
    createCommand.mutate({ agentId, type: 'TEST_CONNECTION' })
  }

  const onSyncNow = (agentId: string) => {
    createCommand.mutate({ agentId, type: 'IMPORT_NEW_ORDERS', numDays: 1 })
  }

  return [
    {
      refreshQueries: [activeShopsQuery, extensionManagementAgents],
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
      totalAgentsCount: managementAgents.length,
      onlineAgentsCount,
      amazonAgentsCount,
      etsyAgentsCount,
      isLoading: workersLoading,
      workersError,
      isCommandPending: createCommand.isPending,
      isRevokePending: revokeToken.isPending,
      isCreatingToken: createToken.isPending,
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
    },
  ] as const
}
