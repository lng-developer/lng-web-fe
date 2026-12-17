import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ApiOutlined,
  EyeOutlined,
  InfoCircleOutlined,
  MoreOutlined,
  StopOutlined,
} from '@ant-design/icons'
import type { FormInstance } from 'antd'
import {
  Alert,
  Button,
  Divider,
  Form,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Tooltip,
  Typography,
} from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type {
  ExtensionTokenEnvironment,
  ExtensionTokenInput,
} from '@/features/auth/extension-tokens/api/extensionTokensApi'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { ExtensionCapabilityField } from '@/features/portal/extensions/components/ExtensionCapabilityField'
import { canUseScopedPermission, useActionAccess } from '@/shared/auth/permissions'
import type { Shop } from '@/features/portal/shops/api/shopApi'
import { FormattedDateTime, SectionCard, StatusTag } from '@/shared/ui'

import type { ExtensionCommand, ExtensionManagementAgent } from '../api/integrationApi'
import styles from '../pages/IntegrationWorkbenchPage.module.scss'
import {
  type CreateExtensionCommandInput,
  EXTENSION_API_BASE_URLS,
  EXTENSION_ENVIRONMENT_TONES,
  isRecentlyReconnected,
  nextPollLabel,
} from './extensionHelpers'
import { LazyActionPopover } from './LazyActionPopover'
import { TrackingUploadPreviewModal } from './TrackingUploadPreviewModal'

export interface ExtensionOperationsTabProps {
  readonly account: CurrentAccount
  readonly tokenForm: FormInstance<ExtensionTokenInput>
  readonly createdToken?: string
  readonly onCreatedTokenChange: (token?: string) => void
  readonly onCreateToken: (values: ExtensionTokenInput) => void
  readonly isCreatingToken: boolean
  readonly createTokenError?: unknown
  readonly shops: Shop[]
  readonly isShopsLoading: boolean
  readonly shopNames: Map<string, string>
  readonly setupShopOptions: Array<{ label: string; value: string }>
  readonly writableShops: Shop[]
  readonly managementAgents: ExtensionManagementAgent[]
  readonly isManagementAgentsLoading: boolean
  readonly commands: ExtensionCommand[]
  readonly isCommandsLoading: boolean
  readonly createCommandError?: unknown
  readonly isCreatingCommand: boolean
  readonly onCreateCommand: (input: CreateExtensionCommandInput) => void
  readonly onRevokeToken: (tokenId: string) => void
  readonly onSelectCommand: (command: ExtensionCommand) => void
  readonly noOnlineAgents: boolean
  readonly canPreviewTracking: boolean
}

