import { useMemo } from 'react'
import { useRouteLoaderData } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import { extensionKeys } from '@/features/portal/extensions/api/extensionKeys'
import { listExtensionManagementAgents } from '@/features/portal/integrations/api/integrationApi'
import { canReadListingImages } from '@/features/portal/integrations/auth/integrationAccess'
import { useActiveShops } from '@/features/portal/shops/api/useActiveShops'
import {
  canUseScopedPermission,
  hasScopedPermission,
  useActionAccess,
} from '@/shared/auth/permissions'

export function useExtensionWorkers() {
  const account = useRouteLoaderData('workspace') as CurrentAccount
  const hasShopPermission = (permission: string) =>
    canUseScopedPermission(account, permission) || hasScopedPermission(account, permission, 'shop')
  const canReadOrders = ['ORDERS:READ', 'ORDERS:WRITE'].some(hasShopPermission)
  const canReadFinance = ['FINANCE:READ', 'FINANCE:WRITE'].some(hasShopPermission)
  const can = useActionAccess()
  const canReadCommands = can('EXTENSION_COMMANDS:LIST', canReadOrders || canReadFinance)

  const activeShopsQuery = useActiveShops()

  const { data: shopsData } = activeShopsQuery
  const shops = useMemo(() => shopsData?.items ?? [], [shopsData?.items])
  const shopNames = useMemo(() => new Map(shops.map((shop) => [shop.id, shop.name])), [shops])
  const shopPlatforms = useMemo(
    () => new Map(shops.map((shop) => [shop.id, shop.salesChannelCode])),
    [shops],
  )

  const extensionManagementAgents = useQuery({
    queryKey: extensionKeys.managementAgents(),
    queryFn: listExtensionManagementAgents,
    enabled: can(
      'EXTENSION_AGENTS:READ_MANAGEMENT',
      canReadCommands || canReadListingImages(account),
    ),
    retry: false,
    refetchInterval: 30_000,
  })

  const managementAgents = useMemo(
    () => extensionManagementAgents.data?.items ?? [],
    [extensionManagementAgents.data?.items],
  )
  const onlineManagementAgents = useMemo(
    () => managementAgents.filter((agent) => agent.status === 'ONLINE'),
    [managementAgents],
  )

  const refreshWorkers = () => {
    if (activeShopsQuery.isError) void activeShopsQuery.refetch()
    if (extensionManagementAgents.isEnabled) void extensionManagementAgents.refetch()
  }

  return {
    workersLoading: activeShopsQuery.isLoading || extensionManagementAgents.isLoading,
    workersError: activeShopsQuery.isError || extensionManagementAgents.isError,
    refreshWorkers,
    account,
    canReadOrders,
    canReadFinance,
    canReadCommands,
    activeShopsQuery,
    shops,
    shopNames,
    shopPlatforms,
    extensionManagementAgents,
    managementAgents,
    onlineManagementAgents,
  }
}
