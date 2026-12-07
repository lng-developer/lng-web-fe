import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { EyeOutlined } from '@ant-design/icons'
import { Button, Space, type TableColumnsType, Typography } from 'antd'

import { ExtensionPlatformBadge } from '@/features/portal/extensions/components/ExtensionPlatformBadge/ExtensionPlatformBadge'
import { DATA_COLORS, StatusPill } from '@/shared/ui'

export interface ShopTrackingStatus {
  readonly key: string
  readonly shopId: string
  readonly shopName: string
  readonly platform: 'AMAZON' | 'ETSY'
  readonly agentName?: string
  readonly agentId?: string
}

export const useExtensionTrackingTable = (onPreviewRow: (row: ShopTrackingStatus) => void) => {
  const { t } = useTranslation()

  const columns = useMemo<TableColumnsType<ShopTrackingStatus>>(
    () => [
      {
        title: t('portal.extensions.tracking.table.shop'),
        dataIndex: 'shopName',
        align: 'left',
        width: '32%',
        onHeaderCell: () => ({ className: 'ant-table-cell-align-left' }),
        render: (name: string) => <Typography.Text strong>{name}</Typography.Text>,
      },
      {
        title: t('portal.extensions.tracking.table.platform'),
        dataIndex: 'platform',
        width: '15%',
        render: (platform: ShopTrackingStatus['platform']) => (
          <ExtensionPlatformBadge platform={platform} />
        ),
      },
      {
        title: t('portal.extensions.tracking.table.botAgent'),
        key: 'agent',
        align: 'left',
        width: '33%',
        onHeaderCell: () => ({ className: 'ant-table-cell-align-left' }),
        render: (_, row) => (
          <Space wrap size={8}>
            <StatusPill
              title={t(
                row.agentId ? 'common.connectionStatus.ONLINE' : 'common.connectionStatus.OFFLINE',
              )}
              color={row.agentId ? DATA_COLORS.success : DATA_COLORS.title}
            />
            {row.agentName && <Typography.Text type="secondary">{row.agentName}</Typography.Text>}
          </Space>
        ),
      },
      {
        title: t('common.actions'),
        key: 'actions',
        width: '20%',
        render: (_, row) => (
          <Button size="small" icon={<EyeOutlined aria-hidden />} onClick={() => onPreviewRow(row)}>
            {t('portal.extensions.tracking.actions.preview')}
          </Button>
        ),
      },
    ],
    [onPreviewRow, t],
  )

  return [{ columns }, {}] as const
}
