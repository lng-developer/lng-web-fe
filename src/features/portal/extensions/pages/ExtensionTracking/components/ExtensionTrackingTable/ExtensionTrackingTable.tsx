import { Table } from 'antd'

import { emptyText } from '@/features/portal/extensions/components/extensionTableEmptyText'
import { SectionCard } from '@/shared/ui'

import { type ShopTrackingStatus, useExtensionTrackingTable } from './useExtensionTrackingTable'

interface ExtensionTrackingTableProps {
  readonly rows: ShopTrackingStatus[]
  readonly onPreview: (row: ShopTrackingStatus) => void
}

export const ExtensionTrackingTable = ({ rows, onPreview }: ExtensionTrackingTableProps) => {
  const [values] = useExtensionTrackingTable(onPreview)
  const { title, columns } = values

  return (
    <SectionCard title={title}>
      <Table
        rowKey="shopId"
        columns={columns}
        dataSource={rows}
        locale={emptyText}
        pagination={false}
        size="middle"
      />
    </SectionCard>
  )
}
