import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Alert, Checkbox, Input, Modal, Pagination, Space, Spin } from 'antd'

import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'

import {
  fetchBurgerprintsCatalog,
  importBurgerprintsCatalogProducts,
  fetchTwinklprintCatalog,
  importTwinklprintCatalogProducts,
} from '../api/vendorApi'
import { useCatalogSync } from '../hooks/useCatalogSync'
import { CatalogSyncErrors } from './CatalogSyncErrors'

export function ProductCatalogSyncModal({
  provider,
  vendorId,
  onClose,
}: {
  provider: 'burgerprints' | 'twinklprint'
  vendorId: string
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const fetchCatalog =
    provider === 'twinklprint' ? fetchTwinklprintCatalog : fetchBurgerprintsCatalog
  const importProducts =
    provider === 'twinklprint'
      ? importTwinklprintCatalogProducts
      : importBurgerprintsCatalogProducts
  const catalog = useQuery({
    queryKey: ['vendors', vendorId, provider + '-catalog', page, search],
    queryFn: () => fetchCatalog(vendorId, page, search),
  })
  const items = catalog.data?.items ?? []
  const mutation = useCatalogSync(
    () =>
      importProducts(
        vendorId,
        items.filter((item) => selected.includes(item.id)),
      ),
    () => setSelected([]),
    onClose,
  )

  return (
    <Modal
      open
      width={960}
      title={t(`portal.vendors.${provider}.syncAction`)}
      onCancel={onClose}
      onOk={() => mutation.mutate()}
      okText={t('portal.vendors.burgerprints.importAction')}
      okButtonProps={{ disabled: !selected.length, loading: mutation.isPending }}
    >
      <CatalogSyncErrors result={mutation.data} />
      <Input.Search
        placeholder={t('portal.vendors.searchProducts')}
        allowClear
        onSearch={(value) => {
          setSearch(value.trim())
          setPage(1)
          setSelected([])
        }}
        style={{ marginBottom: 16 }}
      />
      {catalog.isLoading ? (
        <Spin />
      ) : catalog.isError ? (
        <Alert
          type="error"
          title={t('portal.vendors.burgerprints.loadFailed')}
          description={catalog.error.message}
        />
      ) : items.length === 0 ? (
        <p>{t('portal.vendors.noProducts')}</p>
      ) : (
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <Checkbox.Group
            value={selected}
            onChange={setSelected}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 12,
              maxHeight: '52vh',
              overflowY: 'auto',
            }}
          >
            {items.map((item) => (
              <Checkbox key={item.id} value={item.id}>
                <Space>
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt=""
                      width={56}
                      height={56}
                      style={{ objectFit: 'contain' }}
                    />
                  )}
                  <span>
                    <strong>{item.name}</strong>
                    <br />
                    <small>{item.sku}</small>
                  </span>
                </Space>
              </Checkbox>
            ))}
          </Checkbox.Group>
          <Space wrap>
            <span>
              {t('portal.vendors.burgerprints.selectedCount', { count: selected.length })}
            </span>
            <Pagination
              current={page}
              pageSize={DEFAULT_PAGE_SIZE}
              total={catalog.data?.pagination.total ?? 0}
              showSizeChanger={false}
              onChange={(value) => {
                setPage(value)
                setSelected([])
              }}
            />
          </Space>
        </Space>
      )}
    </Modal>
  )
}
