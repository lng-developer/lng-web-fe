import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import {
  CopyOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SyncOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { Button, Checkbox, Space, Switch, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { hasAnyPermission, useActionAccess } from '@/shared/auth/permissions'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  CopyableSku,
  FilterBar,
  SearchInput,
  StatusTag,
  TableTextCell,
  useDebouncedValue,
  useFeedbackToast,
} from '@/shared/ui'

import {
  cloneVendorCostCenter,
  getVendorProduct,
  listVendorCostCenters,
  syncVendorProduct,
  updateVendorCostCenter,
  type VendorCostCenter,
  type VendorProduct,
} from '../api/vendorApi'
import { vendorKeys } from '../api/vendorKeys'
import { VendorCsvImportModal } from '../components/VendorCsvImportModal'
import { VendorCostCenterEditorModal } from './VendorCostCenterEditorModal'
import styles from './VendorWorkspacePage.module.scss'

const PAGE_SIZE = DEFAULT_PAGE_SIZE

const formatMoney = (value?: number | null, currency = 'USD') => {
  if (value == null) return '—'
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value / 100)
}

export interface VendorProductCostCentersPanelProps {
  readonly productId?: string
  readonly initialProduct?: VendorProduct
  readonly embedded?: boolean
}

export function VendorProductCostCentersPanel({
  productId,
  initialProduct,
  embedded = false,
}: VendorProductCostCentersPanelProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const can = useActionAccess()
  const canWrite = hasAnyPermission(['VENDORS:WRITE'], { globalOnly: true })
  const canImport = can('VENDOR_COST_CENTERS:IMPORT', canWrite, { scopeType: 'global' })
  const [importOpen, setImportOpen] = useState(false)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 250)
  const [page, setPage] = useState(1)
  const [selectedCostCenter, setSelectedCostCenter] = useState<VendorCostCenter>()
  const [editingCostCenter, setEditingCostCenter] = useState<VendorCostCenter>()
  const [isCreating, setIsCreating] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const { mutate: cloneCostCenter, isPending: cloningCostCenter } = useMutation({
    mutationFn: (costCenterId: string) => cloneVendorCostCenter(productId!, costCenterId),
    onSuccess: (costCenter) => {
      setEditingCostCenter(costCenter)
      setIsEditing(true)
      setIsCreating(false)
      void costCenters.refetch()
    },
  })
  const toast = useFeedbackToast()
  const [paidProduct, setPaidProduct] = useState<string>()
  const [paidSleeveProduct, setPaidSleeveProduct] = useState<string>()
  const sync = useMutation({
    mutationFn: () =>
      syncVendorProduct(productId!, {
        usePaidSecondSide: paidProduct === productId,
        usePaidSleeveArea: paidSleeveProduct === productId,
      }),
    onSuccess: ({ updated, total, missing }) => {
      setPaidProduct(undefined)
      setPaidSleeveProduct(undefined)
      void costCenters.refetch()
      if (isBeeful) {
        void product.refetch()
        toast('success', t('portal.vendors.beeful.synced', { count: total }))
        return
      }
      toast(
        missing?.length ? 'warning' : 'success',
        t('portal.vendors.syncedPrices', { updated, total }),
      )
    },
    onError: (error) => toast('error', t('actionFeedback.failed'), error.message),
  })
  const toggleStatus = useMutation({
    mutationFn: ({
      costCenterId,
      status,
    }: {
      costCenterId: string
      status: 'ACTIVE' | 'INACTIVE'
    }) => updateVendorCostCenter(productId!, costCenterId, { status }),
    onSuccess: () => void costCenters.refetch(),
  })

  const isModalOpen = isCreating || isEditing
  const modalItem = isEditing ? (editingCostCenter ?? selectedCostCenter) : undefined

  const closeModal = () => {
    setIsCreating(false)
    setIsEditing(false)
    setEditingCostCenter(undefined)
  }

  const product = useQuery({
    queryKey: productId
      ? vendorKeys.product(productId)
      : ['portal', 'vendors', 'products', 'missing'],
    queryFn: () => getVendorProduct(productId!),
    initialData: initialProduct,
    enabled:
      Boolean(productId) &&
      !initialProduct &&
      can('VENDOR_PRODUCTS:READ', true, { scopeType: 'global' }),
    retry: false,
  })

  const params = useMemo(
    () => ({ limit: PAGE_SIZE, page, q: debouncedSearch.trim() || undefined }),
    [page, debouncedSearch],
  )
  const isBeeful =
    product.data?.vendor?.providerKey === 'BEEFUL' || product.data?.vendor?.code === 'BEEFUL'
  const costCenters = useQuery({
    queryKey: productId
      ? vendorKeys.costCenters(productId, params)
      : ['portal', 'vendors', 'cost-centers', 'missing'],
    queryFn: ({ signal, queryKey }) =>
      listVendorCostCenters(
        productId!,
        isBeeful && queryClient.getQueryState(queryKey)?.isInvalidated
          ? { ...params, freshStock: true }
          : params,
        signal,
      ),
    enabled: Boolean(productId),
    retry: false,
  })

  const columns = useMemo<TableColumnsType<VendorCostCenter>>(
    () => [
      {
        title: t('portal.vendors.code'),
        dataIndex: 'code',
        width: isBeeful ? '14%' : '24%',
        render: (value) => <TableTextCell code value={value} />,
      },
      {
        title: t('portal.vendors.name'),
        dataIndex: 'name',
        width: '24%',
        render: (value) => <TableTextCell value={value} />,
      },
      {
        title: t('portal.vendors.sku', { defaultValue: 'SKU' }),
        dataIndex: 'sku',
        width: '13%',
        render: (value) =>
          value ? (
            <CopyableSku value={value} />
          ) : (
            <Typography.Text type="secondary">{t('portal.vendors.none')}</Typography.Text>
          ),
      },
      ...(isBeeful
        ? [
            {
              title: t('portal.vendors.beeful.stock'),
              dataIndex: 'stock',
              width: '10%',
              render: (stock: number | null | undefined) =>
                stock == null ? (
                  <StatusTag status="warning">{t('portal.vendors.beeful.unknown')}</StatusTag>
                ) : stock === 0 ? (
                  <StatusTag status="critical">{t('portal.vendors.beeful.outOfStock')}</StatusTag>
                ) : (
                  <StatusTag status="operational">{stock}</StatusTag>
                ),
            },
          ]
        : []),
      {
        title: t('portal.vendors.baseCostAmount'),
        width: '15%',
        render: (_, row) =>
          row.priceMissing ? (
            <StatusTag status="warning">{t('portal.vendors.beeful.missing')}</StatusTag>
          ) : row.baseCostAmount == null ? (
            <Typography.Text type="secondary">{t('portal.vendors.none')}</Typography.Text>
          ) : (
            formatMoney(row.baseCostAmount, row.currency || 'USD')
          ),
      },
      {
        title: t('portal.vendors.statusLabel'),
        width: '10%',
        render: (_, row) =>
          can('VENDOR_COST_CENTERS:UPDATE', canWrite) ? (
            <Switch
              size="small"
              checked={row.status === 'ACTIVE'}
              loading={toggleStatus.isPending && toggleStatus.variables?.costCenterId === row.id}
              aria-label={t('portal.vendors.toggleStatus', { defaultValue: 'Toggle status' })}
              onChange={(checked) =>
                toggleStatus.mutate({
                  costCenterId: row.id,
                  status: checked ? 'ACTIVE' : 'INACTIVE',
                })
              }
            />
          ) : (
            <StatusTag status={row.status === 'ACTIVE' ? 'operational' : 'draft'}>
              {t(`portal.vendors.status.${row.status}`)}
            </StatusTag>
          ),
      },
      {
        title: t('portal.vendors.costCenterActions'),
        width: '10%',
        render: (_, row) =>
          can('VENDOR_COST_CENTERS:LIST', canWrite) ? (
            <Space size={4}>
              <Button
                type="text"
                size="small"
                icon={<EyeOutlined />}
                aria-label={t('portal.vendors.viewCostCenter', { name: row.name })}
                title={t('portal.vendors.viewCostCenter', { name: row.name })}
                onClick={() => {
                  if (selectedCostCenter?.id === row.id) {
                    setSelectedCostCenter(undefined)
                  } else {
                    setSelectedCostCenter(row)
                  }
                }}
              />
              {can('VENDOR_COST_CENTERS:CLONE', canWrite) ? (
                <Button
                  type="text"
                  size="small"
                  icon={<CopyOutlined />}
                  aria-label={t('portal.vendors.cloneCostCenter', { name: row.name })}
                  title={t('portal.vendors.cloneCostCenter', { name: row.name })}
                  loading={cloningCostCenter}
                  onClick={() => cloneCostCenter(row.id)}
                />
              ) : null}
              {can('VENDOR_COST_CENTERS:UPDATE', canWrite) ? (
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  aria-label={t('portal.vendors.editCostCenter', { name: row.name })}
                  title={t('portal.vendors.editCostCenter', { name: row.name })}
                  onClick={() => {
                    setEditingCostCenter(row)
                    setIsEditing(true)
                    setIsCreating(false)
                  }}
                />
              ) : null}
            </Space>
          ) : null,
      },
    ],
    [
      isBeeful,
      can,
      canWrite,
      cloneCostCenter,
      cloningCostCenter,
      selectedCostCenter?.id,
      t,
      toggleStatus,
    ],
  )

  const error = product.error ?? costCenters.error

  const content = (
    <div
      className={
        embedded
          ? styles.embeddedCostCentersPanel
          : `${styles.workspaceSection} ${styles.costCentersSection}`
      }
    >
      <div className={styles.controlsBar}>
        <div className={styles.filtersWrapper}>
          <FilterBar
            bordered={!embedded}
            label={t('portal.vendors.filters.label')}
            contentClassName={styles.filters}
          >
            <SearchInput
              value={search}
              onSearchChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder={t('portal.vendors.searchCostCenters')}
            />
          </FilterBar>
        </div>
        {isBeeful && productId && (
          <Button
            size={embedded ? 'small' : 'middle'}
            loading={costCenters.isFetching}
            onClick={() =>
              void queryClient.invalidateQueries({
                queryKey: vendorKeys.costCentersRoot(productId),
              })
            }
          >
            {t('portal.vendors.beeful.checkStock')}
          </Button>
        )}
        {canImport ||
        can('VENDOR_COST_CENTERS:CREATE', canWrite) ||
        can('VENDOR_PRODUCTS:SYNC', canWrite) ? (
          <div className={styles.actionsWrapper}>
            {can('VENDOR_PRODUCTS:SYNC', canWrite) &&
              (product.data?.vendor?.providerKey || product.data?.vendor?.code) ===
                'TWINKLPRINT' && (
                <Space wrap>
                  <Checkbox
                    disabled={sync.isPending}
                    checked={paidProduct === productId}
                    onChange={(e) => setPaidProduct(e.target.checked ? productId : undefined)}
                  >
                    {t('portal.vendors.twinklprint.paid')}
                  </Checkbox>
                  <Checkbox
                    disabled={sync.isPending}
                    checked={paidSleeveProduct === productId}
                    onChange={(e) => setPaidSleeveProduct(e.target.checked ? productId : undefined)}
                  >
                    {t('portal.vendors.twinklprint.paidSleeve')}
                  </Checkbox>
                </Space>
              )}
            {can('VENDOR_PRODUCTS:SYNC', canWrite) ? (
              <Button
                size={embedded ? 'small' : 'middle'}
                icon={<SyncOutlined />}
                loading={sync.isPending}
                disabled={!product.data}
                onClick={() => sync.mutate()}
              >
                {isBeeful ? t('portal.vendors.beeful.syncStock') : t('portal.vendors.syncPrices')}
              </Button>
            ) : null}
            {canImport && productId && (
              <Button
                size={embedded ? 'small' : 'middle'}
                icon={<UploadOutlined />}
                onClick={() => setImportOpen(true)}
              >
                {t('portal.vendors.importCostCenters')}
              </Button>
            )}
            {can('VENDOR_COST_CENTERS:CREATE', canWrite) ? (
              <Button
                size={embedded ? 'small' : 'middle'}
                type="primary"
                icon={<PlusOutlined />}
                disabled={!product.data}
                onClick={() => {
                  setEditingCostCenter(undefined)
                  setIsCreating(true)
                  setIsEditing(false)
                }}
              >
                {t('portal.vendors.addCostCenter')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <CoreDataTable
        fillViewport={!embedded}
        viewportBottomGap={embedded ? undefined : 16}
        size={embedded ? 'small' : 'middle'}
        rowKey="id"
        className={styles.dataTable}
        tableLayout="fixed"
        columns={columns}
        dataSource={costCenters.data?.items}
        loading={product.isLoading || costCenters.isLoading}
        scroll={embedded ? { x: '100%', y: 360 } : { x: '100%' }}
        error={
          error ? (
            <Typography.Text type="danger">
              {error instanceof Error ? error.message : t('portal.vendors.branchUnavailable')}
            </Typography.Text>
          ) : undefined
        }
        expandable={{
          columnWidth: '4%',
          expandedRowKeys: selectedCostCenter ? [selectedCostCenter.id] : [],
          onExpand: (expanded, row) => {
            if (expanded) {
              setSelectedCostCenter(row)
            } else {
              setSelectedCostCenter(undefined)
            }
          },
          expandedRowRender: (row) =>
            selectedCostCenter?.id === row.id && product.data ? (
              <VendorCostCenterEditorModal
                item={row}
                isBurgerPrints={
                  (product.data.vendor?.providerKey || product.data.vendor?.code) === 'BURGERPRINTS'
                }
                mode="inline"
                open
                productId={product.data.id}
                vendorId={product.data.vendor?.id ?? ''}
                readOnly={!isEditing}
                onEdit={() => setIsEditing(true)}
                onCancel={() => {
                  setSelectedCostCenter(undefined)
                  setIsEditing(false)
                }}
                onSaved={(costCenter) => {
                  setSelectedCostCenter(costCenter)
                  setIsEditing(false)
                }}
              />
            ) : null,
        }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: costCenters.data?.pagination.total,
          onChange: (nextPage) => setPage(nextPage),
          showSizeChanger: false,
        }}
      />
      {canImport && importOpen && productId && (
        <VendorCsvImportModal
          key={productId}
          target={{
            kind: 'costCenter',
            productId,
            vendorId: product.data?.vendor?.id ?? '',
            productName: product.data?.name ?? productId,
          }}
          onClose={() => setImportOpen(false)}
        />
      )}
      {isModalOpen && product.data ? (
        <VendorCostCenterEditorModal
          item={modalItem}
          open={isModalOpen}
          productId={product.data.id}
          vendorId={product.data.vendor?.id ?? ''}
          onCancel={closeModal}
          onSaved={(costCenter) => {
            closeModal()
            if (selectedCostCenter?.id === costCenter.id) {
              setSelectedCostCenter(costCenter)
            }
            void costCenters.refetch()
          }}
        />
      ) : null}
    </div>
  )

  if (embedded) return content

  return <section className={`${styles.page} ${styles.costCentersPage}`}>{content}</section>
}

export function VendorProductCostCentersPage() {
  const { productId } = useParams<{ productId: string }>()
  return <VendorProductCostCentersPanel productId={productId} />
}
