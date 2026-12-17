import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ApiOutlined,
  CheckCircleOutlined,
  MessageOutlined,
  SettingOutlined,
  StopOutlined,
  SyncOutlined,
} from '@ant-design/icons'
import { Button, Popconfirm, type TableColumnsType, Tag, Tooltip } from 'antd'

import type {
  ExtensionFinanceSchedule,
  ExtensionManagementAgent,
  ExtensionOrderSchedule,
  ExtensionTrackingSchedule,
} from '@/features/portal/integrations/api/integrationApi'
import { useActionAccess } from '@/shared/auth/permissions'
import { ExtensionPlatformBadge } from '@/features/portal/extensions/components/ExtensionPlatformBadge/ExtensionPlatformBadge'

import styles from './ExtensionClientsTable.module.scss'

export interface ExtensionClientsTableProps {
  readonly agents: ExtensionManagementAgent[]
  readonly schedules?: ExtensionOrderSchedule[]
  readonly trackingSchedules?: ExtensionTrackingSchedule[]
  readonly financeSchedules?: ExtensionFinanceSchedule[]
  readonly canAccessSchedules?: boolean
  readonly shopNames: ReadonlyMap<string, string>
  readonly shopPlatforms: ReadonlyMap<string, string | undefined>
  readonly canWrite: boolean
  readonly isLoading: boolean
  readonly isCommandPending: boolean
  readonly isRevokePending: boolean
  readonly onPing: (agentId: string) => void
  readonly onSyncNow: (agentId: string) => void
  readonly onConfigure?: (agentId: string) => void
  readonly onRevokeToken: (tokenId: string) => void
}

const formatCadence = (schedule?: {
  enabled: boolean
  scheduleType?: string
  intervalMinutes: number
  fixedTimes?: string[]
}) => {
  if (!schedule?.enabled) return undefined
  if (schedule.scheduleType === 'FIXED_TIMES' && schedule.fixedTimes?.length) {
    return `${schedule.fixedTimes.length}x`
  }
  return `${schedule.intervalMinutes}m`
}

const formatLastSeen = (lastSeenAt: ExtensionManagementAgent['lastSeenAt']) => {
  if (!lastSeenAt) return undefined

  const date = new Date(lastSeenAt)
  return { time: date.toLocaleTimeString(), date: date.toLocaleDateString() }
}

