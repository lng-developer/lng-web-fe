import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { ExclamationCircleOutlined, EyeOutlined, RedoOutlined } from '@ant-design/icons'
import {
  Button,
  Space,
  type TableColumnsType,
  type TablePaginationConfig,
  Tag,
  Tooltip,
  Typography,
} from 'antd'

import { ExtensionPlatformBadge } from '@/features/portal/extensions/components/ExtensionPlatformBadge/ExtensionPlatformBadge'
import type { ExtensionCommand } from '@/features/portal/integrations/api/integrationApi'
import { getExtensionCommandErrorKey } from '@/features/portal/integrations/components/extensionHelpers'
import { TableTextCell } from '@/shared/ui'

import styles from './ExtensionLogsTable.module.scss'

export interface ExtensionLogsTableProps {
  error?: ReactNode
  pagination: TablePaginationConfig | false
  commands: ExtensionCommand[]
  shopNames: ReadonlyMap<string, string>
  shopPlatforms: ReadonlyMap<string, string | undefined>
  agentLabelById: ReadonlyMap<string, string>
  isLoading: boolean
  isRetrying: boolean
  onViewDetails: (command: ExtensionCommand) => void
  onRetry?: (command: ExtensionCommand) => void
}

const statusColors = new Map<ExtensionCommand['status'], string>([
  ['SUCCEEDED', 'success'],
  ['FAILED', 'error'],
  ['RUNNING', 'processing'],
  ['CLAIMED', 'processing'],
  ['QUEUED', 'warning'],
])

