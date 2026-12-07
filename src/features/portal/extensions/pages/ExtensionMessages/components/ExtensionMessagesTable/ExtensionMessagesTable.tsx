import { Table } from 'antd'

import { SectionCard } from '@/shared/ui'

import { type StoreMessageStatus, useExtensionMessagesTable } from './useExtensionMessagesTable'

interface ExtensionMessagesTableProps {
  readonly rows: StoreMessageStatus[]
}

export const ExtensionMessagesTable = ({ rows }: ExtensionMessagesTableProps) => {
  const [values] = useExtensionMessagesTable()
  const { title, columns } = values

  return (
    <SectionCard title={title}>
      <Table rowKey="shopId" columns={columns} dataSource={rows} pagination={false} size="middle" />
    </SectionCard>
  )
}
