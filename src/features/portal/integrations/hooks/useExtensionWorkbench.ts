import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form } from 'antd'
import dayjs from 'dayjs'

import { useActionAccess } from '@/shared/auth/permissions'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { ExtensionTokenInput } from '@/features/auth/extension-tokens/api/extensionTokensApi'
import {
  createExtensionToken,
  revokeExtensionToken,
} from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { useFeedbackToast } from '@/shared/ui'

import {
  createExtensionCommand,
  listExtensionAgents,
  listExtensionCommands,
  listExtensionFinanceSchedules,
  listExtensionManagementAgents,
  listExtensionOrderSchedules,
  requestExtensionFinanceScheduleNow,
  upsertExtensionFinanceSchedule,
  upsertExtensionOrderSchedule,
  type ExtensionFinanceScheduleSource,
  type ExtensionScheduleType,
} from '../api/integrationApi'
import { integrationKeys } from '../api/integrationKeys'
import type { CreateExtensionCommandInput } from '../components/extensionHelpers'
import { shouldPollExtensionCommands } from './extensionCommandPolling'
import { canReadListingImages } from '../auth/integrationAccess'

export interface UseExtensionWorkbenchParams {
  readonly account: CurrentAccount
  readonly canWrite: boolean
  readonly canWriteFinance: boolean
}

export function useExtensionWorkbench({
  account,
  canWrite,
  canWriteFinance,
}: UseExtensionWorkbenchParams) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()

  const [tokenForm] = Form.useForm<ExtensionTokenInput>()
  const [createdToken, setCreatedToken] = useState<string>()
  const can = useActionAccess()
  const canUseExtension = canWrite || canWriteFinance

  const extensionAgents = useQuery({
    queryKey: integrationKeys.extensionAgents(),
    queryFn: listExtensionAgents,
    enabled: can('EXTENSION_AGENTS:LIST', canUseExtension),
    retry: false,
    refetchInterval: 30_000,
  })

  const extensionManagementAgents = useQuery({
    queryKey: integrationKeys.extensionManagementAgents(),
    queryFn: listExtensionManagementAgents,
    enabled: can(
      'EXTENSION_AGENTS:READ_MANAGEMENT',
      canUseExtension || canReadListingImages(account),
    ),
    retry: false,
    refetchInterval: 30_000,
  })

  const extensionCommands = useQuery({
    queryKey: integrationKeys.extensionCommands(),
    queryFn: () => listExtensionCommands({ page: 1, limit: 50 }),
    enabled: can('EXTENSION_COMMANDS:LIST', canUseExtension),
    retry: false,
    refetchInterval: (query) =>
      shouldPollExtensionCommands(query.state.data?.items) ? 10_000 : false,
  })

  const extensionOrderSchedules = useQuery({
    queryKey: integrationKeys.extensionOrderSchedules(),
    queryFn: listExtensionOrderSchedules,
    enabled: can('ORDER_SCHEDULES:LIST', canWrite),
    retry: false,
  })

  const extensionFinanceSchedules = useQuery({
    queryKey: integrationKeys.extensionFinanceSchedules(),
    queryFn: listExtensionFinanceSchedules,
    enabled: can('FINANCE_SCHEDULES:LIST', canUseExtension),
    retry: false,
  })

  const createToken = useMutation({
    mutationFn: (input: ExtensionTokenInput) =>
      createExtensionToken({ ...input, expiresAt: input.expiresAt || null }),
    onSuccess: (result) => {
      setCreatedToken(result.token)
    },
  })

  const createCommand = useMutation({
    onError: (error) => showFeedbackToast('error', error.message),
    mutationFn: ({
      agentId,
      type,
      numDays,
      maxOrders,
      dateFrom,
      dateTo,
    }: CreateExtensionCommandInput) => {
      const agent = extensionAgents.data?.items.find((item) => item.id === agentId)
      if (!agent) throw new Error('Extension agent is unavailable')
      if (
        type === 'IMPORT_ADS_SPEND' &&
        (!dateFrom || !dateTo || dayjs(dateTo).diff(dayjs(dateFrom), 'day') > 119)
      )
        throw new Error('Choose an Ads date range of up to 120 days')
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
      await queryClient.invalidateQueries({ queryKey: integrationKeys.extensionCommands() })
      showFeedbackToast(
        'success',
        t('portal.integrations.extension.commandQueued', {
          defaultValue: 'Import command queued.',
        }),
      )
    },
  })

  const revokeToken = useMutation({
    mutationFn: revokeExtensionToken,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: integrationKeys.extensionAgents() }),
        queryClient.invalidateQueries({ queryKey: integrationKeys.extensionManagementAgents() }),
      ])
      showFeedbackToast('success', 'Extension token revoked.')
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
      await queryClient.invalidateQueries({ queryKey: integrationKeys.extensionOrderSchedules() })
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
      await queryClient.invalidateQueries({ queryKey: integrationKeys.extensionFinanceSchedules() })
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
        queryClient.invalidateQueries({ queryKey: integrationKeys.extensionFinanceSchedules() }),
        queryClient.invalidateQueries({ queryKey: integrationKeys.extensionCommands() }),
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

  return {
    tokenForm,
    createdToken,
    setCreatedToken,
    createToken,
    extensionAgents,
    extensionManagementAgents,
    extensionCommands,
    extensionOrderSchedules,
    extensionFinanceSchedules,
    createCommand,
    revokeToken,
    saveOrderSchedule,
    saveFinanceSchedule,
    requestFinanceScheduleNow,
  }
}