export const useExtensionClientsTable = ({
  agents,
  schedules = [],
  trackingSchedules = [],
  financeSchedules = [],
  canAccessSchedules = false,
  shopNames,
  shopPlatforms,
  canWrite,
  isLoading,
  isCommandPending,
  isRevokePending,
  onPing,
  onSyncNow,
  onConfigure,
  onRevokeToken,
}: ExtensionClientsTableProps) => {
  const can = useActionAccess()
  const { t } = useTranslation()

  const orderByAgent = useMemo(
    () => new Map(schedules.map((item) => [item.agentId, item])),
    [schedules],
  )
  const trackingByAgent = useMemo(
    () => new Map(trackingSchedules.map((item) => [item.agentId, item])),
    [trackingSchedules],
  )
  const financeEnabledCountByAgent = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of financeSchedules) {
      if (item.enabled) counts.set(item.agentId, (counts.get(item.agentId) ?? 0) + 1)
    }
    return counts
  }, [financeSchedules])

  const rows = agents.map((agent) => {
    const isOnline = agent.status === 'ONLINE'

    const platform = agent.provider || shopPlatforms.get(agent.shopId) || 'AMAZON'
    const inboxUrl =
      platform.toUpperCase() === 'ETSY'
        ? 'https://www.etsy.com/your/shops/me/messages'
        : 'https://sellercentral.amazon.com/messaging/reviews'

    return {
      id: agent.id,
      status: agent.status,
      isOnline,
      platform,
      inboxUrl,
      clientLabel: agent.label || agent.clientId,
      clientId: agent.clientId,
      shopName: shopNames.get(agent.shopId) || agent.shopId,
      orderCadence: formatCadence(orderByAgent.get(agent.id)),
      trackingCadence: formatCadence(trackingByAgent.get(agent.id)),
      financeActiveCount: financeEnabledCountByAgent.get(agent.id) ?? 0,
      version: agent.version ? `v${agent.version}` : 'v1.0.0',
      gateway: agent.apiBaseUrl || 'Default Gateway',
      lastSeenAt: agent.lastSeenAt,
      canSendCommand: can('EXTENSION_COMMANDS:IMPORT_NEW_ORDERS', canWrite, {
        scopeType: 'shop',
        scopeId: agent.shopId,
      }),
      canPing: can('EXTENSION_COMMANDS:TEST_CONNECTION', canWrite, {
        scopeType: 'shop',
        scopeId: agent.shopId,
      }),
      revocableTokenId: can('EXTENSION_TOKENS:REVOKE', canWrite, {
        scopeType: 'shop',
        scopeId: agent.shopId,
      })
        ? agent.token?.id
        : undefined,
    }
  })

  const labels = {
    status: t('portal.extensions.clients.table.status', { defaultValue: 'Status' }),
    platform: t('portal.extensions.clients.table.platform', { defaultValue: 'Platform' }),
    client: t('portal.extensions.clients.table.client', { defaultValue: 'Client Machine' }),
    shop: t('portal.extensions.clients.table.shop', { defaultValue: 'Bound Shop' }),
    automation: t('portal.extensions.clients.table.automation', { defaultValue: 'Automation' }),
    version: t('portal.extensions.clients.table.version', { defaultValue: 'Version & Host' }),
    lastSeen: t('portal.extensions.clients.table.lastSeen', { defaultValue: 'Last Heartbeat' }),
    actions: t('common.actions', { defaultValue: 'Actions' }),
    ping: t('portal.extensions.clients.actions.ping', { defaultValue: 'Send health check ping' }),
    sync: t('portal.extensions.clients.actions.syncNow', {
      defaultValue: 'Trigger order fetch now',
    }),
    configureAuto: t('portal.extensions.clients.actions.configureAuto', {
      defaultValue: 'Configure auto schedules',
    }),
    auto: t('portal.extensions.clients.actions.auto', { defaultValue: 'Auto' }),
    off: t('portal.extensions.clients.automation.off', { defaultValue: 'Off' }),
    orders: t('portal.extensions.clients.automation.orders', { defaultValue: 'Orders' }),
    tracking: t('portal.extensions.clients.automation.tracking', { defaultValue: 'Tracking' }),
    finance: t('portal.extensions.clients.automation.finance', { defaultValue: 'Finance' }),
    openInbox: t('portal.extensions.messages.actions.openInbox', {
      defaultValue: 'Open Store Inbox',
    }),
    revoke: t('portal.extensions.tokens.revokeConfirm', {
      defaultValue: 'Revoke this bot token? The extension will disconnect.',
    }),
  }

  const columns: TableColumnsType<(typeof rows)[number]> = [
    {
      title: labels.status,
      key: 'status',
      width: 120,
      render: (_, { isOnline, status }) => (
        <Tag
          color={isOnline ? 'success' : 'default'}
          icon={isOnline ? <CheckCircleOutlined /> : undefined}
        >
          {status}
        </Tag>
      ),
    },
    {
      title: labels.platform,
      key: 'platform',
      width: 110,
      render: (_, { platform }) => <ExtensionPlatformBadge platform={platform} />,
    },
    {
      title: labels.client,
      key: 'client',
      render: (_, { clientLabel, clientId }) => (
        <div className={styles.clientCell}>
          <span className={styles.clientLabel}>{clientLabel}</span>
          <span className={styles.clientId}>{clientId}</span>
        </div>
      ),
    },
    {
      title: labels.shop,
      key: 'shop',
      render: (_, { shopName }) => <span>{shopName}</span>,
    },
    ...(canAccessSchedules
      ? [
          {
            title: labels.automation,
            key: 'automation',
            render: (
              _: unknown,
              { id, orderCadence, trackingCadence, financeActiveCount }: (typeof rows)[number],
            ) => {
              const hasAny = Boolean(orderCadence || trackingCadence || financeActiveCount > 0)
              return (
                <Tooltip title={labels.configureAuto}>
                  <button
                    type="button"
                    className={styles.automationSummaryBtn}
                    onClick={() => onConfigure?.(id)}
                  >
                    {orderCadence ? (
                      <Tag color="blue" className={styles.scheduleTag}>
                        {`${labels.orders} · ${orderCadence}`}
                      </Tag>
                    ) : null}
                    {trackingCadence ? (
                      <Tag color="cyan" className={styles.scheduleTag}>
                        {`${labels.tracking} · ${trackingCadence}`}
                      </Tag>
                    ) : null}
                    {financeActiveCount > 0 ? (
                      <Tag color="green" className={styles.scheduleTag}>
                        {`${labels.finance} · ${financeActiveCount}`}
                      </Tag>
                    ) : null}
                    {!hasAny ? <Tag className={styles.scheduleTag}>{labels.off}</Tag> : null}
                  </button>
                </Tooltip>
              )
            },
          },
        ]
      : []),
    {
      title: labels.version,
      key: 'version',
      render: (_, { version, gateway }) => (
        <div className={styles.clientCell}>
          <span>{version}</span>
          <span className={styles.clientId}>{gateway}</span>
        </div>
      ),
    },
    {
      title: labels.lastSeen,
      key: 'lastSeenAt',
      render: (_, { lastSeenAt }) => {
        const lastSeen = formatLastSeen(lastSeenAt)
        if (!lastSeen) return <span className={styles.clientId}>Never</span>

        return (
          <div className={styles.timeCell}>
            <span>{lastSeen.time}</span>
            <span className={styles.clientId}>{lastSeen.date}</span>
          </div>
        )
      },
    },
    {
      title: labels.actions,
      key: 'actions',
      width: canAccessSchedules ? 300 : 240,
      render: (_, { id, isOnline, canSendCommand, canPing, revocableTokenId, inboxUrl }) => (
        <div className={styles.actionsCell}>
          {canAccessSchedules && onConfigure ? (
            <Tooltip title={labels.configureAuto}>
              <Button
                size="small"
                type="primary"
                ghost
                icon={<SettingOutlined />}
                onClick={() => onConfigure(id)}
              >
                {labels.auto}
              </Button>
            </Tooltip>
          ) : null}
          {canPing ? (
            <Tooltip title={labels.ping}>
              <Button
                disabled={!isOnline}
                size="small"
                icon={<ApiOutlined />}
                loading={isCommandPending}
                onClick={() => onPing(id)}
              >
                Ping
              </Button>
            </Tooltip>
          ) : null}
          {canSendCommand ? (
            <Tooltip title={labels.sync}>
              <Button
                disabled={!isOnline}
                size="small"
                icon={<SyncOutlined />}
                loading={isCommandPending}
                onClick={() => onSyncNow(id)}
              >
                Sync
              </Button>
            </Tooltip>
          ) : null}
          <Tooltip title={labels.openInbox}>
            <Button
              size="small"
              icon={<MessageOutlined />}
              href={inboxUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={labels.openInbox}
            />
          </Tooltip>
          {revocableTokenId ? (
            <Popconfirm title={labels.revoke} onConfirm={() => onRevokeToken(revocableTokenId)}>
              <Button size="small" danger icon={<StopOutlined />} loading={isRevokePending} />
            </Popconfirm>
          ) : null}
        </div>
      ),
    },
  ]

  return { rows, columns, isLoading }
}
