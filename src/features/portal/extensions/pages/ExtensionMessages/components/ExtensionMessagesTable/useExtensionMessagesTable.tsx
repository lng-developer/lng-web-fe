import { useTranslation } from 'react-i18next'
import { LinkOutlined } from '@ant-design/icons'
import { Button, Space, type TableColumnsType, Tag } from 'antd'

import { ExtensionPlatformBadge } from '@/features/portal/extensions/components/ExtensionPlatformBadge/ExtensionPlatformBadge'

export interface StoreMessageStatus {
  readonly shopId: string
  readonly shopName: string
  readonly platform: string
  readonly agentName: string
  readonly directUrl?: string
}

export const useExtensionMessagesTable = () => {
  const { t } = useTranslation()

  const openInboxLabel = t('portal.extensions.messages.actions.openInbox', {
    defaultValue: 'Open Store Inbox',
  })

  const columns: TableColumnsType<StoreMessageStatus> = [
    {
      title: t('portal.extensions.messages.table.platform', { defaultValue: 'Platform' }),
      dataIndex: 'platform',
      key: 'platform',
      width: 120,
      render: (platform) => <ExtensionPlatformBadge platform={platform} />,
    },
    {
      title: t('portal.extensions.messages.table.shop', { defaultValue: 'Store' }),
      dataIndex: 'shopName',
      key: 'shopName',
    },
    {
      title: t('portal.extensions.messages.table.botAgent', { defaultValue: 'Worker Extension' }),
      key: 'agent',
      render: (_, row) => (
        <Space>
          <Tag color="success">ONLINE</Tag>
          <span>{row.agentName}</span>
        </Space>
      ),
    },
    {
      title: t('common.actions', { defaultValue: 'Actions' }),
      key: 'actions',
      width: 180,
      render: (_, row) => (
        <Button
          size="small"
          icon={<LinkOutlined />}
          href={row.directUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {openInboxLabel}
        </Button>
      ),
    },
  ]

  const title = t('portal.extensions.messages.storesTitle', {
    defaultValue: 'Store Message Inboxes',
  })

  return [{ title, columns }, {}] as const
}
