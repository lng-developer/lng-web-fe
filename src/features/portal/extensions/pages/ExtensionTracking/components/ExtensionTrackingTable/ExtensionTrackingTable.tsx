import { CoreDataTable, type CoreDataTableProps } from '@/app/common/CoreDataTable'
import { emptyText } from '@/features/portal/extensions/components/extensionTableEmptyText'

import { type ShopTrackingStatus, useExtensionTrackingTable } from './useExtensionTrackingTable'

interface ExtensionTrackingTableProps extends Pick<
  CoreDataTableProps<ShopTrackingStatus>,
  'error' | 'fillViewport' | 'loading' | 'pagination' | 'toolbar'
> {
  readonly rows: ShopTrackingStatus[]
  readonly onPreview: (row: ShopTrackingStatus) => void
}

export const ExtensionTrackingTable = ({
  rows,
  onPreview,
  ...tableProps
}: ExtensionTrackingTableProps) => {
  const [values] = useExtensionTrackingTable(onPreview)
  const { columns } = values

  return (
    <CoreDataTable
      {...tableProps}
      rowKey="key"
      columns={columns}
      dataSource={rows}
      emptyText={emptyText.emptyText}
      tableLayout="fixed"
      scroll={{ x: 760 }}
    />
  )
}
