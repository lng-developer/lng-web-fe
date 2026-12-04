import type { TFunction } from 'i18next'
import type { ExtensionTokenEnvironment } from '@/features/auth/extension-tokens/api/extensionTokensApi'

import type {
  ExtensionCommandType,
  ExtensionImportDays,
  ExtensionManagementAgent,
} from '../api/integrationApi'

export interface CreateExtensionCommandInput {
  maxOrders?: number
  agentId: string
  type: ExtensionCommandType
  numDays?: ExtensionImportDays
  dateFrom?: string
  dateTo?: string
}

export const EXTENSION_API_BASE_URLS: Record<ExtensionTokenEnvironment, string> = {
  local: 'http://localhost:3000',
  development: 'https://ecomatrix.lngmerch.co',
  production: 'https://ecomatrix.lngmerch.co',
}

export const EXTENSION_ENVIRONMENT_TONES: Record<string, 'processing' | 'ready' | 'operational'> = {
  local: 'processing',
  development: 'ready',
  production: 'operational',
}

export const RECENT_RECONNECT_MS = 5 * 60 * 1000

const commandErrorLabels = new Map([
  ['etsy_import_needs_review', 'etsyImportNeedsReview'],
  ['cancelled by operator', 'cancelledByOperator'],
  ['canceled by operator', 'cancelledByOperator'],
  ['auth session expired', 'authSessionExpired'],
  ['amazon ads session expired', 'amazonAdsSessionExpired'],
  ['extension lease expired', 'leaseExpired'],
  ['extension task failed', 'taskFailed'],
])

export function getExtensionCommandErrorKey(message?: string | null) {
  const normalized = message
    ?.trim()
    .toLowerCase()
    .replace(/[.!]+$/, '')
  return normalized ? (commandErrorLabels.get(normalized) ?? 'seeDetails') : 'noDetails'
}

export function nextPollLabel(
  agent: Pick<ExtensionManagementAgent, 'status' | 'lastSeenAt'> | undefined,
  now: number,
  t: TFunction,
) {
  if (agent?.status !== 'ONLINE') return '-'
  const lastSeen = Date.parse(agent.lastSeenAt)
  if (!Number.isFinite(lastSeen)) return '-'
  const remaining = 60_000 - (now - lastSeen)
  if (remaining <= 0) return t('portal.integrations.extension.polling')
  return t('portal.integrations.extension.pollIn', { seconds: Math.ceil(remaining / 1000) })
}

export function isRecentlyReconnected(agent: ExtensionManagementAgent, now: number) {
  return (
    agent.status === 'ONLINE' &&
    Boolean(agent.lastReconnectedAt) &&
    now - Date.parse(agent.lastReconnectedAt!) <= RECENT_RECONNECT_MS
  )
}

export function formatScheduleSubtitle(
  schedule?: {
    enabled?: boolean
    scheduleType?: 'INTERVAL' | 'FIXED_TIMES'
    intervalMinutes?: number
    fixedTimes?: string[]
    nextRunAt?: string | null
  } | null,
  t: (key: string, options?: Record<string, unknown>) => string = (_, opts) =>
    (opts?.defaultValue as string) ?? '',
  defaultIntervalMinutes = 120,
  intervalNote?: string,
) {
  if (!schedule?.enabled) {
    return t('portal.integrations.extension.notScheduled', { defaultValue: 'Not scheduled' })
  }
  const nextDate = schedule.nextRunAt ? new Date(schedule.nextRunAt) : null
  const validNext = nextDate && !isNaN(nextDate.getTime())
  const nextPart = validNext
    ? ` · ${t('portal.integrations.extension.nextRun', {
        defaultValue: `Next: ${nextDate.toLocaleString()}`,
        time: nextDate.toLocaleString(),
      })}`
    : ''

  if (
    schedule.scheduleType === 'FIXED_TIMES' ||
    (schedule.fixedTimes && schedule.fixedTimes.length > 0)
  ) {
    const times = (schedule.fixedTimes ?? []).join(', ')
    return `${t('portal.integrations.extension.dailyAt', {
      defaultValue: `Daily at ${times} (UTC+7)`,
      times,
    })}${nextPart}`
  }

  if (intervalNote) {
    return `${intervalNote}${nextPart}`
  }

  const hours = (schedule.intervalMinutes ?? defaultIntervalMinutes) / 60
  return `${t('portal.integrations.extension.everyHours', {
    defaultValue: `Every ${hours}h`,
    hours,
  })}${nextPart}`
}