export const useExtensionLogsTable = ({
  commands,
  shopNames,
  shopPlatforms,
  agentLabelById,
  isLoading,
  isRetrying,
  onViewDetails,
  onRetry,
}: ExtensionLogsTableProps) => {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'vi' ? 'vi-VN' : 'en-US'

  const rows = useMemo(
    () =>
      commands.map((command) => ({
        id: command.id,
        command,
        statusColor: statusColors.get(command.status) ?? 'default',
        statusLabel: t(`extensionCommand.statuses.${command.status}`, {
          defaultValue: command.status,
        }),
        platform: command.provider || shopPlatforms.get(command.shopId) || 'AMAZON',
        typeLabel: t(`extensionCommand.types.${command.type}`, { defaultValue: command.type }),
        shopName: shopNames.get(command.shopId) || command.shopId,
        agentLabel: agentLabelById.get(command.agentId) || command.agentId,
      })),
    [agentLabelById, commands, shopNames, shopPlatforms, t],
  )

  const labels = {
    status: t('portal.extensions.logs.table.status', { defaultValue: 'Status' }),
    platform: t('portal.extensions.logs.table.platform', { defaultValue: 'Platform' }),
    type: t('portal.extensions.logs.table.type', { defaultValue: 'Command' }),
    shop: t('portal.extensions.logs.table.shop', { defaultValue: 'Shop' }),
    agent: t('portal.extensions.logs.table.agent', { defaultValue: 'Agent Machine' }),
    result: t('portal.extensions.logs.table.result', { defaultValue: 'Execution Result' }),
    time: t('portal.extensions.logs.table.time', { defaultValue: 'Timestamp' }),
    actions: t('common.actions', { defaultValue: 'Actions' }),
    imported: t('portal.integrations.panel.imported'),
    failed: t('portal.integrations.panel.failed'),
    details: t('common.view', { defaultValue: 'Details' }),
    detailsTooltip: t('portal.extensions.logs.actions.details', {
      defaultValue: 'View command payload & response',
    }),
    retry: t('common.retry'),
    retryTooltip: t('common.retry', { defaultValue: 'Retry command' }),
  }

  const getResult = (command: ExtensionCommand) => {
    const errorMessage = command.errorMessage?.trim()
    const failedWithoutResult =
      !command.result && (command.status === 'FAILED' || command.status === 'PARTIAL_FAILED')

    if (errorMessage || failedWithoutResult) {
      const reasonKey = getExtensionCommandErrorKey(errorMessage)

      return {
        kind: 'error',
        tone: reasonKey === 'etsyImportNeedsReview' ? 'warning' : 'danger',
        label: t(`extensionCommandErrors.${reasonKey}`),
        title: reasonKey === 'seeDetails' ? errorMessage : undefined,
      } as const
    }

    if (command.result) {
      return {
        kind: 'counts',
        imported: (command.result.importedCount ?? 0).toLocaleString(locale),
        failed: command.result.failedCount
          ? command.result.failedCount.toLocaleString(locale)
          : undefined,
      } as const
    }

    return undefined
  }

  const formatTimestamp = (createdAt: string) => {
    const timestamp = new Date(createdAt)
    return {
      time: timestamp.toLocaleTimeString(locale),
      date: timestamp.toLocaleDateString(locale),
    }
  }

  const getRetryHandler = (command: ExtensionCommand) =>
    command.status === 'FAILED' && onRetry ? () => onRetry(command) : undefined

  const columns: TableColumnsType<(typeof rows)[number]> = [
    {
      title: labels.status,
      key: 'status',
      width: 120,
      render: (_, { statusColor, statusLabel }) => <Tag color={statusColor}>{statusLabel}</Tag>,
    },
    {
      title: labels.platform,
      key: 'platform',
      width: 110,
      render: (_, { platform }) => <ExtensionPlatformBadge platform={platform} />,
    },
    {
      title: labels.type,
      key: 'type',
      render: (_, { typeLabel }) => <Tag>{typeLabel}</Tag>,
    },
    {
      title: labels.shop,
      key: 'shop',
      render: (_, { shopName }) => <span>{shopName}</span>,
    },
    {
      title: labels.agent,
      key: 'agent',
      render: (_, { agentLabel }) => <span>{agentLabel}</span>,
    },
    {
      title: labels.result,
      key: 'result',
      render: (_, { command }) => {
        const result = getResult(command)

        if (result?.kind === 'error') {
          return (
            <span className={styles.errorResult}>
              <Typography.Text
                aria-hidden="true"
                className={styles.errorResultIcon}
                type={result.tone}
              >
                <ExclamationCircleOutlined />
              </Typography.Text>
              <TableTextCell
                value={result.label}
                title={result.title}
                maxWidth={240}
                maxChars={64}
                strong
              />
            </span>
          )
        }
        if (result?.kind === 'counts') {
          return (
            <div className={styles.resultCell}>
              <span>
                {labels.imported}: <b>{result.imported}</b>
              </span>
              {result.failed ? (
                <span className={styles.mutedText}>
                  {labels.failed}: {result.failed}
                </span>
              ) : null}
            </div>
          )
        }
        return <span className={styles.mutedText}>—</span>
      },
    },
    {
      title: labels.time,
      key: 'createdAt',
      width: 170,
      render: (_, { command }) => {
        const { time, date } = formatTimestamp(command.createdAt)

        return (
          <div className={styles.timeCell}>
            <span>{time}</span>
            <span className={styles.mutedText}>{date}</span>
          </div>
        )
      },
    },
    {
      title: labels.actions,
      key: 'actions',
      width: 130,
      render: (_, { command }) => {
        const retryCommand = getRetryHandler(command)

        return (
          <Space size="small">
            <Tooltip title={labels.detailsTooltip}>
              <Button size="small" icon={<EyeOutlined />} onClick={() => onViewDetails(command)}>
                {labels.details}
              </Button>
            </Tooltip>
            {retryCommand ? (
              <Tooltip title={labels.retryTooltip}>
                <Button
                  size="small"
                  icon={<RedoOutlined />}
                  aria-label={labels.retry}
                  loading={isRetrying}
                  onClick={retryCommand}
                />
              </Tooltip>
            ) : null}
          </Space>
        )
      },
    },
  ]

  return { rows, columns, isLoading }
}
