import { ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { EditOutlined } from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Button, Empty, Select, Tooltip, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { isRecordStatus, useRecordStatusMutation } from '@/shared/hooks/useRecordStatusMutation'
import { FilterBar, FormattedDateTime, SearchInput, StatusSwitch, StatusTag } from '@/shared/ui'

import {
  type Shop,
  type ShopListParams,
  type ShopStatus,
  updateShopStatus,
} from '../../api/shopApi'
import { shopKeys } from '../../api/shopKeys'
import styles from '../ShopWorkspacePage.module.scss'
import { canWriteShop, SHOP_STATUSES } from '../useShopWorkspacePage'

function statusTone(status: ShopStatus) {
  return status === 'ACTIVE' ? 'operational' : status === 'INACTIVE' ? 'cancelled' : 'warning'
}

export function ShopWorkspaceTable({
  account,
  lookupOnly,
  canWriteAnyShop,
  data,
  loading,
  params,
  search,
  onClearFilters,
  onEditShop,
  onPageChange,
  onSearchChange,
  onStatusChange,
  actions,
}: {
  account: CurrentAccount
  lookupOnly: boolean
  canWriteAnyShop: boolean
  data?: { items: Shop[]; pagination: { total?: number } }
  loading: boolean
  params: ShopListParams
  search: string
  onClearFilters: () => void
  onEditShop: (shop: Shop) => void
  onPageChange: (page: number, pageSize: number) => void
  onSearchChange: (value: string) => void
  onStatusChange: (status?: ShopStatus) => void
  actions?: ReactNode
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  // Changing status also changes Shop access for accounts with scoped permissions.
  const can = useActionAccess()
  const canToggleStatus = account.permissions.includes('SHOPS:WRITE')
  const { changeStatus, pendingStatusIds } = useRecordStatusMutation(
    shopKeys.all,
    updateShopStatus,
    () => queryClient.invalidateQueries({ queryKey: shopKeys.all }),
  )
  const columns = useMemo<TableColumnsType<Shop>>(
    () => [
      {
        title: t('portal.shops.id'),
        dataIndex: 'id',
        width: 150,
        render: (id: string) => (
          <Typography.Text code copyable={{ text: id }}>
            {id}
          </Typography.Text>
        ),
      },
      {
        title: t('portal.shops.name'),
        dataIndex: 'name',
        width: 220,
        ellipsis: true,
        render: (name: string, shop) => (
          <Typography.Text strong style={{ fontSize: 13 }}>
            {name || shop.id || '-'}
          </Typography.Text>
        ),
      },
      {
        title: t('portal.shops.currency'),
        dataIndex: 'currency',
        width: 100,
        render: (currency: string) => currency || 'USD',
      },
      {
        title: t('portal.shops.status'),
        dataIndex: 'status',
        width: 120,
        render: (status: ShopStatus, shop) =>
          can('SHOPS:CHANGE_STATUS', canToggleStatus, { scopeType: 'shop', scopeId: shop.id }) &&
          isRecordStatus(status) ? (
            <StatusSwitch
              name={shop.name || shop.id}
              status={status}
              loading={pendingStatusIds.includes(shop.id)}
              onChange={(nextStatus) => changeStatus({ id: shop.id, status: nextStatus })}
            />
          ) : (
            <StatusTag status={statusTone(status)}>
              {t(`portal.shops.statuses.${status}`)}
            </StatusTag>
          ),
      },
      {
        title: t('portal.shops.updatedAt'),
        dataIndex: 'updatedAt',
        width: 170,
        render: (value: string) => <FormattedDateTime value={value} />,
      },
      ...(canWriteAnyShop
        ? [
            {
              title: t('portal.shops.actions'),
              align: 'center' as const,
              width: 90,
              render: (_: unknown, shop: Shop) =>
                can('SHOPS:CHANGE_STATUS', canWriteShop(account, shop.id), {
                  scopeType: 'shop',
                  scopeId: shop.id,
                }) ? (
                  <Tooltip title={t('portal.shops.editAction', { name: shop.name })}>
                    <Button
                      aria-label={t('portal.shops.editAction', { name: shop.name })}
                      icon={<EditOutlined aria-hidden />}
                      type="text"
                      onClick={(event) => {
                        event.stopPropagation()
                        onEditShop(shop)
                      }}
                    />
                  </Tooltip>
                ) : null,
            },
          ]
        : []),
    ],
    [account, can, canToggleStatus, canWriteAnyShop, changeStatus, onEditShop, pendingStatusIds, t],
  )

  return (
    <>
      <div className={styles.controlsBar}>
        <div className={styles.filtersWrapper}>
          <FilterBar label={t('portal.shops.filters')} contentClassName={styles.filters}>
            <SearchInput
              aria-label={t('portal.shops.search')}
              placeholder={t('portal.shops.search')}
              value={search}
              onSearchChange={onSearchChange}
            />

            {!lookupOnly && (
              <Select
                aria-label={t('portal.shops.status')}
                allowClear
                className={styles.statusFilter}
                options={SHOP_STATUSES.map((status) => ({
                  label: t(`portal.shops.statuses.${status}`),
                  value: status,
                }))}
                placeholder={t('portal.shops.allStatuses')}
                value={params.status}
                onChange={onStatusChange}
              />
            )}
          </FilterBar>
        </div>

        {actions ? <div className={styles.actionsWrapper}>{actions}</div> : null}
      </div>

      <div className={styles.tableArea}>
        <CoreDataTable
          className={styles.compactTable}
          columns={lookupOnly ? columns.slice(0, 2) : columns}
          dataSource={lookupOnly && !params.search ? [] : (data?.items ?? [])}
          fillViewport
          emptyText={
            lookupOnly && !params.search ? (
              <Empty description={t('portal.shops.search')} />
            ) : params.search || params.status ? (
              <Empty description={t('portal.shops.noFilteredResults')}>
                <Button onClick={onClearFilters}>{t('portal.shops.clearFilters')}</Button>
              </Empty>
            ) : (
              <Empty description={t('portal.shops.noAuthorizedShops')} />
            )
          }
          loading={loading}
          rowKey="id"
          onRow={(shop) => (lookupOnly ? {} : { onClick: () => onEditShop(shop) })}
          pagination={{
            current: params.page,
            pageSize: params.limit,
            total: data?.pagination.total,
            showSizeChanger: true,
            onChange: onPageChange,
          }}
        />
      </div>
    </>
  )
}
