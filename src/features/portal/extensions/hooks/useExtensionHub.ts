import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Form } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import type { ExtensionTokenInput } from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { extensionKeys } from '@/features/portal/extensions/api/extensionKeys'
import { useExtensionMutations } from '@/features/portal/extensions/hooks/useExtensionMutations'
import {
  listExtensionAgents,
  listExtensionFinanceSchedules,
  listExtensionOrderSchedules,
  listExtensionTrackingSchedules,
} from '@/features/portal/integrations/api/integrationApi'
import {
  canWriteFinanceForShop,
  canWriteOrdersForShop,
  canWriteOrdersSomewhere,
} from '@/features/portal/integrations/auth/integrationAccess'

import { useExtensionWorkers } from './useExtensionWorkers'

export function useExtensionHub({ loadSchedules = false } = {}) {
  const can = useActionAccess()
  const workers = useExtensionWorkers()
  const { account, shops, canReadOrders, canReadFinance, canReadCommands, onlineManagementAgents } =
    workers
  const [tokenForm] = Form.useForm<ExtensionTokenInput>()
  const [createdToken, setCreatedToken] = useState<string>()

  const canWrite = canWriteOrdersSomewhere(account)
  const canWriteFinance = account?.permissions?.includes('FINANCE:WRITE') ?? false
  const setupShopOptions = useMemo(
    () =>
      shops
        .filter((shop) =>
          can(
            'EXTENSION_TOKENS:CREATE',
            canWriteOrdersForShop(account, shop.id) || canWriteFinanceForShop(account, shop.id),
            { scopeType: 'shop', scopeId: shop.id },
          ),
        )
        .map((shop) => ({
          label: `${shop.name} (${shop.salesChannelCode || 'AMAZON'})`,
          value: shop.id,
        })),
    [account, can, shops],
  )

  const extensionAgents = useQuery({
    queryKey: extensionKeys.agents(),
    queryFn: listExtensionAgents,
    enabled: can('EXTENSION_AGENTS:LIST', canReadCommands),
    retry: false,
    refetchInterval: 30_000,
  })

  const extensionOrderSchedules = useQuery({
    queryKey: extensionKeys.orderSchedules(),
    queryFn: listExtensionOrderSchedules,
    enabled: loadSchedules && can('ORDER_SCHEDULES:LIST', canReadOrders),
    retry: false,
  })

  const extensionTrackingSchedules = useQuery({
    queryKey: extensionKeys.trackingSchedules(),
    queryFn: listExtensionTrackingSchedules,
    enabled: loadSchedules && can('TRACKING_SCHEDULES:LIST', canReadOrders),
    retry: false,
  })

  const extensionFinanceSchedules = useQuery({
    queryKey: extensionKeys.financeSchedules(),
    queryFn: listExtensionFinanceSchedules,
    enabled: loadSchedules && can('FINANCE_SCHEDULES:LIST', canReadFinance),
    retry: false,
  })

  const mutations = useExtensionMutations({
    getAgents: () => extensionAgents.data?.items,
    onTokenCreated: setCreatedToken,
  })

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
  const activeSchedulesCount = useMemo(
    () =>
      schedules.filter((schedule) => schedule.enabled).length +
      trackingSchedules.filter((schedule) => schedule.enabled).length +
      financeSchedules.filter((schedule) => schedule.enabled).length,
    [schedules, trackingSchedules, financeSchedules],
  )

  return {
    ...workers,
    canWrite,
    canWriteFinance,
    setupShopOptions,
    tokenForm,
    createdToken,
    setCreatedToken,
    ...mutations,
    extensionAgents,
    extensionOrderSchedules,
    extensionTrackingSchedules,
    extensionFinanceSchedules,
    schedules,
    trackingSchedules,
    financeSchedules,
    onlineAgentsCount: onlineManagementAgents.length,
    activeSchedulesCount,
  }
}
