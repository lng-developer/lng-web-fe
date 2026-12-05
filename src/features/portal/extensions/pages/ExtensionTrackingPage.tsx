import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircleOutlined, EyeOutlined, ShopOutlined } from '@ant-design/icons'
import { Button, Segmented, Select, Space, Typography, type TableColumnsType } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { canWriteOrdersForShop } from '@/features/portal/integrations/auth/integrationAccess'
import { TrackingUploadPreviewModal } from '@/features/portal/integrations/components/TrackingUploadPreviewModal'
import { canUseScopedPermission } from '@/shared/auth/permissions'
import {
  DATA_COLORS,
  DataFreshness,
  FeedbackAlert,
  FilterBar,
  MetricCard,
  PageHeader,
  SearchInput,
  StatusPill,
} from '@/shared/ui'
import { ExtensionPlatformBadge } from '../components/ExtensionPlatformBadge'
import { useExtensionHub } from '../hooks/useExtensionHub'
import styles from './ExtensionTrackingPage.module.scss'

interface ShopTrackingRow {
  key: string
  shopId: string
  shopName: string
  platform: 'AMAZON' | 'ETSY'
  agentName?: string
  agentId?: string
}

export function ExtensionTrackingPage() {
  const { t } = useTranslation()
  const {
    account,
    shops,
    activeShopsQuery,
    extensionManagementAgents,
    managementAgents,
    onlineManagementAgents,
  } = useExtensionHub()

  const [platformFilter, setPlatformFilter] = useState<'ALL' | ShopTrackingRow['platform']>('ALL')
  const [workerStatus, setWorkerStatus] = useState<'ONLINE' | 'OFFLINE'>()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [previewRowKey, setPreviewRowKey] = useState<string>()

  const rows = useMemo(() => {
    if (!account) return []
    const result: ShopTrackingRow[] = []
    for (const shop of shops) {
      const scope = { scopeType: 'shop', scopeId: shop.id }
      if (
        !canUseScopedPermission(account, 'ORDERS:READ', scope) &&
        !canWriteOrdersForShop(account, shop.id)
      )
        continue
      const agents = managementAgents.filter((agent) => agent.shopId === shop.id)
      for (const platform of ['AMAZON', 'ETSY'] as const) {
        // Amazon workers omit provider in the extension API.
        const matching = agents.filter((agent) => (agent.provider || 'AMAZON') === platform)
        if (!matching.length && shop.salesChannelCode?.toUpperCase() !== platform) continue
        const worker = matching.find((agent) => agent.status === 'ONLINE') ?? matching[0]
        result.push({
          key: `${shop.id}:${platform}`,
          shopId: shop.id,
          shopName: shop.name,
          platform,
          agentName: worker?.label || worker?.clientId,
          agentId: worker?.status === 'ONLINE' ? worker.id : undefined,
        })
      }
    }
    return result
  }, [account, managementAgents, shops])

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter(
      (row) =>
        (platformFilter === 'ALL' || row.platform === platformFilter) &&
        (!workerStatus || (row.agentId ? 'ONLINE' : 'OFFLINE') === workerStatus) &&
        (!term ||
          [row.shopName, row.agentName].some((value) => value?.toLowerCase().includes(term))),
    )
  }, [platformFilter, rows, search, workerStatus])
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredRows.length / pageSize)))

  const columns = useMemo<TableColumnsType<ShopTrackingRow>>(
    () => [
      {
        title: t('portal.extensions.tracking.table.shop'),
        dataIndex: 'shopName',
        align: 'left',
        width: '32%',
        onHeaderCell: () => ({ className: 'ant-table-cell-align-left' }),
        render: (name: string) => <Typography.Text strong>{name}</Typography.Text>,
      },
      {
        title: t('portal.extensions.tracking.table.platform'),
        dataIndex: 'platform',
        width: '15%',
        render: (platform: ShopTrackingRow['platform']) => (
          <ExtensionPlatformBadge platform={platform} />
        ),
      },
      {
        title: t('portal.extensions.tracking.table.botAgent'),
        key: 'agent',
        align: 'left',
        width: '33%',
        onHeaderCell: () => ({ className: 'ant-table-cell-align-left' }),
        render: (_, row) => (
          <Space wrap size={8}>
            <StatusPill
              title={t(
                row.agentId ? 'common.connectionStatus.ONLINE' : 'common.connectionStatus.OFFLINE',
              )}
              color={row.agentId ? DATA_COLORS.success : DATA_COLORS.title}
            />
            {row.agentName && <Typography.Text type="secondary">{row.agentName}</Typography.Text>}
          </Space>
        ),
      },
      {
        title: t('common.actions'),
        key: 'actions',
        width: '20%',
        render: (_, row) => (
          <Button
            size="small"
            icon={<EyeOutlined aria-hidden />}
            onClick={() => setPreviewRowKey(row.key)}
          >
            {t('portal.extensions.tracking.actions.preview')}
          </Button>
        ),
      },
    ],
    [t],
  )

  const previewShop = rows.find((row) => row.key === previewRowKey)
  const isLoading = activeShopsQuery.isLoading || extensionManagementAgents.isLoading
  const isError = activeShopsQuery.isError || extensionManagementAgents.isError
  const refresh = () => {
    void Promise.all([activeShopsQuery.refetch(), extensionManagementAgents.refetch()])
  }

  return (
    <section className={styles.page}>
      <PageHeader
        title={t('portal.extensions.tracking.title')}
        description={t('portal.extensions.tracking.subtitle')}
      />

      <div className={styles.metricsGrid}>
        <MetricCard
          icon={<ShopOutlined />}
          label={t('portal.extensions.tracking.eligibleShops')}
          value={isError ? '—' : new Set(rows.map((row) => row.shopId)).size}
          loading={isLoading}
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          label={t('portal.extensions.tracking.onlineShops')}
          value={
            isError ? '—' : new Set(rows.filter((row) => row.agentId).map((row) => row.shopId)).size
          }
          loading={isLoading}
          variant="success"
        />
      </div>

      <CoreDataTable
        fillViewport={filteredRows.length > pageSize}
        rowKey="key"
        columns={columns}
        dataSource={filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)}
        loading={isLoading}
        error={
          isError ? (
            <FeedbackAlert
              type="error"
              title={t('portal.extensions.tracking.unavailable')}
              action={
                <Button type="link" onClick={refresh}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : undefined
        }
        emptyText={t('common.noMatchingResults')}
        pagination={
          isError
            ? false
            : {
                current: currentPage,
                pageSize,
                total: filteredRows.length,
                pageSizeOptions: [20, 50, 100],
                onChange: (nextPage, nextSize) => {
                  setPage(nextPage)
                  setPageSize(nextSize)
                },
              }
        }
        tableLayout="fixed"
        scroll={{ x: 760 }}
        toolbar={
          <FilterBar
            label={t('portal.extensions.tracking.filters')}
            className={styles.filters}
            actions={
              <DataFreshness
                timestamp={extensionManagementAgents.dataUpdatedAt}
                onRefresh={refresh}
                loading={activeShopsQuery.isFetching || extensionManagementAgents.isFetching}
              />
            }
          >
            <Segmented<typeof platformFilter>
              aria-label={t('portal.extensions.tracking.table.platform')}
              value={platformFilter}
              onChange={(value) => {
                setPlatformFilter(value)
                setPage(1)
              }}
              options={[
                { value: 'ALL', label: t('common.all') },
                { value: 'AMAZON', label: 'Amazon' },
                { value: 'ETSY', label: 'Etsy' },
              ]}
            />
            <SearchInput
              aria-label={t('portal.extensions.tracking.search')}
              placeholder={t('portal.extensions.tracking.search')}
              value={search}
              onSearchChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
            />
            <Select
              aria-label={t('portal.extensions.tracking.table.botAgent')}
              placeholder={t('portal.extensions.tracking.workerStatuses')}
              className={styles.statusControl}
              allowClear
              value={workerStatus}
              onChange={(value) => {
                setWorkerStatus(value)
                setPage(1)
              }}
              options={(['ONLINE', 'OFFLINE'] as const).map((value) => ({
                value,
                label: t(`common.connectionStatus.${value}`),
              }))}
            />
          </FilterBar>
        }
      />

      {previewShop ? (
        <TrackingUploadPreviewModal
          shopId={previewShop.shopId}
          agentId={previewShop.agentId}
          onlineAgents={onlineManagementAgents}
          canSubmit={canWriteOrdersForShop(account, previewShop.shopId)}
          mode={previewShop.platform}
          onClose={() => setPreviewRowKey(undefined)}
        />
      ) : null}
    </section>
  )
}

export default ExtensionTrackingPage
