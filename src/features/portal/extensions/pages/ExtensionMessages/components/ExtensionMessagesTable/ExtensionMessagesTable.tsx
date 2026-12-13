import { CoreDataTable } from '@/app/common/CoreDataTable'
import { emptyText } from '@/features/portal/extensions/components/extensionTableEmptyText'
import { SectionCard } from '@/shared/ui'

import { type StoreMessageStatus, useExtensionMessagesTable } from './useExtensionMessagesTable'

interface ExtensionMessagesTableProps {
  readonly loading: boolean
  readonly rows: StoreMessageStatus[]
}

export const ExtensionMessagesTable = ({ rows, loading }: ExtensionMessagesTableProps) => {
  const [values] = useExtensionMessagesTable()
  const { title, columns } = values

  return (
    <SectionCard title={title}>
      <CoreDataTable
        loading={loading}
        emptyText={emptyText.emptyText}
        rowKey="shopId"
        columns={columns}
        dataSource={rows}
        pagination={false}
        size="middle"
      />
    </SectionCard>
  )
}
