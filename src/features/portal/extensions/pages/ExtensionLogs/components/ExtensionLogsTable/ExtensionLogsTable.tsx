import { CoreDataTable } from '@/app/common/CoreDataTable'
import { emptyText } from '@/features/portal/extensions/components/extensionTableEmptyText'
import { SectionCard } from '@/shared/ui'

import { type ExtensionLogsTableProps, useExtensionLogsTable } from './useExtensionLogsTable'

export const ExtensionLogsTable = (props: ExtensionLogsTableProps) => {
  const { rows, columns, isLoading } = useExtensionLogsTable(props)

  return (
    <SectionCard>
      <CoreDataTable
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={isLoading}
        emptyText={emptyText.emptyText}
        error={props.error}
        pagination={props.pagination}
        size="middle"
      />
    </SectionCard>
  )
}
