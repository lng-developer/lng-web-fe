import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Modal, Space, Table } from 'antd'

import { FeedbackAlert, SearchInput } from '@/shared/ui'

import {
  fetchBeefulProducts,
  importBeefulCatalogProducts,
  type BeefulProduct,
} from '../api/vendorApi'
import { vendorKeys } from '../api/vendorKeys'
import { useCatalogSync } from '../hooks/useCatalogSync'
import { CatalogSyncErrors } from './CatalogSyncErrors'

export function BeefulCatalogSyncModal({
  vendorId,
  onClose,
}: {
  vendorId: string
  onClose: () => void
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.vendors' })
  const [selected, setSelected] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const catalog = useQuery({
    queryKey: [...vendorKeys.vendor(vendorId), 'beeful-products'],
    queryFn: ({ signal }) => fetchBeefulProducts(vendorId, signal),
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
  })
  const sync = useCatalogSync(
    () => importBeefulCatalogProducts(vendorId, selected),
    () => setSelected([]),
    onClose,
  )
  const term = search.trim().toLowerCase()
  const items =
    catalog.data?.items.filter((row) =>
      [row.id, row.name, row.brand].some((value) => value?.toLowerCase().includes(term)),
    ) ?? []

  return (
    <Modal
      open
      width={780}
      title={t('beeful.syncAction')}
      onCancel={onClose}
      onOk={() => sync.mutate()}
      okText={t('beeful.importAction', { count: selected.length })}
      confirmLoading={sync.isPending}
      okButtonProps={{ disabled: !selected.length || catalog.isFetching || catalog.isError }}
    >
      <Space orientation="vertical" size={12} style={{ width: '100%' }}>
        <FeedbackAlert type="info" title={t('beeful.priceNote')} />
        <CatalogSyncErrors result={sync.data} />
        <SearchInput value={search} onSearchChange={setSearch} placeholder={t('searchProducts')} />
        {catalog.isError ? (
          <FeedbackAlert
            type="error"
            title={t('beeful.loadFailed')}
            description={catalog.error.message}
          />
        ) : (
          <Table<BeefulProduct>
            rowKey="id"
            size="small"
            loading={catalog.isFetching}
            pagination={false}
            scroll={{ y: '48vh' }}
            dataSource={items}
            rowSelection={{
              selectedRowKeys: selected,
              preserveSelectedRowKeys: true,
              onChange: (keys) => setSelected(keys.map(String)),
            }}
            columns={[
              { title: t('beeful.style'), dataIndex: 'id', width: 100 },
              { title: t('name'), dataIndex: 'name' },
              {
                title: t('beeful.availability'),
                width: 160,
                align: 'right',
                render: (_, row) => `${row.inStock} / ${row.total}`,
              },
            ]}
          />
        )}
      </Space>
    </Modal>
  )
}
