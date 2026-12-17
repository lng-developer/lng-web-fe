import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiOutlined, EditOutlined, ImportOutlined, PlusOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Button, Select, Space, Switch, Tag, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { FeedbackAlert, FilterBar, SearchInput, StatusTag, useFeedbackToast } from '@/shared/ui'

import { updateVendor, type RecordStatus, type Vendor } from '../api/vendorApi'
import { vendorKeys } from '../api/vendorKeys'
import styles from './VendorWorkspacePage.module.scss'

interface VendorWorkspaceVendorsTabPageProps {
  readonly canWrite: boolean
  readonly searchVendors: string
  readonly vendorStatus?: RecordStatus
  readonly vendorsPage: number
  readonly vendorsPageSize: number
  readonly vendors: Vendor[] | undefined
  readonly vendorsLoading: boolean
  readonly vendorsTotal: number | undefined
  readonly vendorsError: unknown
  readonly refetchVendors?: () => void
  readonly onSearchVendorsChange: (value: string) => void
  readonly onVendorStatusChange: (value: RecordStatus | undefined) => void
  readonly onVendorsPageChange: (page: number, pageSize: number) => void
  readonly onAddVendor: () => void
  readonly onOpenCatalogImport: () => void
  readonly onEditVendor: (vendor: Vendor) => void
  readonly onOpenIntegration: (vendor: Vendor) => void
}

const fulfillmentTypeColors = {
  POD: 'purple',
  FBM: 'blue',
  FBA: 'green',
  DROPSHIP: 'orange',
  CUSTOM: 'cyan',
} satisfies Record<string, string>