export function ExtensionOperationsTab({
  account,
  tokenForm,
  createdToken,
  onCreatedTokenChange,
  onCreateToken,
  isCreatingToken,
  createTokenError,
  shops,
  isShopsLoading,
  shopNames,
  setupShopOptions,
  writableShops,
  managementAgents,
  isManagementAgentsLoading,
  commands,
  isCommandsLoading,
  createCommandError,
  isCreatingCommand,
  onCreateCommand,
  onRevokeToken,
  onSelectCommand,
  noOnlineAgents,
  canPreviewTracking,
}: ExtensionOperationsTabProps) {
  const { t, i18n } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  const [commandStatusFilter, setCommandStatusFilter] = useState<
    'ALL' | 'RUNNING' | 'FAILED' | 'SUCCEEDED'
  >('ALL')
  const initializedTokenShop = useRef(false)
  const [previewShopId, setPreviewShopId] = useState<string>()
  const [previewAgentId, setPreviewAgentId] = useState<string>()
  const can = useActionAccess()
  const tokenShops = account.actionRbac
    ? shops
        .filter((shop) =>
          can('EXTENSION_TOKENS:CREATE', false, { scopeType: 'shop', scopeId: shop.id }),
        )
        .map((shop) => ({ value: shop.id, label: shop.name }))
    : setupShopOptions
  const defaultSetupShopId = tokenShops[0]?.value

  useEffect(() => {
    if (!initializedTokenShop.current && defaultSetupShopId) {
      tokenForm.setFieldValue('shopId', defaultSetupShopId)
      initializedTokenShop.current = true
    }
  }, [defaultSetupShopId, tokenForm])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const selectedEnvironment =
    Form.useWatch('environment', tokenForm) ?? ('development' as ExtensionTokenEnvironment)
  const apiBaseUrl = EXTENSION_API_BASE_URLS[selectedEnvironment]

  const extensionAgentById = useMemo(
    () => new Map(managementAgents.map((agent) => [agent.id, agent])),
    [managementAgents],
  )

  const filteredCommands = useMemo(() => {
    if (commandStatusFilter === 'ALL') return commands
    if (commandStatusFilter === 'RUNNING') {
      return commands.filter(
        (c) => c.status === 'RUNNING' || c.status === 'CLAIMED' || c.status === 'QUEUED',
      )
    }
    return commands.filter((c) => c.status === commandStatusFilter)
  }, [commands, commandStatusFilter])

  return (
    <div className={styles.operationsWorkbench}>
      <SectionCard title={t('portal.integrations.extension.title')}>
        <div className={styles.extensionSetup}>
          {can('EXTENSION_TOKENS:CREATE', true) && (
            <Form
              form={tokenForm}
              layout="vertical"
              initialValues={{
                environment: 'development',
                name: t('portal.integrations.extension.defaultTokenName'),
                shopId: account.actionRbac
                  ? defaultSetupShopId
                  : (writableShops[0]?.id ?? shops[0]?.id),
              }}
              onFinish={onCreateToken}
            >
              <div className={styles.extensionGrid}>
                <Form.Item
                  label={t('portal.integrations.shop', { defaultValue: 'Shop' })}
                  name="shopId"
                  rules={[{ required: true }]}
                >
                  <Select
                    loading={isShopsLoading}
                    options={tokenShops}
                    placeholder={t('portal.integrations.allShops', { defaultValue: 'All shops' })}
                    showSearch
                    optionFilterProp="label"
                    onChange={() => {
                      tokenForm.resetFields(['capabilities'])
                      onCreatedTokenChange(undefined)
                    }}
                  />
                </Form.Item>
                <Form.Item
                  label={t('portal.integrations.extension.environment', {
                    defaultValue: 'Environment',
                  })}
                  tooltip={apiBaseUrl}
                  name="environment"
                  rules={[{ required: true }]}
                >
                  <Select
                    options={[
                      { label: t('portal.integrations.extension.local'), value: 'local' },
                      {
                        label: t('portal.integrations.extension.development'),
                        value: 'development',
                      },
                      { label: t('portal.integrations.extension.production'), value: 'production' },
                    ]}
                  />
                </Form.Item>
                <ExtensionCapabilityField form={tokenForm} />
                <Form.Item
                  label={t('portal.integrations.extension.tokenName')}
                  name="name"
                  rules={[{ required: true }]}
                >
                  <Input />
                </Form.Item>
                <Button
                  className={styles.createTokenButton}
                  type="primary"
                  htmlType="submit"
                  loading={isCreatingToken}
                >
                  {t('portal.integrations.extension.createToken', {
                    defaultValue: 'Create token',
                  })}
                </Button>
              </div>
            </Form>
          )}
          {createdToken ? (
            <Alert
              type="warning"
              showIcon
              title={t('portal.integrations.extension.tokenWarning', {
                defaultValue: 'Copy the API access token before leaving this page.',
              })}
              description={
                <Typography.Text copyable className={styles.tokenText}>
                  {createdToken}
                </Typography.Text>
              }
            />
          ) : null}
          {createTokenError ? (
            <Alert type="error" showIcon title={(createTokenError as Error).message} />
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title={
          <div className={styles.sectionHeaderTitle}>
            <span>
              {t('portal.integrations.extension.agentsTitle', {
                defaultValue: 'Connected extensions (RDC / Chrome)',
              })}
            </span>
            <span className={styles.countBadge}>{managementAgents.length}</span>
          </div>
        }
        className={styles.tableCard}
      >
        <div className={styles.commandPanel}>
          <CoreDataTable<ExtensionManagementAgent>
            rowKey="id"
            loading={isManagementAgentsLoading}
            dataSource={managementAgents}
            pagination={false}
            columns={[
              {
                title: t('portal.integrations.shop'),
                dataIndex: 'shopId',
                width: 170,
                render: (shopId: string) => shopNames.get(shopId) ?? shopId,
              },
              {
                title: 'RDC / Chrome',
                dataIndex: 'label',
                width: 150,
                render: (label: string, agent) =>
                  agent.provider === 'ETSY' ? `${label} · ETSY` : label,
              },
              {
                title: t('portal.integrations.extension.environment'),
                width: 115,
                render: (_, agent) => {
                  const environment = agent.token?.environment
                  if (!environment)
                    return <Typography.Text type="secondary">{t('common.unknown')}</Typography.Text>
                  return (
                    <StatusTag status={EXTENSION_ENVIRONMENT_TONES[environment] ?? 'ready'}>
                      {t(`portal.integrations.extension.${environment}`, {
                        defaultValue: environment,
                      })}
                    </StatusTag>
                  )
                },
              },
              {
                title: t('common.status'),
                dataIndex: 'status',
                width: 92,
                render: (status: string) => (
                  <StatusTag status={status === 'ONLINE' ? 'online' : 'offline'}>
                    {t(`common.connectionStatus.${status}`, { defaultValue: status })}
                  </StatusTag>
                ),
              },
              {
                title: t('portal.integrations.extension.connection'),
                dataIndex: 'lastReconnectedAt',
                width: 110,
                render: (value: string | null | undefined, agent) =>
                  isRecentlyReconnected(agent, now) ? (
                    <Tooltip
                      title={t('portal.integrations.extension.reconnectedAt', {
                        time: new Date(value!).toLocaleString(i18n.resolvedLanguage),
                      })}
                    >
                      <StatusTag status="processing">
                        {t('portal.integrations.extension.reconnected')}
                      </StatusTag>
                    </Tooltip>
                  ) : (
                    '-'
                  ),
              },
              {
                title: t('portal.integrations.extension.lastSeen'),
                dataIndex: 'lastSeenAt',
                width: 160,
                render: (value: string) => <FormattedDateTime value={value} />,
              },
              {
                title: t('portal.integrations.extension.nextPoll'),
                width: 105,
                render: (_, agent) => (
                  <Typography.Text type="secondary">{nextPollLabel(agent, now, t)}</Typography.Text>
                ),
              },
              {
                title: t('common.actions'),
                width: 92,
                render: (_, agent) => {
                  return (
                    <Space size={6}>
                      <LazyActionPopover
                        title={t('portal.integrations.extension.moreActions')}
                        renderTrigger={(onOpen) => (
                          <Tooltip title={t('portal.integrations.extension.moreActions')}>
                            <Button
                              aria-label={t('portal.integrations.extension.moreActions', {
                                defaultValue: 'More extension actions',
                              })}
                              icon={<MoreOutlined />}
                              onClick={onOpen}
                            />
                          </Tooltip>
                        )}
                        renderContent={() => (
                          <Space orientation="vertical" size={4}>
                            {agent.provider !== 'ETSY' && (
                              <Button
                                aria-label={t('portal.integrations.extension.testConnection', {
                                  defaultValue: 'Test connection',
                                })}
                                block
                                icon={<ApiOutlined />}
                                loading={isCreatingCommand}
                                disabled={
                                  agent.status !== 'ONLINE' ||
                                  !can('EXTENSION_COMMANDS:TEST_CONNECTION', true, {
                                    scopeType: 'shop',
                                    scopeId: agent.shopId,
                                  })
                                }
                                onClick={() =>
                                  onCreateCommand({ agentId: agent.id, type: 'TEST_CONNECTION' })
                                }
                              >
                                {t('portal.integrations.extension.testConnection')}
                              </Button>
                            )}
                            {can('TRACKING_SUBMISSIONS:PREVIEW', canPreviewTracking, {
                              scopeType: 'shop',
                              scopeId: agent.shopId,
                            }) ? (
                              <Button
                                block
                                icon={<EyeOutlined />}
                                onClick={() => {
                                  setPreviewShopId(agent.shopId)
                                  setPreviewAgentId(agent.id)
                                }}
                              >
                                {t('portal.shipments.trackingPreview.open')}
                              </Button>
                            ) : null}
                            {!agent.token?.revokedAt &&
                            agent.token &&
                            can('EXTENSION_TOKENS:REVOKE', true, {
                              scopeType: 'shop',
                              scopeId: agent.shopId,
                            }) ? (
                              <>
                                <Divider style={{ margin: '4px 0' }} />
                                <Popconfirm
                                  title={t('portal.integrations.extension.confirmRevokeToken')}
                                  okText={t('portal.integrations.extension.revoke')}
                                  onConfirm={() => onRevokeToken(agent.token!.id)}
                                >
                                  <Button
                                    aria-label={t('portal.integrations.extension.revokeToken', {
                                      defaultValue: 'Revoke token',
                                    })}
                                    danger
                                    block
                                    icon={<StopOutlined />}
                                  >
                                    {t('portal.integrations.extension.revokeToken')}
                                  </Button>
                                </Popconfirm>
                              </>
                            ) : null}
                          </Space>
                        )}
                      />
                    </Space>
                  )
                },
              },
            ]}
            scroll={{ x: 1_040 }}
          />
          {noOnlineAgents ? (
            <Typography.Text type="secondary">
              {t('portal.integrations.extension.noAgents', {
                defaultValue: 'No online extension found. Open the extension on the RDC first.',
              })}
            </Typography.Text>
          ) : null}
          {createCommandError ? (
            <Alert type="error" showIcon title={(createCommandError as Error).message} />
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title={
          <div className={styles.sectionHeaderTitle}>
            <span>
              {t('portal.integrations.extension.commandActivity', {
                defaultValue: 'Extension command activity',
              })}
            </span>
            <span className={styles.countBadge}>{commands.length}</span>
          </div>
        }
        extra={
          <Segmented
            size="small"
            value={commandStatusFilter}
            onChange={(val) => setCommandStatusFilter(val as typeof commandStatusFilter)}
            options={[
              {
                value: 'ALL',
                label: t('portal.integrations.extension.allCommands', {
                  defaultValue: 'All commands',
                }),
              },
              {
                value: 'RUNNING',
                label: t('portal.integrations.extension.runningCommands', {
                  defaultValue: 'Running / Claimed',
                }),
              },
              {
                value: 'FAILED',
                label: t('portal.integrations.extension.failedOnly', {
                  defaultValue: 'Failed only',
                }),
              },
              {
                value: 'SUCCEEDED',
                label: t('portal.integrations.extension.succeededOnly', {
                  defaultValue: 'Succeeded',
                }),
              },
            ]}
          />
        }
        className={styles.tableCard}
      >
        <CoreDataTable
          rowKey="id"
          loading={isCommandsLoading}
          dataSource={filteredCommands}
          pagination={false}
          columns={[
            {
              title: t('portal.integrations.extension.command', { defaultValue: 'Command' }),
              dataIndex: 'type',
              width: 175,
            },
            {
              title: t('portal.integrations.extension.agentColumn'),
              width: 180,
              render: (_, command) => {
                const agent = extensionAgentById.get(command.agentId)
                if (!agent)
                  return (
                    <Typography.Text type="secondary">
                      {t('portal.integrations.extension.unknownAgent')}
                    </Typography.Text>
                  )
                const environment = agent.token?.environment
                return (
                  <Space size={6}>
                    <Typography.Text>{agent.label}</Typography.Text>
                    {environment ? (
                      <StatusTag status={EXTENSION_ENVIRONMENT_TONES[environment] ?? 'ready'}>
                        {t(`portal.integrations.extension.${environment}`, {
                          defaultValue: environment,
                        })}
                      </StatusTag>
                    ) : null}
                  </Space>
                )
              },
            },
            {
              title: t('portal.integrations.extension.status', { defaultValue: 'Status' }),
              dataIndex: 'status',
              width: 125,
              render: (status: string, command) => (
                <Space size={6}>
                  <StatusTag
                    status={
                      status === 'SUCCEEDED'
                        ? 'operational'
                        : status === 'FAILED'
                          ? 'critical'
                          : 'pending'
                    }
                  >
                    {status}
                  </StatusTag>
                  <Tooltip title={t('portal.integrations.extension.viewTaskDetails')}>
                    <Button
                      aria-label={t('portal.integrations.extension.viewTaskDetails', {
                        defaultValue: 'View task details',
                      })}
                      type="text"
                      icon={<InfoCircleOutlined />}
                      onClick={() => onSelectCommand(command)}
                    />
                  </Tooltip>
                </Space>
              ),
            },
            {
              title: t('portal.integrations.extension.nextPoll'),
              width: 105,
              render: (_, command) => {
                if (command.status === 'FAILED')
                  return t('portal.integrations.extension.notRetrying')
                if (command.status === 'SUCCEEDED')
                  return t('portal.integrations.imports.completed')
                if (command.status === 'RUNNING' || command.status === 'CLAIMED')
                  return t('portal.integrations.extension.processing')
                return nextPollLabel(extensionAgentById.get(command.agentId), now, t)
              },
            },
            {
              title: t('portal.integrations.extension.created', { defaultValue: 'Created' }),
              dataIndex: 'createdAt',
              width: 160,
              render: (value: string) => <FormattedDateTime value={value} />,
            },
          ]}
          scroll={{ x: 760 }}
        />
      </SectionCard>
      {previewShopId ? (
        <TrackingUploadPreviewModal
          shopId={previewShopId}
          canEditStatus={canUseScopedPermission(account, 'SHIPMENTS:WRITE', {
            scopeType: 'shop',
            scopeId: previewShopId,
          })}
          agentId={previewAgentId}
          onClose={() => {
            setPreviewShopId(undefined)
            setPreviewAgentId(undefined)
          }}
        />
      ) : null}
    </div>
  )
}
