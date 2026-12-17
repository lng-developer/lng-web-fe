import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BankOutlined,
  ClockCircleOutlined,
  DesktopOutlined,
  DollarCircleOutlined,
  ExclamationCircleOutlined,
  FundOutlined,
  InfoCircleOutlined,
} from '@ant-design/icons'
import { Space, Switch, Table, Tag, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'

import { useActionAccess } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { StatusTag } from '@/shared/ui'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { ExtensionPlatformBadge } from '@/features/portal/extensions/components/ExtensionPlatformBadge/ExtensionPlatformBadge'
import { canWriteFinanceForShop, canWriteOrdersForShop } from '../auth/integrationAccess'
import { ExtensionManualRequest } from './ExtensionManualRequest'
import { ExtensionSchedulePopover, type IntervalOption } from './ExtensionSchedulePopover'
import type { CreateExtensionCommandInput } from './extensionHelpers'
import {
  ADS_INTERVAL_OPTIONS,
  formatCompactScheduleTiming,
  formatScheduleFrequency,
  ORDER_INTERVAL_OPTIONS,
  SETTLEMENT_INTERVAL_OPTIONS,
  TRANSACTION_INTERVAL_OPTIONS,
} from './extensionScheduleConstants'

import type {
  ExtensionFinanceSchedule,
  ExtensionFinanceScheduleSource,
  ExtensionManagementAgent,
  ExtensionOrderSchedule,
  ExtensionScheduleType,
} from '../api/integrationApi'
import styles from '../pages/IntegrationWorkbenchPage.module.scss'

export interface ExtensionAutomationTableProps {
  readonly agents: ExtensionManagementAgent[]
  readonly account: CurrentAccount
  readonly shopNames: Map<string, string>
  readonly orderScheduleByAgentId: Map<string, ExtensionOrderSchedule>
  readonly financeScheduleByAgentSource: Map<string, ExtensionFinanceSchedule>
  readonly canWriteOrders: boolean
  readonly canWriteFinance: boolean
  readonly isSavingSchedule: boolean
  readonly isSavingFinanceSchedule: boolean
  readonly isCreatingCommand: boolean
  readonly onSaveSchedule: (input: {
    agentId: string
    enabled: boolean
    scheduleType?: ExtensionScheduleType
    intervalMinutes?: 60 | 120 | 180 | 240
    fixedTimes?: string[]
    timezone?: string
  }) => void
  readonly onSaveFinanceSchedule: (input: {
    agentId: string
    source: ExtensionFinanceScheduleSource
    enabled: boolean
    scheduleType?: ExtensionScheduleType
    intervalMinutes?: number
    fixedTimes?: string[]
    timezone?: string
  }) => void
  readonly onCreateCommand: (input: CreateExtensionCommandInput) => void
}

export function ExtensionAutomationTable({
  agents,
  account,
  shopNames,
  orderScheduleByAgentId,
  financeScheduleByAgentSource,
  canWriteOrders,
  canWriteFinance,
  isSavingSchedule,
  isSavingFinanceSchedule,
  isCreatingCommand,
  onSaveSchedule,
  onSaveFinanceSchedule,
  onCreateCommand,
}: ExtensionAutomationTableProps) {
  const { t } = useTranslation()
  const can = useActionAccess()

  const tableColumns = useMemo<ColumnsType<ExtensionManagementAgent>>(
    () => [
      {
        title: t('portal.extensions.schedules.columns.store', { defaultValue: 'Store & Platform' }),
        key: 'shop',
        width: 220,
        render: (_, agent) => {
          const name = shopNames.get(agent.shopId) ?? agent.shopId
          return (
            <Space orientation="vertical" size={2}>
              <Typography.Text strong style={{ fontSize: 13 }}>
                {name}
              </Typography.Text>
              <ExtensionPlatformBadge platform={agent.provider} />
            </Space>
          )
        },
      },
      {
        title: t('portal.extensions.schedules.columns.agent', { defaultValue: 'Worker Extension' }),
        key: 'agent',
        width: 220,
        render: (_, agent) => (
          <Space orientation="vertical" size={2}>
            <Space size={6}>
              <DesktopOutlined
                style={{
                  color:
                    agent.status === 'ONLINE'
                      ? 'var(--ant-color-success)'
                      : 'var(--ant-color-text-tertiary)',
                }}
              />
              <Typography.Text strong style={{ fontSize: 13 }}>
                {agent.label}
              </Typography.Text>
            </Space>
            <Space size={6}>
              <Typography.Text type="secondary" style={{ fontSize: 11, fontFamily: 'monospace' }}>
                ID · {agent.id.slice(-6)}
              </Typography.Text>
              <StatusTag status={agent.status === 'ONLINE' ? 'online' : 'offline'}>
                {t(`common.connectionStatus.${agent.status}`, { defaultValue: agent.status })}
              </StatusTag>
            </Space>
          </Space>
        ),
      },
      {
        title: t('portal.extensions.schedules.columns.orderSync', {
          defaultValue: 'Order Ingestion Schedule',
        }),
        key: 'orderSchedule',
        width: 320,
        render: (_, agent) => {
          const schedule = orderScheduleByAgentId.get(agent.id)
          const enabled = schedule?.enabled ?? false
          const scope = { scopeType: 'shop', scopeId: agent.shopId }
          const legacyWrite = canWriteOrders && canWriteOrdersForShop(account, agent.shopId)
          const canEdit = can('ORDER_SCHEDULES:UPDATE', legacyWrite, scope)
          const canCommand = can('EXTENSION_COMMANDS:IMPORT_NEW_ORDERS', legacyWrite, scope)
          const canRequest = canCommand
          const canWrite = canEdit && canCommand
          const compactTiming = formatCompactScheduleTiming(schedule, 120, t)
          const savedFrequency = formatScheduleFrequency(schedule, 120, t)

          return (
            <div className={styles.tableScheduleCell}>
              <div className={styles.tableScheduleInfo}>
                <Space size={8} align="center">
                  <Switch
                    size="small"
                    aria-label={t('portal.integrations.extension.orderSchedule')}
                    checked={enabled}
                    loading={isSavingSchedule}
                    disabled={!canEdit || (!enabled && !canWrite)}
                    onChange={(checked) =>
                      onSaveSchedule({
                        agentId: agent.id,
                        enabled: checked,
                        scheduleType: schedule?.scheduleType,
                        intervalMinutes: schedule?.intervalMinutes ?? 120,
                        fixedTimes: schedule?.fixedTimes,
                        timezone: schedule?.timezone,
                      })
                    }
                  />
                  {enabled ? (
                    <span className={styles.scheduleTimingBadge}>
                      <ClockCircleOutlined
                        style={{ fontSize: 11, marginRight: 4, color: 'var(--ant-color-primary)' }}
                      />
                      <span>{compactTiming}</span>
                    </span>
                  ) : (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {savedFrequency
                        ? `${t('portal.integrations.extension.disabled', { defaultValue: 'Off' })} · ${savedFrequency}`
                        : t('portal.integrations.extension.disabled', { defaultValue: 'Off' })}
                    </Typography.Text>
                  )}
                  {schedule?.lastError ? (
                    <Tooltip title={schedule.lastError}>
                      <Tag color="error" icon={<ExclamationCircleOutlined />} style={{ margin: 0 }}>
                        {t('portal.integrations.extension.scheduleError')}
                      </Tag>
                    </Tooltip>
                  ) : null}
                </Space>
              </div>
              {canWrite || canRequest ? (
                <Space size={4} style={{ marginTop: 2 }}>
                  {canRequest && agent.status === 'ONLINE' ? (
                    <ExtensionManualRequest
                      agent={agent}
                      source="ORDERS"
                      iconOnly
                      loading={isCreatingCommand}
                      onRequest={onCreateCommand}
                    />
                  ) : null}
                  {canWrite ? (
                    <ExtensionSchedulePopover
                      iconOnly
                      title={t('portal.integrations.extension.orderSchedule', {
                        defaultValue: 'Order schedule',
                      })}
                      buttonAriaLabel={t('portal.integrations.extension.configureOrderSchedule', {
                        defaultValue: 'Configure order schedule',
                      })}
                      enabled={enabled}
                      scheduleType={schedule?.scheduleType}
                      intervalMinutes={schedule?.intervalMinutes ?? 120}
                      intervalOptions={ORDER_INTERVAL_OPTIONS}
                      fixedTimes={schedule?.fixedTimes}
                      timezone={schedule?.timezone}
                      loading={isSavingSchedule}
                      onSave={(values) =>
                        onSaveSchedule({
                          agentId: agent.id,
                          enabled: values.enabled,
                          scheduleType: values.scheduleType,
                          intervalMinutes: values.intervalMinutes as 60 | 120 | 180 | 240,
                          fixedTimes: values.fixedTimes,
                          timezone: values.timezone,
                        })
                      }
                    />
                  ) : null}
                </Space>
              ) : null}
            </div>
          )
        },
      },
      {
        title: t('portal.extensions.schedules.columns.financeSync', {
          defaultValue: 'Finance & Report Schedules',
        }),
        key: 'financeSchedule',
        render: (_, agent) => {
          const isEtsy = agent.provider === 'ETSY'
          const scope = { scopeType: 'shop', scopeId: agent.shopId }
          const canEdit = can(
            'FINANCE_SCHEDULES:UPDATE',
            canWriteFinance && canWriteFinanceForShop(account, agent.shopId),
            scope,
          )
          const sources: Array<{
            source: ExtensionFinanceScheduleSource
            label: string
            icon: React.ReactNode
            intervalOptions: IntervalOption[]
            intervalNote?: string
          }> = isEtsy
            ? [
                {
                  source: 'SETTLEMENTS',
                  label: t('portal.integrations.extension.monthlyStatement', {
                    defaultValue: 'Monthly statement',
                  }),
                  icon: <BankOutlined className={styles.scheduleIconWarning} />,
                  intervalOptions: SETTLEMENT_INTERVAL_OPTIONS,
                  intervalNote: t('portal.integrations.extension.scheduleNotes.SETTLEMENTS'),
                },
              ]
            : [
                {
                  source: 'ADS',
                  label: t('portal.integrations.extension.manualRequests.ADS', {
                    defaultValue: 'Ads',
                  }),
                  icon: <FundOutlined className={styles.scheduleIconPrimary} />,
                  intervalOptions: ADS_INTERVAL_OPTIONS,
                  intervalNote: t('portal.integrations.extension.scheduleNotes.ADS'),
                },
                {
                  source: 'TRANSACTIONS',
                  label: t('portal.integrations.extension.manualRequests.TRANSACTIONS', {
                    defaultValue: 'Transaction',
                  }),
                  icon: <DollarCircleOutlined className={styles.scheduleIconSuccess} />,
                  intervalOptions: TRANSACTION_INTERVAL_OPTIONS,
                  intervalNote: t('portal.integrations.extension.scheduleNotes.TRANSACTIONS'),
                },
                {
                  source: 'SETTLEMENTS',
                  label: t('portal.integrations.extension.manualRequests.SETTLEMENTS', {
                    defaultValue: 'Settlement',
                  }),
                  icon: <BankOutlined className={styles.scheduleIconWarning} />,
                  intervalOptions: SETTLEMENT_INTERVAL_OPTIONS,
                  intervalNote: t('portal.integrations.extension.scheduleNotes.SETTLEMENTS'),
                },
              ]

          return (
            <div className={styles.tableFinanceCell}>
              {sources.map((item) => {
                const canRequest = can(
                  item.source === 'ADS'
                    ? 'EXTENSION_COMMANDS:IMPORT_ADS_SPEND'
                    : 'EXTENSION_COMMANDS:IMPORT_' + item.source,
                  canWriteFinance && canWriteFinanceForShop(account, agent.shopId),
                  scope,
                )
                const canWrite = canEdit && canRequest
                const schedule = financeScheduleByAgentSource.get(`${agent.id}:${item.source}`)
                const enabled = schedule?.enabled ?? false
                const compactTiming = formatCompactScheduleTiming(schedule, 1440, t)
                const savedFrequency = formatScheduleFrequency(schedule, 1440, t)

                return (
                  <div key={item.source} className={styles.tableFinanceRow}>
                    <div className={styles.tableFinanceLabel}>
                      {item.icon}
                      <Typography.Text strong style={{ fontSize: 12 }}>
                        {item.label}
                      </Typography.Text>
                      <Switch
                        size="small"
                        aria-label={t('portal.integrations.extension.scheduleFor', {
                          label: item.label,
                        })}
                        checked={enabled}
                        loading={isSavingFinanceSchedule}
                        disabled={!canEdit || (!enabled && !canWrite)}
                        onChange={(checked) =>
                          onSaveFinanceSchedule({
                            agentId: agent.id,
                            source: item.source,
                            enabled: checked,
                            ...(schedule?.scheduleType
                              ? { scheduleType: schedule.scheduleType }
                              : {}),
                            ...(schedule?.intervalMinutes
                              ? { intervalMinutes: schedule.intervalMinutes }
                              : {}),
                            ...(schedule?.fixedTimes ? { fixedTimes: schedule.fixedTimes } : {}),
                            ...(schedule?.timezone ? { timezone: schedule.timezone } : {}),
                          })
                        }
                      />
                      {enabled ? (
                        <span className={styles.scheduleTimingBadge}>
                          <ClockCircleOutlined
                            style={{
                              fontSize: 11,
                              marginRight: 4,
                              color: 'var(--ant-color-primary)',
                            }}
                          />
                          <span>{compactTiming}</span>
                          {item.intervalNote ? (
                            <Tooltip title={item.intervalNote}>
                              <InfoCircleOutlined
                                style={{
                                  marginLeft: 4,
                                  fontSize: 11,
                                  color: 'var(--ant-color-text-tertiary)',
                                  cursor: 'help',
                                }}
                              />
                            </Tooltip>
                          ) : null}
                        </span>
                      ) : (
                        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                          {savedFrequency
                            ? `${t('portal.integrations.extension.disabled', { defaultValue: 'Off' })} · ${savedFrequency}`
                            : t('portal.integrations.extension.disabled', { defaultValue: 'Off' })}
                        </Typography.Text>
                      )}
                    </div>
                    {canWrite || canRequest ? (
                      <Space size={4}>
                        {canRequest && agent.status === 'ONLINE' ? (
                          <ExtensionManualRequest
                            agent={agent}
                            source={item.source}
                            iconOnly
                            loading={isCreatingCommand}
                            onRequest={onCreateCommand}
                          />
                        ) : null}
                        {canWrite ? (
                          <ExtensionSchedulePopover
                            iconOnly
                            title={t('portal.integrations.extension.scheduleFor', {
                              label: item.label,
                            })}
                            buttonAriaLabel={t(
                              'portal.integrations.extension.configureScheduleFor',
                              {
                                label: item.label,
                              },
                            )}
                            enabled={enabled}
                            scheduleType={schedule?.scheduleType}
                            intervalMinutes={schedule?.intervalMinutes ?? 1440}
                            intervalOptions={item.intervalOptions}
                            fixedTimes={schedule?.fixedTimes}
                            timezone={schedule?.timezone}
                            loading={isSavingFinanceSchedule}
                            onSave={(values) =>
                              onSaveFinanceSchedule({
                                agentId: agent.id,
                                source: item.source,
                                enabled: values.enabled,
                                scheduleType: values.scheduleType,
                                intervalMinutes: values.intervalMinutes,
                                fixedTimes: values.fixedTimes,
                                timezone: values.timezone,
                              })
                            }
                          />
                        ) : null}
                      </Space>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )
        },
      },
    ],
    [
      account,
      can,
      canWriteFinance,
      canWriteOrders,
      financeScheduleByAgentSource,
      isCreatingCommand,
      isSavingFinanceSchedule,
      isSavingSchedule,
      onCreateCommand,
      onSaveFinanceSchedule,
      onSaveSchedule,
      orderScheduleByAgentId,
      shopNames,
      t,
    ],
  )

  return (
    <div className={styles.automationTableWrapper}>
      <Table<ExtensionManagementAgent>
        columns={tableColumns}
        dataSource={agents}
        rowKey="id"
        size="small"
        pagination={{
          defaultPageSize: DEFAULT_PAGE_SIZE,
          showSizeChanger: true,
          showTotal: (count) => t('portal.integrations.extension.agentCount', { count }),
        }}
      />
    </div>
  )
}
