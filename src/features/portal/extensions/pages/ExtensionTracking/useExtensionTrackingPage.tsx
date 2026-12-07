import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'
import { canWriteOrdersForShop } from '@/features/portal/integrations/auth/integrationAccess'

import type { ShopTrackingStatus } from './components/ExtensionTrackingTable/useExtensionTrackingTable'

export const useExtensionTrackingPage = () => {
  const { t } = useTranslation()
  const { account, shops, onlineManagementAgents } = useExtensionHub()

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')
  const [previewShopId, setPreviewShopId] = useState<string>()
  const [previewAgentId, setPreviewAgentId] = useState<string>()
  const [previewMode, setPreviewMode] = useState<'AMAZON' | 'ETSY'>('AMAZON')

  const trackingRows: ShopTrackingStatus[] = useMemo(() => {
    return shops.flatMap((shop) => {
      const agent = onlineManagementAgents.find((a) => a.shopId === shop.id)

      const platform = (shop.salesChannelCode || agent?.provider || 'AMAZON').toUpperCase()
      return [
        {
          shopId: shop.id,
          shopName: shop.name,
          platform,
          agentName: agent?.label || agent?.clientId || '',
          agentId: agent?.id,
        },
      ]
    })
  }, [shops, onlineManagementAgents])

  const filteredRows = useMemo(() => {
    if (platformFilter === 'ALL') return trackingRows
    return trackingRows.filter((row) => row.platform === platformFilter)
  }, [trackingRows, platformFilter])

  const onPreview = (row: ShopTrackingStatus) => {
    setPreviewShopId(row.shopId)
    setPreviewAgentId(row.agentId)
    setPreviewMode(row.platform === 'ETSY' ? 'ETSY' : 'AMAZON')
  }

  const onClosePreview = () => {
    setPreviewShopId(undefined)
    setPreviewAgentId(undefined)
  }

  return [
    {
      platformFilter,
      filteredRows,
      monitoredShopsCount: shops.length,
      onlineSyncBotsCount: trackingRows.filter((row) => row.agentId).length,
      onlineManagementAgents,
      previewShopId,
      previewAgentId,
      previewMode,
      canSubmitPreview: previewShopId ? canWriteOrdersForShop(account, previewShopId) : false,
    },
    {
      t,
      onPlatformChange: setPlatformFilter,
      onPreview,
      onClosePreview,
    },
  ] as const
}
