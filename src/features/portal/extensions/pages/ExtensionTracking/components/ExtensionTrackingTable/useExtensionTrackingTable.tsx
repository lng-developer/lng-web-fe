import { useTranslation } from 'react-i18next'
import { EyeOutlined } from '@ant-design/icons'
import { Button, Space, type TableColumnsType, Tag } from 'antd'

import { ExtensionPlatformBadge } from '@/features/portal/extensions/components/ExtensionPlatformBadge/ExtensionPlatformBadge'

export interface ShopTrackingStatus {
  readonly shopId: string
  readonly shopName: string
  readonly platform: string
  readonly agentName: string
  readonly agentId?: string
}

export const useExtensionTrackingTable = (onPreviewRow: (row: ShopTrackingStatus) => void) => {
  const { t } = useTranslation()

  const getAgentStatus = (agentId?: string) =>
    agentId
      ? { color: 'success', label: t('common.connectionStatus.ONLINE') }
      : { color: 'default', label: t('common.connectionStatus.OFFLINE') }

  const previewLabel = t('portal.extensions.tracking.actions.preview', {
    defaultValue: 'Preview Fulfillments',
  })

  const columns: TableColumnsType<ShopTrackingStatus> = [
    {
      title: t('portal.extensions.tracking.table.platform', { defaultValue: 'Platform' }),
      dataIndex: 'platform',
      key: 'platform',
      width: 120,
      render: (platform) => <ExtensionPlatformBadge platform={platform} />,
    },
    {
      title: t('portal.extensions.tracking.table.shop', { defaultValue: 'Shop' }),
      dataIndex: 'shopName',
      key: 'shopName',
    },
    {
      title: t('portal.extensions.tracking.table.botAgent', { defaultValue: 'Worker Extension' }),
      key: 'agent',
      render: (_, row) => {
        const { color, label } = getAgentStatus(row.agentId)

        return (
          <Space>
            <Tag color={color}>{label}</Tag>
            <span>{row.agentName}</span>
          </Space>
        )
      },
    },
    {
      title: t('common.actions', { defaultValue: 'Actions' }),
      key: 'actions',
      width: 180,
      render: (_, row) => (
        <Space>
          <Button size="small" icon={<EyeOutlined />} onClick={() => onPreviewRow(row)}>
            {previewLabel}
          </Button>
        </Space>
      ),
    },
  ]

  const title = t('portal.extensions.tracking.shopsTitle', {
    defaultValue: 'Stores & Extension Tracking Status',
  })

  return [{ title, columns }, {}] as const
}
