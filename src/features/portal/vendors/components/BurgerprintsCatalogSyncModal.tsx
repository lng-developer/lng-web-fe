import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Checkbox, Input, Modal, Pagination, Space, Spin } from 'antd'
import { useFeedbackToast } from '@/shared/ui'
import { fetchBurgerprintsCatalog, importBurgerprintsCatalogProducts } from '../api/vendorApi'
import { vendorKeys } from '../api/vendorKeys'

export function BurgerprintsCatalogSyncModal({
  vendorId,
  onClose,
}: {
  vendorId: string
  onClose: () => void
}) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const catalog = useQuery({
    queryKey: ['vendors', vendorId, 'burgerprints-catalog', page, search],
    queryFn: () => fetchBurgerprintsCatalog(vendorId, page, search),
  })
  const items = catalog.data?.items ?? []
  const mutation = useMutation({
    mutationFn: () =>
      importBurgerprintsCatalogProducts(
        vendorId,
        items.filter((item) => selected.includes(item.id)),
      ),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: vendorKeys.all })
      if (result.failed?.length) {
        toast('error', 'Một số sản phẩm chưa được nhập', result.failed.join('; '))
        return
      }
      toast(
        'success',
        `Đã nhập ${result.createdProducts} sản phẩm và ${result.createdCostCenters} biến thể`,
      )
      setSelected([])
      onClose()
    },
    onError: (error: Error) =>
      toast('error', 'Không thể nhập sản phẩm BurgerPrints', error.message),
  })
  return (
    <Modal
      open
      width={960}
      title="Đồng bộ sản phẩm BurgerPrints"
      onCancel={onClose}
      onOk={() => mutation.mutate()}
      okText="Nhập sản phẩm đã chọn"
      okButtonProps={{ disabled: !selected.length, loading: mutation.isPending }}
    >
      <p style={{ color: '#667085', marginTop: 0 }}>Chọn sản phẩm để nhập SKU, màu, size và giá.</p>
      <Input.Search
        placeholder="Tìm theo tên hoặc mã sản phẩm"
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
          message="Không thể tải sản phẩm BurgerPrints"
          description={catalog.error.message}
        />
      ) : items.length === 0 ? (
        <p>Không tìm thấy sản phẩm</p>
      ) : (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
              gap: 12,
              maxHeight: 'min(52vh, 520px)',
              overflowY: 'auto',
              padding: 2,
            }}
          >
            {items.map((item) => (
              <Checkbox
                key={item.id}
                checked={selected.includes(item.id)}
                style={{
                  margin: 0,
                  padding: 12,
                  border: `1px solid ${selected.includes(item.id) ? '#1677ff' : '#e8e8e8'}`,
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'flex-start',
                  background: selected.includes(item.id) ? '#f0f7ff' : '#fff',
                }}
                onChange={(event) =>
                  setSelected(
                    event.target.checked
                      ? [...selected, item.id]
                      : selected.filter((id) => id !== item.id),
                  )
                }
              >
                <Space align="start" size={12}>
                  <img
                    src={item.imageUrl || undefined}
                    alt=""
                    width={80}
                    height={80}
                    style={{ objectFit: 'contain', borderRadius: 6, background: '#f7f8fa' }}
                  />
                  <span style={{ display: 'block', lineHeight: 1.45 }}>
                    <strong>{item.name}</strong>
                    <br />
                    <span style={{ color: '#667085', fontSize: 12 }}>{item.sku}</span>
                  </span>
                </Space>
              </Checkbox>
            ))}
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span>Đã chọn {selected.length} sản phẩm</span>
            <Pagination
              current={page}
              pageSize={20}
              total={catalog.data?.pagination.total ?? 0}
              showSizeChanger={false}
              onChange={(value) => {
                setPage(value)
                setSelected([])
              }}
            />
          </div>
        </Space>
      )}
    </Modal>
  )
}
