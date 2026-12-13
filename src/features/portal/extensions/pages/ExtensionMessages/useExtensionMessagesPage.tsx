import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionWorkers } from '@/features/portal/extensions/hooks/useExtensionWorkers'

import type { StoreMessageStatus } from './components/ExtensionMessagesTable/useExtensionMessagesTable'

export const useExtensionMessagesPage = () => {
  const { t } = useTranslation()
  const {
    activeShopsQuery,
    extensionManagementAgents,
    shops,
    onlineManagementAgents,
    workersLoading,
    workersError,
    refreshWorkers,
  } = useExtensionWorkers()

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')

  const messageRows: StoreMessageStatus[] = useMemo(() => {
    return shops.flatMap((shop) => {
      const agent = onlineManagementAgents.find((a) => a.shopId === shop.id)
      if (!agent) return []

      const platform = (shop.salesChannelCode || agent.provider || 'AMAZON').toUpperCase()
      const directUrl =
        platform === 'ETSY'
          ? 'https://www.etsy.com/your/shops/me/messages'
          : 'https://sellercentral.amazon.com/messaging/reviews'
      return [
        {
          shopId: shop.id,
          shopName: shop.name,
          platform,
          agentName: agent.label || agent.clientId,
          directUrl,
        },
      ]
    })
  }, [shops, onlineManagementAgents])

  const filteredRows = useMemo(() => {
    if (platformFilter === 'ALL') return messageRows
    return messageRows.filter((row) => row.platform === platformFilter)
  }, [messageRows, platformFilter])

  return [
    {
      refreshQueries: [activeShopsQuery, extensionManagementAgents],
      workersLoading,
      workersError,
      platformFilter,
      filteredRows,
      monitoredShopsCount: shops.length,
      onlineAgentsCount: messageRows.length,
    },
    {
      t,
      refreshWorkers,
      onPlatformChange: setPlatformFilter,
    },
  ] as const
}
