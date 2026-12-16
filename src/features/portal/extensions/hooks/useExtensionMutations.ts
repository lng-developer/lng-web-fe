import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import dayjs from 'dayjs'

import {
  createExtensionToken,
  type ExtensionTokenInput,
  revokeExtensionToken,
} from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { extensionKeys } from '@/features/portal/extensions/api/extensionKeys'
import {
  createExtensionCommand,
  type ExtensionAgent,
  type ExtensionFinanceScheduleSource,
  type ExtensionScheduleType,
  requestExtensionFinanceScheduleNow,
  requestExtensionTrackingScheduleNow,
  upsertExtensionFinanceSchedule,
  upsertExtensionOrderSchedule,
  upsertExtensionTrackingSchedule,
} from '@/features/portal/integrations/api/integrationApi'
import type { CreateExtensionCommandInput } from '@/features/portal/integrations/components/extensionHelpers'
import { useFeedbackToast } from '@/shared/ui'

interface UseExtensionMutationsOptions {
  readonly getAgents: () => ExtensionAgent[] | undefined
  readonly onTokenCreated: (token: string) => void
}

export function useExtensionMutations({ getAgents, onTokenCreated }: UseExtensionMutationsOptions) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()

  const createToken = useMutation({
    mutationFn: (input: ExtensionTokenInput) =>
      createExtensionToken({ ...input, expiresAt: input.expiresAt || null }),
    onSuccess: (result) => {
      onTokenCreated(result.token)
    },
    onError: (error) => {
      showFeedbackToast('error', error instanceof Error ? error.message : 'Token creation failed.')
    },
  })

  const revokeToken = useMutation({
    mutationFn: revokeExtensionToken,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: extensionKeys.agents() }),
        queryClient.invalidateQueries({ queryKey: extensionKeys.managementAgents() }),
      ])
      showFeedbackToast('success', 'Extension token revoked.')
    },
    onError: (error) => {
      showFeedbackToast('error', error instanceof Error ? error.message : 'Revoke failed.')
    },
  })

  const createCommand = useMutation({
    onError: (error) =>
      showFeedbackToast('error', error instanceof Error ? error.message : 'Command failed'),
    mutationFn: ({
      agentId,
      type,
      numDays,
      maxOrders,
      dateFrom,
      dateTo,
    }: CreateExtensionCommandInput) => {
      const agent = getAgents()?.find((item) => item.id === agentId)
      if (!agent) throw new Error('Extension agent is unavailable')
      if (
        type === 'IMPORT_ADS_SPEND' &&
        (!dateFrom || !dateTo || dayjs(dateTo).diff(dayjs(dateFrom), 'day') > 119)
      ) {
        throw new Error('Choose an Ads date range of up to 120 days')
      }
      return createExtensionCommand({
        type,
        shopId: agent.shopId,
        agentId,
        ...(maxOrders !== undefined ? { maxOrders } : {}),
        ...(numDays ? { numDays } : {}),
        ...(dateFrom ? { dateFrom: dayjs(dateFrom).format('YYYY-MM-DD') } : {}),
        ...(dateTo ? { dateTo: dayjs(dateTo).format('YYYY-MM-DD') } : {}),
      })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: extensionKeys.commands() })
      showFeedbackToast(
        'success',
        t('portal.integrations.extension.commandQueued', {
          defaultValue: 'Import command queued.',
        }),
      )
    },
  })

  const saveOrderSchedule = useMutation({
    mutationFn: ({
      agentId,
      enabled,
      scheduleType,
      intervalMinutes,
      fixedTimes,
      timezone,
    }: {
      agentId: string
      enabled: boolean
      scheduleType?: ExtensionScheduleType
      intervalMinutes?: 60 | 120 | 180 | 240
      fixedTimes?: string[]
      timezone?: string
    }) =>
      upsertExtensionOrderSchedule(agentId, {
        enabled,
        scheduleType,
        intervalMinutes,
        fixedTimes,
        timezone,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: extensionKeys.orderSchedules() })
      showFeedbackToast('success', 'Order schedule saved.')
    },
    onError: (error) => {
      showFeedbackToast(
        'error',
        error instanceof Error ? error.message : 'Failed to save order schedule.',
      )
    },
  })

  const saveFinanceSchedule = useMutation({
    mutationFn: ({
      agentId,
      source,
      enabled,
      scheduleType,
      intervalMinutes,
      fixedTimes,
      timezone,
    }: {
      agentId: string
      source: ExtensionFinanceScheduleSource
      enabled: boolean
      scheduleType?: ExtensionScheduleType
      intervalMinutes?: number
      fixedTimes?: string[]
      timezone?: string
    }) =>
      upsertExtensionFinanceSchedule(agentId, source, {
        enabled,
        scheduleType,
        intervalMinutes,
        fixedTimes,
        timezone,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: extensionKeys.financeSchedules() })
      showFeedbackToast('success', 'Finance schedule saved.')
    },
    onError: (error) => {
      showFeedbackToast(
        'error',
        error instanceof Error ? error.message : 'Failed to save finance schedule.',
      )
    },
  })

  const requestFinanceScheduleNow = useMutation({
    mutationFn: ({
      agentId,
      source,
    }: {
      agentId: string
      source: ExtensionFinanceScheduleSource
    }) => requestExtensionFinanceScheduleNow(agentId, source),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: extensionKeys.financeSchedules() }),
        queryClient.invalidateQueries({ queryKey: extensionKeys.commands() }),
      ])
      showFeedbackToast('success', 'Finance import requested.')
    },
    onError: (error) => {
      showFeedbackToast(
        'error',
        error instanceof Error ? error.message : 'Finance import request failed.',
      )
    },
  })

  const saveTrackingSchedule = useMutation({
    mutationFn: ({
      agentId,
      enabled,
      scheduleType,
      intervalMinutes,
      fixedTimes,
      timezone,
    }: {
      agentId: string
      enabled: boolean
      scheduleType?: ExtensionScheduleType
      intervalMinutes?: number
      fixedTimes?: string[]
      timezone?: string
    }) =>
      upsertExtensionTrackingSchedule(agentId, {
        enabled,
        scheduleType,
        intervalMinutes,
        fixedTimes,
        timezone,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: extensionKeys.trackingSchedules() })
      showFeedbackToast('success', 'Tracking schedule saved.')
    },
    onError: (error) => {
      showFeedbackToast(
        'error',
        error instanceof Error ? error.message : 'Failed to save tracking schedule.',
      )
    },
  })

  const requestTrackingScheduleNow = useMutation({
    mutationFn: (agentId: string) => requestExtensionTrackingScheduleNow(agentId),
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: extensionKeys.trackingSchedules() }),
        queryClient.invalidateQueries({ queryKey: extensionKeys.commands() }),
      ])
      showFeedbackToast('success', data.message || 'Tracking upload requested.')
    },
    onError: (error) => {
      showFeedbackToast(
        'error',
        error instanceof Error ? error.message : 'Tracking upload request failed.',
      )
    },
  })

  return {
    createToken,
    revokeToken,
    createCommand,
    saveOrderSchedule,
    saveFinanceSchedule,
    requestFinanceScheduleNow,
    saveTrackingSchedule,
    requestTrackingScheduleNow,
  }
}
