import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AppstoreOutlined,
  CloudDownloadOutlined,
  CopyOutlined,
  EditOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Button, Form, Image, Input, Modal, Select, Space, Switch, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { FeedbackAlert, FilterBar, SearchInput, StatusTag, useFeedbackToast } from '@/shared/ui'

import { updateVendorProduct, type RecordStatus, type VendorProduct } from '../api/vendorApi'
import { ALL_PRODUCTS_VENDOR_ID, vendorKeys } from '../api/vendorKeys'
import { BeefulCatalogSyncModal } from '../components/BeefulCatalogSyncModal'
import { VendorProductCostCentersPanel } from './VendorProductCostCentersPage'
import { mockVendorProducts } from './vendorProductTabMocks'
import styles from './VendorWorkspacePage.module.scss'

interface SelectOption {
  readonly value: string
  readonly label: string
}

interface VendorWorkspaceProductsTabPageProps {
  readonly canWrite: boolean
  readonly searchProducts: string
  readonly productStatus: RecordStatus | undefined
  readonly vendorFilter: string | undefined
  readonly productTypeGroupFilter: string | undefined
  readonly productsPage: number
  readonly productsPageSize: number
  readonly products: VendorProduct[] | undefined
  readonly productsLoading: boolean
  readonly productsTotal: number | undefined
  readonly productsError: unknown
  readonly refetchProducts?: () => void
  readonly vendorFilterOptions: SelectOption[]
  readonly productTypeGroupOptions: SelectOption[]
  readonly onSearchProductsChange: (value: string) => void
  readonly onVendorFilterChange: (value: string | undefined) => void
  readonly onProductTypeGroupFilterChange: (value: string | undefined) => void
  readonly onProductStatusChange: (value: RecordStatus | undefined) => void
  readonly onProductsPageChange: (page: number, pageSize: number) => void
  readonly onAddProduct: (vendorId: string) => void
  readonly onOpenProductImport: (vendorId: string | undefined) => void
  readonly onOpenMerchizeSync?: (vendorId: string) => void
  readonly isMerchizeSelected?: boolean
  readonly onOpenMangoteeSync?: (vendorId: string) => void
  readonly isMangoteeSelected?: boolean
  readonly onOpenCatalogSync?: (target: {
    vendorId: string
    provider: 'twinklprint' | 'burgerprints'
  }) => void
  readonly catalogProvider?: 'twinklprint' | 'burgerprints'
  readonly isBeefulSelected?: boolean
  readonly onOpenPrintwaySync?: (vendorId: string) => void
  readonly isPrintwaySelected?: boolean
  readonly onEditProduct: (product: VendorProduct) => void
  readonly onCloneProduct: (
    product: VendorProduct,
    input: { vendorId: string; code?: string; name?: string },
  ) => Promise<VendorProduct>
  readonly cloneVendorOptions: SelectOption[]
  readonly cloningProduct: boolean
}

