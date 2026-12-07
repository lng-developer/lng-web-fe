import { Table } from 'antd'

import { emptyText } from '@/features/portal/extensions/components/extensionTableEmptyText'
import { SectionCard } from '@/shared/ui'

import { type ExtensionLogsTableProps, useExtensionLogsTable } from './useExtensionLogsTable'

export const ExtensionLogsTable = (props: ExtensionLogsTableProps) => {
  const [values, handles] = useExtensionLogsTable(props)
  const { rows, columns, isLoading } = values
  const { formatTotal } = handles

  return (
    <SectionCard>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={isLoading}
        locale={emptyText}
        pagination={{
          pageSize: 15,
          showTotal: formatTotal,
        }}
        size="middle"
      />
    </SectionCard>
  )
}