export function VendorWorkspaceVendorsTabPage({
  canWrite,
  searchVendors,
  vendorStatus,
  vendorsPage,
  vendorsPageSize,
  vendors,
  vendorsLoading,
  vendorsTotal,
  vendorsError,
  refetchVendors,
  onSearchVendorsChange,
  onVendorStatusChange,
  onVendorsPageChange,
  onAddVendor,
  onOpenCatalogImport,
  onEditVendor,
  onOpenIntegration,
}: VendorWorkspaceVendorsTabPageProps) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const canEdit = can('VENDORS:UPDATE', canWrite)
  const canConfigure = can('VENDOR_INTEGRATIONS:READ_CONFIG', canWrite)
  const canImport = can('VENDOR_TEMPLATES:IMPORT', canWrite)
  const canCreate = can('VENDORS:CREATE', canWrite)
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const {
    mutate: changeStatus,
    isPending,
    variables,
  } = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RecordStatus }) =>
      updateVendor(id, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: vendorKeys.lists() }),
    onError: (error) => showFeedbackToast('error', t('actionFeedback.failed'), error.message),
  })

  const vendorColumns = useMemo<TableColumnsType<Vendor>>(
    () => [
      {
        title: t('portal.vendors.code'),
        dataIndex: 'code',
        width: 140,
        ellipsis: true,
        render: (value) => <Typography.Text code>{value}</Typography.Text>,
      },
      {
        title: t('portal.vendors.name'),
        dataIndex: 'name',
        width: 220,
        ellipsis: true,
        render: (value) => <Typography.Text strong>{value}</Typography.Text>,
      },
      {
        title: t('portal.vendors.fulfillmentType'),
        dataIndex: 'fulfillmentType',
        width: 130,
        ellipsis: true,
        render: (value: Vendor['fulfillmentType']) =>
          value ? <Tag color={fulfillmentTypeColors[value]}>{value}</Tag> : null,
      },
      {
        title: t('portal.vendors.providerKey'),
        dataIndex: 'providerKey',
        width: 170,
        ellipsis: true,
        render: (value) =>
          value ? (
            <Tag color="processing">{value}</Tag>
          ) : (
            <Typography.Text type="secondary">{t('portal.vendors.none')}</Typography.Text>
          ),
      },
      {
        title: t('portal.vendors.statusLabel'),
        dataIndex: 'status',
        width: 110,
        ellipsis: true,
        render: (status: RecordStatus, vendor) =>
          canEdit ? (
            <Switch
              size="small"
              checked={status === 'ACTIVE'}
              loading={isPending && variables?.id === vendor.id}
              disabled={isPending}
              aria-label={`${t('portal.vendors.toggleStatus')} · ${vendor.name}`}
              onChange={(checked) =>
                changeStatus({ id: vendor.id, status: checked ? 'ACTIVE' : 'INACTIVE' })
              }
            />
          ) : (
            <StatusTag status={status === 'ACTIVE' ? 'operational' : 'draft'}>
              {t(`portal.vendors.status.${status}`)}
            </StatusTag>
          ),
      },
      {
        title: t('portal.vendors.vendorsTabActions'),
        width: 190,
        render: (_, vendor) => (
          <Space size={4}>
            {canEdit ? (
              <Button
                type="text"
                size="small"
                icon={<EditOutlined />}
                aria-label={t('portal.vendors.editVendor', { name: vendor.name })}
                title={t('portal.vendors.editVendor', { name: vendor.name })}
                onClick={() => onEditVendor(vendor)}
              />
            ) : null}
            {canConfigure ? (
              <Button
                type="text"
                size="small"
                icon={<ApiOutlined />}
                aria-label={t('portal.vendors.configureIntegration', { name: vendor.name })}
                title={t('portal.vendors.configureIntegration', { name: vendor.name })}
                onClick={() => onOpenIntegration(vendor)}
              />
            ) : null}
          </Space>
        ),
      },
    ],
    [canEdit, canConfigure, changeStatus, isPending, onEditVendor, onOpenIntegration, t, variables],
  )

  const statusOptions = [
    { value: 'ACTIVE', label: t('portal.vendors.status.ACTIVE') },
    { value: 'INACTIVE', label: t('portal.vendors.status.INACTIVE') },
  ]

  return (
    <>
      <div className={styles.controlsBar}>
        <div className={styles.filtersWrapper}>
          <FilterBar
            bordered={false}
            label={t('portal.vendors.filters.label')}
            contentClassName={styles.filters}
          >
            <SearchInput
              value={searchVendors}
              onSearchChange={(value) => {
                onSearchVendorsChange(value)
              }}
              placeholder={t('portal.vendors.searchVendors')}
            />
            <Select
              allowClear
              options={statusOptions}
              placeholder={t('portal.vendors.filters.status')}
              value={vendorStatus}
              onChange={(value) => onVendorStatusChange(value as RecordStatus | undefined)}
            />
          </FilterBar>
        </div>
        {canImport || canCreate ? (
          <div className={styles.actionsWrapper}>
            {canImport ? (
              <Button icon={<ImportOutlined />} onClick={onOpenCatalogImport}>
                {t('portal.vendors.catalogImport.title')}
              </Button>
            ) : null}
            {canCreate ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={onAddVendor}>
                {t('portal.vendors.addVendor')}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
      <CoreDataTable
        rowKey="id"
        columns={vendorColumns}
        className={styles.dataTable}
        fillViewport
        scroll={{ x: 1200 }}
        dataSource={vendors}
        loading={vendorsLoading}
        error={
          vendorsError ? (
            <FeedbackAlert
              type="error"
              title={
                vendorsError instanceof Error
                  ? vendorsError.message
                  : t('portal.vendors.unavailable')
              }
              action={
                <Button type="link" onClick={() => void refetchVendors?.()}>
                  {t('common.retry', { defaultValue: 'Retry' })}
                </Button>
              }
            />
          ) : undefined
        }
        pagination={{
          current: vendorsPage,
          pageSize: vendorsPageSize,
          total: vendorsTotal,
          showSizeChanger: true,
          onChange: onVendorsPageChange,
        }}
      />
    </>
  )
}
