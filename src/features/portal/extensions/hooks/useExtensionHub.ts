import { useMemo, useState } from 'react'
import { useRouteLoaderData } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Form } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { ExtensionTokenInput } from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { extensionKeys } from '@/features/portal/extensions/api/extensionKeys'
import { useExtensionMutations } from '@/features/portal/extensions/hooks/useExtensionMutations'
import {
  type ExtensionCommand,
  listExtensionAgents,
  listExtensionCommands,
  listExtensionFinanceSchedules,
  listExtensionManagementAgents,
  listExtensionOrderSchedules,
  listExtensionTrackingSchedules,
} from '@/features/portal/integrations/api/integrationApi'
import { listAllActiveShops } from '@/features/portal/integrations/api/loadActiveShops'
import {
  canReadListingImages,
  canWriteFinanceForShop,
  canWriteOrdersForShop,
  canWriteOrdersSomewhere,
} from '@/features/portal/integrations/auth/integrationAccess'
import { shouldPollExtensionCommands } from '@/features/portal/integrations/hooks/extensionCommandPolling'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import { canUseScopedPermission, hasScopedPermission } from '@/shared/auth/permissions'

export function useExtensionHub({ trackingOnly = false } = {}) {
  const account = useRouteLoaderData('workspace') as CurrentAccount

  const [tokenForm] = Form.useForm<ExtensionTokenInput>()
  const [createdToken, setCreatedToken] = useState<string>()
  const [selectedCommand, setSelectedCommand] = useState<ExtensionCommand>()

  const canWrite = canWriteOrdersSomewhere(account)
  const canWriteFinance = account?.permissions?.includes('FINANCE:WRITE') ?? false
  const hasShopPermission = (permission: string) =>
    canUseScopedPermission(account, permission) || hasScopedPermission(account, permission, 'shop')
  const canReadOrders = ['ORDERS:READ', 'ORDERS:WRITE'].some(hasShopPermission)
  const canReadFinance = ['FINANCE:READ', 'FINANCE:WRITE'].some(hasShopPermission)
  const canReadCommands = canReadOrders || canReadFinance

  const activeShopsQuery = useQuery({
    queryKey: shopKeys.list({ page: 1, limit: 100, status: 'ACTIVE' }),
    queryFn: listAllActiveShops,
    staleTime: 5 * 60 * 1000,
  })

  const { data: shopsData, isLoading: isShopsLoading } = activeShopsQuery
  const shops = useMemo(() => shopsData?.items ?? [], [shopsData?.items])
  const shopNames = useMemo(() => new Map(shops.map((shop) => [shop.id, shop.name])), [shops])
  const shopPlatforms = useMemo(
    () => new Map(shops.map((shop) => [shop.id, shop.salesChannelCode])),
    [shops],
  )

  const writableShops = useMemo(
    () => shops.filter((shop) => canWriteOrdersForShop(account, shop.id)),
    [account, shops],
  )

  const setupShopOptions = useMemo(
    () =>
      shops
        .filter(
          (shop) =>
            canWriteOrdersForShop(account, shop.id) || canWriteFinanceForShop(account, shop.id),
        )
        .map((shop) => ({
          label: `${shop.name} (${shop.salesChannelCode || 'AMAZON'})`,
          value: shop.id,
        })),
    [account, shops],
  )

  const extensionAgents = useQuery({
    queryKey: extensionKeys.agents(),
    queryFn: listExtensionAgents,
    enabled: !trackingOnly && canReadCommands,
    retry: false,
    refetchInterval: 30_000,
  })

  const extensionManagementAgents = useQuery({
    queryKey: extensionKeys.managementAgents(),
    queryFn: listExtensionManagementAgents,
    enabled: canReadCommands || canReadListingImages(account),
    retry: false,
    refetchInterval: 30_000,
  })

  const extensionCommands = useQuery({
    queryKey: extensionKeys.commands(),
    queryFn: () => listExtensionCommands({ page: 1, limit: 100 }),
    enabled: !trackingOnly && canReadCommands,
    retry: false,
    refetchInterval: (query) =>
      shouldPollExtensionCommands(query.state.data?.items) ? 10_000 : false,
  })

  const extensionOrderSchedules = useQuery({
    queryKey: extensionKeys.orderSchedules(),
    queryFn: listExtensionOrderSchedules,
    enabled: !trackingOnly && canReadOrders,
    retry: false,
  })

  const extensionTrackingSchedules = useQuery({
    queryKey: extensionKeys.trackingSchedules(),
    queryFn: listExtensionTrackingSchedules,
    enabled: !trackingOnly && canReadOrders,
    retry: false,
  })

  const extensionFinanceSchedules = useQuery({
    queryKey: extensionKeys.financeSchedules(),
    queryFn: listExtensionFinanceSchedules,
    enabled: !trackingOnly && canReadFinance,
    retry: false,
  })

  const mutations = useExtensionMutations({
    getAgents: () => extensionAgents.data?.items,
    onTokenCreated: setCreatedToken,
  })

  const managementAgents = useMemo(
    () => extensionManagementAgents.data?.items ?? [],
    [extensionManagementAgents.data?.items],
  )
  const schedules = useMemo(
    () => extensionOrderSchedules.data?.items ?? [],
    [extensionOrderSchedules.data?.items],
  )
  const trackingSchedules = useMemo(
    () => extensionTrackingSchedules.data?.items ?? [],
    [extensionTrackingSchedules.data?.items],
  )
  const financeSchedules = useMemo(
    () => extensionFinanceSchedules.data?.items ?? [],
    [extensionFinanceSchedules.data?.items],
  )
  const commands = useMemo(
    () => extensionCommands.data?.items ?? [],
    [extensionCommands.data?.items],
  )

  const onlineManagementAgents = useMemo(
    () => managementAgents.filter((agent) => agent.status === 'ONLINE'),
    [managementAgents],
  )
  const activeSchedulesCount = useMemo(
    () =>
      schedules.filter((schedule) => schedule.enabled).length +
      trackingSchedules.filter((schedule) => schedule.enabled).length +
      financeSchedules.filter((schedule) => schedule.enabled).length,
    [schedules, trackingSchedules, financeSchedules],
  )
  const failedCommandsCount = useMemo(
    () => commands.filter((command) => command.status === 'FAILED').length,
    [commands],
  )

  return {
    account,
    canWrite,
    canWriteFinance,
    shops,
    activeShopsQuery,
    isShopsLoading,
    shopNames,
    shopPlatforms,
    setupShopOptions,
    writableShops,
    tokenForm,
    createdToken,
    setCreatedToken,
    selectedCommand,
    setSelectedCommand,
    ...mutations,
    extensionAgents,
    extensionManagementAgents,
    extensionCommands,
    extensionOrderSchedules,
    extensionTrackingSchedules,
    extensionFinanceSchedules,
    managementAgents,
    onlineManagementAgents,
    schedules,
    trackingSchedules,
    financeSchedules,
    commands,
    onlineAgentsCount: onlineManagementAgents.length,
    activeSchedulesCount,
    failedCommandsCount,
  }
}
