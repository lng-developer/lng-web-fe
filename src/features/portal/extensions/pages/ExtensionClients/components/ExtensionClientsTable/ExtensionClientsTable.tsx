import { CoreDataTable } from '@/app/common/CoreDataTable'
import { emptyText } from '@/features/portal/extensions/components/extensionTableEmptyText'
import { SectionCard } from '@/shared/ui'

import {
  type ExtensionClientsTableProps,
  useExtensionClientsTable,
} from './useExtensionClientsTable'

export const ExtensionClientsTable = (props: ExtensionClientsTableProps) => {
  const { rows, columns, isLoading } = useExtensionClientsTable(props)

  return (
    <SectionCard>
      <CoreDataTable
        key={rows.length}
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={isLoading}
        emptyText={emptyText.emptyText}
        size="middle"
      />
    </SectionCard>
  )
}
