import { Table } from 'antd'

import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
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
        pagination={{ defaultPageSize: DEFAULT_PAGE_SIZE, showTotal: formatTotal }}
        size="middle"
      />
    </SectionCard>
  )
}
