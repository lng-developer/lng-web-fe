import { Table } from 'antd'

import { SectionCard } from '@/shared/ui'

import {
  type ExtensionClientsTableProps,
  useExtensionClientsTable,
} from './useExtensionClientsTable'

export const ExtensionClientsTable = (props: ExtensionClientsTableProps) => {
  const [values, handles] = useExtensionClientsTable(props)
  const { rows, columns, isLoading } = values
  const { formatTotal } = handles

  return (
    <SectionCard>
      <Table
        rowKey="id"
        columns={columns}
        dataSource={rows}
        loading={isLoading}
        pagination={{ pageSize: 15, showTotal: formatTotal }}
        size="middle"
      />
    </SectionCard>
  )
}
