import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionWorkers } from '@/features/portal/extensions/hooks/useExtensionWorkers'
import { canWriteOrdersForShop } from '@/features/portal/integrations/auth/integrationAccess'
import { canUseScopedPermission, useActionAccess } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'

import type { ShopTrackingStatus } from './components/ExtensionTrackingTable/useExtensionTrackingTable'

type WorkerStatus = 'ONLINE' | 'OFFLINE'

export const useExtensionTrackingPage = () => {
  const { t } = useTranslation()
  const {
    account,
    shops,
    activeShopsQuery,
    refreshWorkers,
    extensionManagementAgents,
    managementAgents,
    onlineManagementAgents,
  } = useExtensionWorkers()

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')
  const [workerStatus, setWorkerStatus] = useState<WorkerStatus>()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [previewRowKey, setPreviewRowKey] = useState<string>()

  const can = useActionAccess()
  const trackingRows = useMemo(() => {
    if (!account) return []
    const result: ShopTrackingStatus[] = []

    for (const shop of shops) {
      const scope = { scopeType: 'shop', scopeId: shop.id }
      if (
        !can(
          'TRACKING_SUBMISSIONS:PREVIEW',
          canUseScopedPermission(account, 'ORDERS:READ', scope) ||
            canWriteOrdersForShop(account, shop.id),
          scope,
        )
      ) {
        continue
      }

      const agents = managementAgents.filter((agent) => agent.shopId === shop.id)
      for (const platform of ['AMAZON', 'ETSY'] as const) {
        // Amazon workers omit provider in the extension API.
        const matching = agents.filter((agent) => (agent.provider || 'AMAZON') === platform)
        if (!matching.length && shop.salesChannelCode?.toUpperCase() !== platform) continue
        const worker = matching.find((agent) => agent.status === 'ONLINE') ?? matching[0]

        result.push({
          key: `${shop.id}:${platform}`,
          shopId: shop.id,
          shopName: shop.name,
          platform,
          agentName: worker?.label || worker?.clientId,
          agentId: worker?.status === 'ONLINE' ? worker.id : undefined,
        })
      }
    }

    return result
  }, [account, can, managementAgents, shops])

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return trackingRows.filter(
      (row) =>
        (platformFilter === 'ALL' || row.platform === platformFilter) &&
        (!workerStatus || (row.agentId ? 'ONLINE' : 'OFFLINE') === workerStatus) &&
        (!term ||
          [row.shopName, row.agentName].some((value) => value?.toLowerCase().includes(term))),
    )
  }, [platformFilter, trackingRows, search, workerStatus])

  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredRows.length / pageSize)))
  const previewShop = trackingRows.find((row) => row.key === previewRowKey)
  const isLoading = activeShopsQuery.isLoading || extensionManagementAgents.isLoading
  const isError = activeShopsQuery.isError || extensionManagementAgents.isError
  const platformOptions: Array<{ value: ExtensionPlatformFilter; label: string }> = [
    { value: 'ALL', label: t('common.all') },
    { value: 'AMAZON', label: 'Amazon' },
    { value: 'ETSY', label: 'Etsy' },
  ]
  const workerStatusOptions = (['ONLINE', 'OFFLINE'] as const).map((value) => ({
    value,
    label: t(`common.connectionStatus.${value}`),
  }))

  const pagination = isError
    ? false
    : {
        current: currentPage,
        pageSize,
        total: filteredRows.length,
        onChange: (nextPage: number, nextSize: number) => {
          setPage(nextPage)
          setPageSize(nextSize)
        },
      }

  const onPlatformChange = (value: ExtensionPlatformFilter) => {
    setPlatformFilter(value)
    setPage(1)
  }
  const onWorkerStatusChange = (value?: WorkerStatus) => {
    setWorkerStatus(value)
    setPage(1)
  }
  const onSearchChange = (value: string) => {
    setSearch(value)
    setPage(1)
  }
  const onPreview = useCallback((row: ShopTrackingStatus) => setPreviewRowKey(row.key), [])

  return [
    {
      refreshQueries: [activeShopsQuery, extensionManagementAgents],
      platformFilter,
      platformOptions,
      workerStatus,
      workerStatusOptions,
      search,
      rows: filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize),
      pagination,
      fillViewport: filteredRows.length > pageSize,
      eligibleShopsCount: isError ? '—' : new Set(trackingRows.map((row) => row.shopId)).size,
      onlineShopsCount: isError
        ? '—'
        : new Set(trackingRows.filter((row) => row.agentId).map((row) => row.shopId)).size,
      isLoading,
      isError,
      workersUpdatedAt: extensionManagementAgents.dataUpdatedAt,
      onlineManagementAgents,
      previewShop,
      canEditStatus: Boolean(
        account &&
        previewShop &&
        can(
          'TRACKING_SUBMISSIONS:UPDATE_MANUAL_STATUS',
          canUseScopedPermission(account, 'SHIPMENTS:WRITE', {
            scopeType: 'shop',
            scopeId: previewShop.shopId,
          }),
          { scopeType: 'shop', scopeId: previewShop.shopId },
        ),
      ),
      canSubmitPreview: previewShop
        ? can('TRACKING_SUBMISSIONS:CREATE', canWriteOrdersForShop(account, previewShop.shopId), {
            scopeType: 'shop',
            scopeId: previewShop.shopId,
          })
        : false,
    },
    {
      t,
      onPlatformChange,
      onWorkerStatusChange,
      onSearchChange,
      onRefresh: refreshWorkers,
      onPreview,
      onClosePreview: () => setPreviewRowKey(undefined),
    },
  ] as const
}