export function VendorWorkspaceProductsTabPage({
  canWrite,
  searchProducts,
  productStatus,
  vendorFilter,
  productTypeGroupFilter,
  productsPage,
  productsPageSize,
  products,
  productsLoading,
  productsTotal,
  productsError,
  refetchProducts,
  vendorFilterOptions,
  productTypeGroupOptions,
  onSearchProductsChange,
  onVendorFilterChange,
  onProductTypeGroupFilterChange,
  onProductStatusChange,
  onProductsPageChange,
  onAddProduct,
  onOpenProductImport,
  onOpenMerchizeSync,
  isMerchizeSelected,
  onOpenMangoteeSync,
  isMangoteeSelected,
  onOpenCatalogSync,
  catalogProvider,
  isBeefulSelected,
  onOpenPrintwaySync,
  isPrintwaySelected,
  onEditProduct,
  onCloneProduct,
  cloneVendorOptions,
  cloningProduct,
}: VendorWorkspaceProductsTabPageProps) {
  const [beefulSyncOpen, setBeefulSyncOpen] = useState(false)
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([])
  const { t } = useTranslation()
  const can = useActionAccess()
  const canEdit = can('VENDOR_PRODUCTS:UPDATE', canWrite)
  const canCreate = can('VENDOR_PRODUCTS:CREATE', canWrite)
  const canClone = can('VENDOR_PRODUCTS:CLONE', canWrite)
  const canImport = can('VENDOR_PRODUCTS:IMPORT', canWrite)
  const canSync =
    can('VENDOR_INTEGRATIONS:IMPORT_CATALOG', canWrite) &&
    can('VENDOR_INTEGRATIONS:READ_CATALOG', true)
  const canViewCost = can('VENDOR_COST_CENTERS:LIST', canWrite)
  const navigate = useNavigate()
  const toggleProductExpand = (productId: string) => {
    setExpandedRowKeys((keys) =>
      keys.includes(productId) ? keys.filter((id) => id !== productId) : [...keys, productId],
    )
  }
  const [cloneProduct, setCloneProduct] = useState<VendorProduct>()
  const [cloneForm] = Form.useForm<{ vendorId: string; code?: string; name?: string }>()
  const useProductTabMocks = import.meta.env.VITE_USE_VENDOR_PRODUCTS_TAB_MOCKS === 'true'
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const {
    mutate: changeStatus,
    isPending,
    variables,
  } = useMutation({
    mutationFn: ({ product, status }: { product: VendorProduct; status: RecordStatus }) =>
      updateVendorProduct(product.id, { status }),
    onSuccess: (_, { product }) =>
      Promise.all(
        [...new Set([ALL_PRODUCTS_VENDOR_ID, product.vendor?.id ?? ALL_PRODUCTS_VENDOR_ID])].map(
          (id) => queryClient.invalidateQueries({ queryKey: vendorKeys.productsRoot(id) }),
        ),
      ),
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })
  const displayedProducts = useMemo(() => {
    if (!useProductTabMocks) return products

    const query = searchProducts.trim().toLowerCase()
    const matching = mockVendorProducts.filter((product) => {
      const matchesQuery =
        !query || [product.code, product.name].some((value) => value.toLowerCase().includes(query))
      const matchesStatus = !productStatus || product.status === productStatus
      return matchesQuery && matchesStatus
    })
    const offset = (productsPage - 1) * productsPageSize
    return matching.slice(offset, offset + productsPageSize)
  }, [productStatus, products, productsPage, productsPageSize, searchProducts, useProductTabMocks])
  const displayedTotal = useMemo(() => {
    if (!useProductTabMocks) return productsTotal

    const query = searchProducts.trim().toLowerCase()
    return mockVendorProducts.filter(
      (product) =>
        (!query ||
          [product.code, product.name].some((value) => value.toLowerCase().includes(query))) &&
        (!productStatus || product.status === productStatus),
    ).length
  }, [productStatus, productsTotal, searchProducts, useProductTabMocks])

  const productColumns = useMemo<TableColumnsType<VendorProduct>>(
    () => [
      {
        title: t('portal.vendors.code'),
        dataIndex: 'code',
        width: 220,
        ellipsis: true,
        onCell: () => ({ style: { maxWidth: 240 } }),
        render: (value) => <Typography.Text code>{value}</Typography.Text>,
      },
      {
        title: t('portal.vendors.name'),
        dataIndex: 'name',
        width: 340,
        ellipsis: true,
        onCell: () => ({ style: { maxWidth: 380 } }),
        render: (value) => <Typography.Text strong>{value}</Typography.Text>,
      },
      {
        title: t('portal.vendors.image'),
        dataIndex: 'imageUrl',
        width: 96,
        render: (imageUrl, row) =>
          imageUrl ? (
            <Image
              alt={row.name}
              fallback="https://placehold.co/48x48?text=Image"
              height={48}
              preview
              src={imageUrl}
              style={{ borderRadius: 6, objectFit: 'cover' }}
              width={48}
            />
          ) : (
            <Typography.Text type="secondary">{t('portal.vendors.none')}</Typography.Text>
          ),
      },
      {
        title: t('portal.vendors.vendor', { defaultValue: 'Vendor' }),
        width: 160,
        ellipsis: true,
        onCell: () => ({ style: { maxWidth: 180 } }),
        render: (_, row) =>
          row.vendor ? (
            <Space className={styles.vendorCell} orientation="vertical" size={0}>
              <Typography.Text ellipsis>{row.vendor.name}</Typography.Text>
              <Typography.Text type="secondary" ellipsis>
                {row.vendor.code}
              </Typography.Text>
            </Space>
          ) : (
            <Typography.Text type="secondary">{t('portal.vendors.none')}</Typography.Text>
          ),
      },
      {
        title: t('portal.vendors.statusLabel'),
        width: 110,
        ellipsis: true,
        onCell: () => ({ style: { maxWidth: 140 } }),
        render: (_, row) =>
          canEdit && !useProductTabMocks ? (
            <Switch
              size="small"
              checked={row.status === 'ACTIVE'}
              loading={isPending && variables?.product.id === row.id}
              disabled={isPending}
              aria-label={`${t('portal.vendors.toggleStatus')} · ${row.name}`}
              onChange={(checked) =>
                changeStatus({ product: row, status: checked ? 'ACTIVE' : 'INACTIVE' })
              }
            />
          ) : (
            <StatusTag status={row.status === 'ACTIVE' ? 'operational' : 'draft'}>
              {t(`portal.vendors.status.${row.status}`)}
            </StatusTag>
          ),
      },
      {
        title: t('portal.vendors.productsTabActions'),
        width: 96,
        render: (_, row) => (
          <Space size={4}>
            {canEdit ? (
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label={t('portal.vendors.editProduct', { name: row.name })}
                title={t('portal.vendors.editProduct', { name: row.name })}
                onClick={() => onEditProduct(row)}
              />
            ) : null}
            {canClone ? (
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                aria-label={t('portal.vendors.cloneProduct.rowAction', { name: row.name })}
                title={t('portal.vendors.cloneProduct.button')}
                onClick={() => {
                  setCloneProduct(row)
                  cloneForm.setFieldsValue({
                    vendorId: row.vendor?.id,
                    code: `${row.code}-COPY`,
                    name: `${row.name} Copy`,
                  })
                }}
              />
            ) : null}
            {canViewCost ? (
              <Button
                type={expandedRowKeys.includes(row.id) ? 'primary' : 'text'}
                ghost={expandedRowKeys.includes(row.id)}
                size="small"
                icon={<AppstoreOutlined />}
                aria-label={t('portal.vendors.manageCostCenters')}
                title={t('portal.vendors.manageCostCenters')}
                onClick={() => toggleProductExpand(row.id)}
              />
            ) : null}
          </Space>
        ),
      },
    ],
    [
      canEdit,
      canClone,
      canViewCost,
      changeStatus,
      cloneForm,
      expandedRowKeys,
      isPending,
      onEditProduct,
      t,
      useProductTabMocks,
      variables,
    ],
  )

  const statusOptions = [
    { value: 'ACTIVE', label: t('portal.vendors.status.ACTIVE') },
    { value: 'INACTIVE', label: t('portal.vendors.status.INACTIVE') },
  ]

  return (
    <>
      <div className={styles.controlsBar}>
        <div className={styles.filtersWrapper}>
          <FilterBar label={t('portal.vendors.filters.label')} contentClassName={styles.filters}>
            <SearchInput
              value={searchProducts}
              onSearchChange={(value) => {
                onSearchProductsChange(value)
              }}
              placeholder={t('portal.vendors.searchProducts')}
            />
            <Select
              allowClear
              options={vendorFilterOptions}
              placeholder={t('portal.vendors.filters.vendor')}
              value={vendorFilter}
              showSearch={{ optionFilterProp: 'label' }}
              onChange={(value) => onVendorFilterChange(value as string | undefined)}
            />
            <Select
              allowClear
              options={productTypeGroupOptions}
              placeholder={t('portal.vendors.filters.productType', {
                defaultValue: 'Product type',
              })}
              value={productTypeGroupFilter}
              showSearch={{ optionFilterProp: 'label' }}
              onChange={(value) => onProductTypeGroupFilterChange(value as string | undefined)}
            />
            <Select
              allowClear
              options={statusOptions}
              placeholder={t('portal.vendors.filters.status')}
              value={productStatus}
              onChange={(value) => onProductStatusChange(value as RecordStatus | undefined)}
            />
          </FilterBar>
        </div>
        {(canImport || canCreate || canSync) && vendorFilter ? (
          <div className={styles.actionsWrapper}>
            <Space size={8} align="center">
              {canCreate ? (
                <Button
                  icon={<PlusOutlined />}
                  type="primary"
                  onClick={() => onAddProduct(vendorFilter)}
                >
                  {t('portal.vendors.addProduct')}
                </Button>
              ) : null}
              {canImport ? (
                <Button icon={<UploadOutlined />} onClick={() => onOpenProductImport(vendorFilter)}>
                  {t('portal.vendors.importProducts')}
                </Button>
              ) : null}
              {canSync && isMerchizeSelected && onOpenMerchizeSync ? (
                <Button
                  icon={<CloudDownloadOutlined />}
                  onClick={() => onOpenMerchizeSync(vendorFilter)}
                >
                  {t('portal.vendors.merchize.syncAction')}
                </Button>
              ) : null}
              {canSync && isBeefulSelected && (
                <Button
                  icon={<CloudDownloadOutlined aria-hidden />}
                  onClick={() => setBeefulSyncOpen(true)}
                >
                  {t('portal.vendors.beeful.syncAction')}
                </Button>
              )}
              {canSync && isBeefulSelected && beefulSyncOpen && (
                <BeefulCatalogSyncModal
                  vendorId={vendorFilter}
                  onClose={() => setBeefulSyncOpen(false)}
                />
              )}
              {canSync && catalogProvider && onOpenCatalogSync ? (
                <Button
                  icon={<CloudDownloadOutlined aria-hidden />}
                  onClick={() =>
                    onOpenCatalogSync({ vendorId: vendorFilter, provider: catalogProvider })
                  }
                >
                  {t(`portal.vendors.${catalogProvider}.syncAction`)}
                </Button>
              ) : null}
              {canSync && isMangoteeSelected && onOpenMangoteeSync ? (
                <Button
                  icon={<CloudDownloadOutlined />}
                  onClick={() => onOpenMangoteeSync(vendorFilter)}
                >
                  {t('portal.vendors.mangotee.syncAction')}
                </Button>
              ) : null}
              {canSync && isPrintwaySelected && onOpenPrintwaySync ? (
                <Button
                  icon={<CloudDownloadOutlined />}
                  onClick={() => onOpenPrintwaySync(vendorFilter)}
                >
                  {t('portal.vendors.printway.syncAction')}
                </Button>
              ) : null}
            </Space>
          </div>
        ) : null}
      </div>
      <CoreDataTable
        rowKey="id"
        columns={productColumns}
        className={styles.dataTable}
        fillViewport
        scroll={{ x: 1200 }}
        dataSource={displayedProducts}
        loading={productsLoading}
        expandable={{
          columnWidth: 40,
          expandedRowKeys,
          onExpand: (expanded, row) => {
            setExpandedRowKeys((keys) =>
              expanded
                ? keys.includes(row.id)
                  ? keys
                  : [...keys, row.id]
                : keys.filter((id) => id !== row.id),
            )
          },
          expandedRowRender: (row) => (
            <VendorProductCostCentersPanel productId={row.id} initialProduct={row} embedded />
          ),
        }}
        error={
          productsError ? (
            <FeedbackAlert
              type="error"
              title={
                productsError instanceof Error
                  ? productsError.message
                  : t('portal.vendors.branchUnavailable')
              }
              action={
                <Button type="link" onClick={() => void refetchProducts?.()}>
                  {t('common.retry', { defaultValue: 'Retry' })}
                </Button>
              }
            />
          ) : undefined
        }
        pagination={{
          current: productsPage,
          pageSize: productsPageSize,
          total: displayedTotal,
          showSizeChanger: true,
          onChange: onProductsPageChange,
        }}
      />
      <Modal
        open={Boolean(cloneProduct)}
        title={t('portal.vendors.cloneProduct.title')}
        okText={t('portal.vendors.cloneProduct.action')}
        confirmLoading={cloningProduct}
        onCancel={() => setCloneProduct(undefined)}
        onOk={() =>
          void cloneForm.validateFields().then(async (values) => {
            const clonedProduct = await onCloneProduct(cloneProduct!, values)
            setCloneProduct(undefined)
            navigate(`/portal/vendors/products/${clonedProduct.id}/cost-centers`)
          })
        }
      >
        <Form form={cloneForm} layout="vertical">
          <Form.Item
            name="vendorId"
            label={t('portal.vendors.cloneProduct.targetVendor')}
            rules={[{ required: true }]}
          >
            <Select options={cloneVendorOptions} showSearch={{ optionFilterProp: 'label' }} />
          </Form.Item>
          <Form.Item
            name="code"
            label={t('portal.vendors.code')}
            rules={[{ required: true, max: 80 }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="name"
            label={t('portal.vendors.name')}
            rules={[{ required: true, max: 200 }]}
          >
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
