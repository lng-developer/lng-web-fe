import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'
import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'

export const useExtensionSchedulesPage = () => {
  const { t } = useTranslation()
  const {
    account,
    canWrite,
    canWriteFinance,
    onlineManagementAgents,
    extensionManagementAgents,
    extensionOrderSchedules,
    extensionTrackingSchedules,
    extensionFinanceSchedules,
    schedules,
    trackingSchedules,
    financeSchedules,
    shopNames,
    shopPlatforms,
    saveOrderSchedule,
    saveTrackingSchedule,
    saveFinanceSchedule,
    requestTrackingScheduleNow,
    createCommand,
    activeSchedulesCount,
  } = useExtensionHub({ loadSchedules: true })

  const [platformFilter, setPlatformFilter] = useState<ExtensionPlatformFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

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
        return clientLabel.includes(query) || shopName.includes(query)
      }
      return true
    })
  }, [onlineManagementAgents, platformFilter, searchQuery, shopPlatforms, shopNames])

  const orderSchedulesCount = useMemo(() => schedules.filter((s) => s.enabled).length, [schedules])
  const financeSchedulesCount = useMemo(
    () => financeSchedules.filter((s) => s.enabled).length,
    [financeSchedules],
  )

  const isLoading =
    extensionManagementAgents.isLoading ||
    extensionOrderSchedules.isLoading ||
    extensionFinanceSchedules.isLoading

  const onRefresh = () => {
    void extensionOrderSchedules.refetch()
    void extensionTrackingSchedules.refetch()
    void extensionFinanceSchedules.refetch()
    void extensionManagementAgents.refetch()
  }

  return [
    {
      account,
      canWrite,
      canWriteFinance,
      filteredAgents,
      schedules,
      trackingSchedules,
      financeSchedules,
      shopNames,
      platformFilter,
      searchQuery,
      activeSchedulesCount,
      orderSchedulesCount,
      financeSchedulesCount,
      isLoading,
      isSavingSchedule: saveOrderSchedule.isPending,
      isSavingTrackingSchedule: saveTrackingSchedule.isPending,
      isSavingFinanceSchedule: saveFinanceSchedule.isPending,
      isCreatingCommand: createCommand.isPending,
    },
    {
      t,
      onPlatformChange: setPlatformFilter,
      onSearchChange: setSearchQuery,
      onRefresh,
      onSaveSchedule: saveOrderSchedule.mutate,
      onSaveTrackingSchedule: saveTrackingSchedule.mutate,
      onRequestTrackingScheduleNow: requestTrackingScheduleNow.mutate,
      onSaveFinanceSchedule: saveFinanceSchedule.mutate,
      onCreateCommand: createCommand.mutate,
    },
  ] as const
}
