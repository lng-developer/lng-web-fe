import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Checkbox, Empty, Image, Input, Modal, Pagination, Space, Spin } from 'antd'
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
      title="Đồng bộ sản phẩm BurgerPrints"
      onCancel={onClose}
      onOk={() => mutation.mutate()}
      okText="Nhập sản phẩm đã chọn"
      okButtonProps={{ disabled: !selected.length, loading: mutation.isPending }}
    >
      <p>Chọn base để nhập các biến thể SKU và giá từ BurgerPrints.</p>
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
        <Empty description="Không tìm thấy sản phẩm" />
      ) : (
        <Space direction="vertical" style={{ width: '100%' }}>
          {items.map((item) => (
            <Checkbox
              key={item.id}
              checked={selected.includes(item.id)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, item.id]
                    : selected.filter((id) => id !== item.id),
                )
              }
            >
              <Space>
                <Image
                  src={item.imageUrl || undefined}
                  width={56}
                  height={56}
                  preview={false}
                  style={{ objectFit: 'contain' }}
                  fallback="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs="
                />{' '}
                {item.sku} — {item.name}
              </Space>
            </Checkbox>
          ))}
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
        </Space>
      )}
    </Modal>
  )
}
