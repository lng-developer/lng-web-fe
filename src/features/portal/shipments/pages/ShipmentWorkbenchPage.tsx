import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData } from 'react-router-dom'
import { DownloadOutlined, EditOutlined, SyncOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import {
  Button,
  Descriptions,
  Input,
  Modal,
  Popover,
  Select,
  Space,
  Tag,
  Timeline,
  Typography,
} from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { VendorOrderIdentity } from '@/features/portal/vendor-submissions/components/VendorOrderIdentity'
import { listShops } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import {
  CopyableOrderId,
  DetailModal,
  DataFreshness,
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  getDefaultDateRange,
  MetricCard,
  SearchInput,
  StatusTag,
  TableTextCell,
  type DateRangeValue,
  useFeedbackToast,
  useResourceSelection,
} from '@/shared/ui'

import type { Shipment, ShipmentParams, ShipmentStatus } from '../api/shipmentApi'
import { TrackingSyncCard } from '../components/TrackingSyncCard'
import {
  useBatchRecheckShipmentsMutation,
  useExportShipmentsCsvMutation,
  useRecheckShipmentMutation,
  useShipmentDetailQuery,
  useShipmentLogsQuery,
  useShipmentsQuery,
  useShipmentSummaryQuery,
  useTrackingSyncConfigQuery,
  useUpdateTrackingSyncConfigMutation,
  useUpdateShipmentStatusMutation,
  useUpdateShipmentTrackingMutation,
  useRunTrackingSyncNowMutation,
} from '../hooks'
import styles from './ShipmentWorkbenchPage.module.scss'

const STATUSES: ShipmentStatus[] = [
  'TRACKING_PENDING',
  'SHIPPED',
  'DELIVERED',
  'EXCEPTION',
  'RETURNED',
  'CANCELLED',
]

const PROVIDERS = [
  'LNG_GROUP',
  'MANGOTEE',
  'MERCHIZE',
  'LENFUL',
  'PRINTWAY',
  'MERCHFOX',
  'BURGERPRINTS',
]

const CARRIERS = ['USPS', 'UPS', 'FEDEX', 'DHL']

const DEFAULT_SHIPMENT_PAGE_SIZE = 50

type ShipmentRow = Shipment & { bundledShipments: Shipment[]; historicalShipments: Shipment[] }

function tone(status: ShipmentStatus) {
  if (status === 'DELIVERED') return 'operational'
  if (status === 'SHIPPED') return 'processing'
  if (status === 'TRACKING_PENDING') return 'pending'
  if (status === 'EXCEPTION' || status === 'RETURNED') return 'critical'
  return 'cancelled'
}

export function ShipmentWorkbenchPage({
  account: accountProp,
}: {
  readonly account?: CurrentAccount
}) {
  const { t } = useTranslation()
  const loadedAccount = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const account = accountProp ?? loadedAccount
  const toast = useFeedbackToast()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_SHIPMENT_PAGE_SIZE)
  const [shopId, setShopId] = useState<string>()
  const [provider, setProvider] = useState<string>()
  const [filterCarrier, setFilterCarrier] = useState<string>()
  const [status, setStatus] = useState<ShipmentStatus>()
  const [externalOrderId, setExternalOrderId] = useState('')
  const [trackingNumber, setTrackingNumber] = useState('')
  const [dates, setDates] = useState<DateRangeValue>(getDefaultDateRange)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [selectedId, setSelectedId] = useResourceSelection()
  const [editMode, setEditMode] = useState<'tracking' | 'status'>()
  const [carrier, setCarrier] = useState('')
  const [newTrackingNumber, setNewTrackingNumber] = useState('')
  const [trackingUrl, setTrackingUrl] = useState('')
  const [nextStatus, setNextStatus] = useState<
    'DELIVERED' | 'EXCEPTION' | 'RETURNED' | 'CANCELLED'
  >('DELIVERED')
  const [note, setNote] = useState('')

  const shops = useQuery({
    queryKey: shopKeys.list({ page: 1, limit: 100 }),
    queryFn: () => listShops({ page: 1, limit: 100 }),
  })
  const shopOptions = useMemo(
    () => (shops.data?.items ?? []).map((shop) => ({ value: shop.id, label: shop.name })),
    [shops.data?.items],
  )

  const permissions = useMemo(
    () =>
      account
        ? [...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)]
        : [],
    [account],
  )
  const canWrite = permissions.includes('SHIPMENTS:WRITE')

  const params: ShipmentParams = useMemo(
    () => ({
      page,
      limit: pageSize,
      shopId,
      status,
      provider,
      carrier: filterCarrier,
      externalOrderId: externalOrderId || undefined,
      trackingNumber: trackingNumber || undefined,
      ...dates,
    }),
    [
      page,
      pageSize,
      shopId,
      status,
      provider,
      filterCarrier,
      externalOrderId,
      trackingNumber,
      dates,
    ],
  )

  const filters = useMemo(
    () => ({
      shopId,
      status,
      provider,
      carrier: filterCarrier,
      externalOrderId: params.externalOrderId,
      trackingNumber: params.trackingNumber,
      ...dates,
    }),
    [shopId, status, provider, filterCarrier, params.externalOrderId, params.trackingNumber, dates],
  )

  const shipments = useShipmentsQuery(params)
  const summary = useShipmentSummaryQuery(filters)
  const detail = useShipmentDetailQuery(selectedId)
  const logs = useShipmentLogsQuery(canWrite ? detail.data?.vendorSubmissionId : undefined)
  const trackingSyncConfig = useTrackingSyncConfigQuery({ enabled: canWrite })

  const recheck = useRecheckShipmentMutation({
    onSuccess: () => {
      toast('success', t('portal.shipments.recheckComplete'))
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.recheckFailed'))
    },
  })

  const updateTracking = useUpdateShipmentTrackingMutation({
    onSuccess: () => {
      setEditMode(undefined)
      toast('success', t('portal.shipments.updated'))
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.updateFailed'))
    },
  })

  const updateStatus = useUpdateShipmentStatusMutation({
    onSuccess: () => {
      setEditMode(undefined)
      toast('success', t('portal.shipments.updated'))
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.updateFailed'))
    },
  })

  const batchRecheck = useBatchRecheckShipmentsMutation({
    onSuccess: () => {
      toast('success', t('portal.shipments.recheckComplete'))
    },
    onError: (error) => {
      toast('error', error instanceof Error ? error.message : t('portal.shipments.recheckFailed'))
    },
  })

  const exportCsv = useExportShipmentsCsvMutation()
  const updateTrackingSyncConfig = useUpdateTrackingSyncConfigMutation({
    onSuccess: () => toast('success', t('portal.shipments.trackingSync.saved')),
    onError: (error) =>
      toast(
        'error',
        error instanceof Error ? error.message : t('portal.shipments.trackingSync.saveFailed'),
      ),
  })
  const runTrackingSyncNow = useRunTrackingSyncNowMutation({
    onSuccess: () => toast('success', t('portal.shipments.trackingSync.runComplete')),
    onError: (error) =>
      toast(
        'error',
        error instanceof Error ? error.message : t('portal.shipments.trackingSync.runFailed'),
      ),
  })

  const handleRecheckRow = useCallback(
    (event: React.MouseEvent, rowId: string) => {
      event.stopPropagation()
      recheck.mutate(rowId)
    },
    [recheck],
  )

  const handleOpenTrackingEdit = useCallback(() => {
    if (!detail.data) return
    setCarrier(detail.data.carrier || '')
    setNewTrackingNumber(detail.data.trackingNumber || '')
    setTrackingUrl(detail.data.trackingUrl || '')
    setNote(detail.data.note || '')
    setEditMode('tracking')
  }, [detail.data])

  const handleOpenStatusEdit = useCallback(() => {
    if (!detail.data) return
    setNote(detail.data.note || '')
    setEditMode('status')
  }, [detail.data])

  const handleSaveTracking = useCallback(() => {
    if (!selectedId) return
    updateTracking.mutate({
      id: selectedId,
      input: {
        carrier: carrier.trim(),
        trackingNumber: newTrackingNumber.trim(),
        trackingUrl: trackingUrl.trim() || null,
        note: note.trim() || null,
      },
    })
  }, [selectedId, carrier, newTrackingNumber, trackingUrl, note, updateTracking])

  const handleSaveStatus = useCallback(() => {
    if (!selectedId) return
    updateStatus.mutate({
      id: selectedId,
      input: {
        status: nextStatus,
        note: note.trim() || null,
      },
    })
  }, [selectedId, nextStatus, note, updateStatus])

  const handleCloseDrawer = useCallback(() => {
    setSelectedId(undefined)
  }, [setSelectedId])

  const handleCloseModal = useCallback(() => {
    setEditMode(undefined)
  }, [])

  const rows = useMemo(() => {
    const items = shipments.data?.items ?? []
    const map = new Map<string, ShipmentRow>()
    for (const ship of items) {
      const key = ship.orderId || `${ship.shopId}:${ship.externalOrderId || ship.id}`
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          ...ship,
          bundledShipments: [ship],
          historicalShipments: [],
        })
      } else {
        existing.bundledShipments.push(ship)
      }
    }
    // shortcut: grouping uses the current API page; complete order history needs server-side grouping.
    return Array.from(map.values()).map((row) => {
      const activeItemIds = new Set(
        row.bundledShipments
          .filter((ship) => ship.status !== 'CANCELLED')
          .map((ship) => ship.orderItemId),
      )
      const historicalShipments = row.bundledShipments.filter(
        (ship) => ship.status === 'CANCELLED' && activeItemIds.has(ship.orderItemId),
      )
      const bundledShipments = row.bundledShipments.filter(
        (ship) => !historicalShipments.includes(ship),
      )
      return { ...bundledShipments[0], bundledShipments, historicalShipments }
    })
  }, [shipments.data?.items])

  const columns: TableColumnsType<ShipmentRow> = useMemo(
    () => [
      {
        title: t('portal.shipments.columns.order'),
        dataIndex: 'externalOrderId',
        width: 176,
        render: (value, row) => {
          const all = row.bundledShipments
          const itemCount = new Set(all.map((ship) => ship.orderItemId || ship.id)).size
          return (
            <Space size={6} wrap align="center">
              <CopyableOrderId value={value} />
              {itemCount > 1 ? (
                <Tag color="blue" style={{ marginInlineEnd: 0, fontWeight: 500 }}>
                  {t('portal.shipments.trackingPreview.itemCount', { count: itemCount })}
                </Tag>
              ) : null}
              {row.historicalShipments.length ? (
                <Popover
                  trigger="click"
                  title={t('portal.shipments.cancelledHistory')}
                  content={
                    <Space direction="vertical" size={4}>
                      {row.historicalShipments.map((ship) => (
                        <Space key={ship.id}>
                          <Button type="link" size="small" onClick={() => setSelectedId(ship.id)}>
                            {ship.provider || '-'} · {t(`portal.shipments.statuses.${ship.status}`)}
                          </Button>
                          <FormattedDateTime value={ship.updatedAt} />
                        </Space>
                      ))}
                    </Space>
                  }
                >
                  <Button size="small" type="link" onClick={(event) => event.stopPropagation()}>
                    {t('portal.shipments.historyCount', { count: row.historicalShipments.length })}
                  </Button>
                </Popover>
              ) : null}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.vendorOrder'),
        dataIndex: 'vendorExternalOrderId',
        width: 172,
        render: (_, row) => {
          const vendorOrders = Array.from(
            new Map(
              row.bundledShipments.map((shipment) => [
                JSON.stringify([
                  shipment.provider,
                  shipment.vendorOrderCode,
                  shipment.vendorOrderReference,
                  shipment.vendorExternalOrderId,
                ]),
                shipment,
              ]),
            ).values(),
          )
          return (
            <Space direction="vertical" size={2}>
              {vendorOrders.map((shipment) => (
                <VendorOrderIdentity key={shipment.id} order={shipment} />
              ))}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.provider'),
        dataIndex: 'provider',
        width: 120,
        render: (_, row) => (
          <Space direction="vertical" size={2}>
            {Array.from(new Set(row.bundledShipments.map((ship) => ship.provider))).map((value) => (
              <TableTextCell key={value || '-'} value={value} fallback="-" />
            ))}
          </Space>
        ),
      },
      {
        title: t('portal.shipments.columns.tracking'),
        width: 220,
        render: (_, row) => {
          const all = row.bundledShipments
          const uniqueTrackings = all.filter(
            (s, idx, arr) => arr.findIndex((x) => x.trackingNumber === s.trackingNumber) === idx,
          )
          return (
            <div
              style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}
            >
              {uniqueTrackings.map((s, idx) => (
                <div
                  key={s.id || s.trackingNumber || idx}
                  style={{ display: 'flex', flexDirection: 'column', gap: 2 }}
                >
                  <TableTextCell code value={s.trackingNumber} fallback="-" />
                  <TableTextCell secondary value={s.carrier} fallback="-" />
                </div>
              ))}
            </div>
          )
        },
      },
      {
        title: t('portal.shipments.columns.status'),
        dataIndex: 'status',
        width: 150,
        render: (_, row) => {
          const all = row.bundledShipments
          const statuses = Array.from(new Set(all.map((s) => s.status)))
          return (
            <Space size={4} wrap>
              {statuses.map((value) => (
                <StatusTag key={value} status={tone(value)}>
                  {t(`portal.shipments.statuses.${value}`)}
                </StatusTag>
              ))}
            </Space>
          )
        },
      },
      {
        title: t('portal.shipments.columns.shipDate'),
        dataIndex: 'shippedAt',
        width: 140,
        render: (value) => <FormattedDateTime value={value} />,
      },
      {
        title: t('portal.shipments.columns.updated'),
        dataIndex: 'updatedAt',
        width: 150,
        render: (value) => <FormattedDateTime value={value} />,
      },
      {
        title: t('portal.shipments.columns.action'),
        width: 110,
        render: (_, row) => {
          const all = row.bundledShipments
          return canWrite ? (
            <Button
              size="small"
              icon={<SyncOutlined />}
              loading={recheck.isPending}
              onClick={(event) => {
                all.forEach((s) => handleRecheckRow(event, s.id))
              }}
            >
              {t('portal.shipments.recheck')}
            </Button>
          ) : null
        },
      },
    ],
    [canWrite, handleRecheckRow, recheck.isPending, setSelectedId, t],
  )

  const metrics = useMemo(() => {
    const isFiltered = Boolean(params.externalOrderId || params.trackingNumber)
    if (isFiltered) {
      const total = rows.length
      const trackingPending = rows.filter((r) =>
        (r.bundledShipments || [r]).some((s) => s.status === 'TRACKING_PENDING'),
      ).length
      const shipped = rows.filter((r) =>
        (r.bundledShipments || [r]).some((s) => s.status === 'SHIPPED'),
      ).length
      const delivered = rows.filter((r) =>
        (r.bundledShipments || [r]).some((s) => s.status === 'DELIVERED'),
      ).length
      const exception = rows.filter((r) =>
        (r.bundledShipments || [r]).some((s) => s.status === 'EXCEPTION'),
      ).length
      return [
        ['total', total],
        ['trackingPending', trackingPending],
        ['shipped', shipped],
        ['delivered', delivered],
        ['exception', exception],
      ] as const
    }
    return [
      ['total', summary.data?.total ?? 0],
      ['trackingPending', summary.data?.trackingPending ?? 0],
      ['shipped', summary.data?.shipped ?? 0],
      ['delivered', summary.data?.delivered ?? 0],
      ['exception', summary.data?.exception ?? 0],
    ] as const
  }, [params.externalOrderId, params.trackingNumber, rows, summary.data])

  return (
    <section className={styles.page}>
      {shipments.error || summary.error ? (
        <FeedbackAlert type="error" title={t('portal.shipments.unavailable')} />
      ) : null}
      <div className={styles.metrics}>
        {metrics.map(([key, value]) => (
          <MetricCard
            key={key}
            label={t(`portal.shipments.metrics.${key}`)}
            value={value}
            loading={summary.isLoading}
          />
        ))}
      </div>
      {canWrite ? (
        <TrackingSyncCard
          config={trackingSyncConfig.data}
          loading={trackingSyncConfig.isLoading}
          saving={updateTrackingSyncConfig.isPending}
          running={runTrackingSyncNow.isPending}
          onChange={(input) => updateTrackingSyncConfig.mutate(input)}
          onRunNow={() => runTrackingSyncNow.mutate()}
        />
      ) : null}
      <div className={styles.tableArea}>
        <CoreDataTable
          fillViewport
          tableLayout="fixed"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={shipments.isLoading}
          rowSelection={{
            selectedRowKeys,
            onChange: setSelectedRowKeys,
            preserveSelectedRowKeys: true,
          }}
          onRow={(row) => ({
            onClick: (event) => {
              const target = event.target as HTMLElement | null
              if (target?.closest('.ant-checkbox-wrapper') || target?.closest('.ant-btn')) {
                return
              }
              setSelectedId(row.id)
            },
          })}
          pagination={{
            current: page,
            pageSize,
            total:
              params.externalOrderId || params.trackingNumber
                ? rows.length
                : shipments.data?.pagination.total,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPage)
              setPageSize(nextPageSize)
            },
          }}
          scroll={{ x: 1_288 }}
          toolbar={
            <FilterBar
              label={t('portal.shipments.filters')}
              className={styles.filterBar}
              contentClassName={styles.filters}
              actions={
                <DataFreshness
                  timestamp={shipments.dataUpdatedAt}
                  onRefresh={() => void shipments.refetch()}
                  loading={shipments.isFetching}
                />
              }
            >
              <SearchInput
                className={styles.searchControl}
                placeholder={t('portal.shipments.externalOrderId')}
                value={externalOrderId}
                onSearchChange={(value) => {
                  setExternalOrderId(value)
                  setPage(1)
                }}
              />
              <SearchInput
                className={styles.searchControl}
                placeholder={t('portal.shipments.trackingNumber')}
                value={trackingNumber}
                onSearchChange={(value) => {
                  setTrackingNumber(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                className={styles.filterControl}
                placeholder={t('portal.shipments.allShops')}
                options={shopOptions}
                value={shopId}
                loading={shops.isLoading}
                onChange={(value) => {
                  setShopId(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.shipments.allProviders')}
                options={PROVIDERS.map((value) => ({
                  value,
                  label: value,
                }))}
                value={provider}
                onChange={(value) => {
                  setProvider(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.shipments.allStatuses')}
                options={STATUSES.map((value) => ({
                  value,
                  label: t(`portal.shipments.statuses.${value}`),
                }))}
                value={status}
                onChange={(value) => {
                  setStatus(value)
                  setPage(1)
                }}
              />
              <Select
                allowClear
                className={styles.filterControl}
                placeholder={t('portal.shipments.allCarriers')}
                options={CARRIERS.map((value) => ({
                  value,
                  label: value,
                }))}
                value={filterCarrier}
                onChange={(value) => {
                  setFilterCarrier(value)
                  setPage(1)
                }}
              />
              <div className={styles.dateControl}>
                <DateRangePicker
                  value={dates}
                  onChange={(value) => {
                    setDates(value)
                    setPage(1)
                  }}
                />
              </div>
              <Button
                icon={<DownloadOutlined />}
                loading={exportCsv.isPending}
                onClick={() => exportCsv.mutate(params)}
              >
                {t('portal.shipments.exportCsv')}
              </Button>
              {canWrite ? (
                <Button
                  icon={<SyncOutlined />}
                  loading={batchRecheck.isPending}
                  onClick={() =>
                    batchRecheck.mutate({
                      provider: provider || undefined,
                      shopId: shopId || undefined,
                      limit: trackingSyncConfig.data?.batchSize || 25,
                      perVendor: !provider,
                    })
                  }
                >
                  {t('portal.shipments.recheckSubmitted')}
                </Button>
              ) : null}
            </FilterBar>
          }
        />
      </div>
      <DetailModal
        destroyOnClose
        width="min(1280px, 92vw)"
        drawerWidth="min(800px, 60vw)"
        open={Boolean(selectedId)}
        title={t('portal.shipments.detail')}
        onClose={handleCloseDrawer}
        loading={detail.isLoading}
        footer={
          canWrite && detail.data ? (
            <Space>
              <Button icon={<EditOutlined />} onClick={handleOpenTrackingEdit}>
                {t('portal.shipments.editTracking')}
              </Button>
              <Button onClick={handleOpenStatusEdit}>{t('portal.shipments.changeStatus')}</Button>
            </Space>
          ) : null
        }
      >
        {detail.isError ? (
          <FeedbackAlert type="error" title={t('notifications.resourceUnavailable')} />
        ) : null}
        {detail.data ? (
          <div className={styles.detail}>
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                {
                  key: 'status',
                  label: t('portal.shipments.columns.status'),
                  children: (
                    <StatusTag status={tone(detail.data.status)}>
                      {t(`portal.shipments.statuses.${detail.data.status}`)}
                    </StatusTag>
                  ),
                },
                {
                  key: 'shipDate',
                  label: t('portal.shipments.columns.shipDate'),
                  children: <FormattedDateTime value={detail.data.shippedAt} />,
                },
                {
                  key: 'order',
                  label: t('portal.shipments.columns.order'),
                  children: <CopyableOrderId value={detail.data.externalOrderId} />,
                },
                {
                  key: 'vendor',
                  label: t('portal.shipments.columns.vendorOrder'),
                  children:
                    detail.data.provider === 'MERCHIZE' ? (
                      <CopyableOrderId
                        value={detail.data.vendorOrderCode}
                        fallback={t('portal.vendorSubmissions.vendorOrderUnavailable')}
                      />
                    ) : (
                      <VendorOrderIdentity order={detail.data} />
                    ),
                },
                ...(detail.data.provider === 'MERCHIZE'
                  ? [
                      {
                        key: 'vendorReference',
                        label: t('portal.vendorSubmissions.vendorOrderReference'),
                        children: (
                          <CopyableOrderId
                            value={detail.data.vendorOrderReference}
                            fallback={t('portal.vendorSubmissions.vendorOrderUnavailable')}
                          />
                        ),
                      },
                      {
                        key: 'vendorTechnicalId',
                        label: t('portal.vendorSubmissions.vendorTechnicalId'),
                        children: (
                          <TableTextCell
                            value={detail.data.vendorExternalOrderId}
                            fallback={t('portal.vendorSubmissions.vendorOrderUnavailable')}
                          />
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'tracking',
                  label: t('portal.shipments.columns.tracking'),
                  children: (
                    <Space direction="vertical" size={0}>
                      <span className={styles.breakable}>{detail.data.trackingNumber || '-'}</span>
                      <Typography.Text type="secondary">
                        {detail.data.carrier || '-'}
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  key: 'note',
                  label: t('portal.shipments.note'),
                  children: detail.data.note || '-',
                },
              ]}
            />
            {canWrite ? (
              <>
                <Typography.Title level={5}>
                  {t('portal.shipments.webhookHistory')}
                </Typography.Title>
                {logs.error ? (
                  <FeedbackAlert type="error" title={t('portal.shipments.logsUnavailable')} />
                ) : null}
                <Timeline
                  pending={logs.isLoading ? t('portal.shipments.loadingLogs') : undefined}
                  items={(logs.data?.items ?? []).map((entry) => ({
                    color:
                      entry.outcome === 'SUCCESS'
                        ? 'green'
                        : entry.outcome === 'ERROR'
                          ? 'red'
                          : 'orange',
                    children: (
                      <>
                        <strong>
                          {entry.provider} · {entry.outcome}
                        </strong>
                        <br />
                        <span className={styles.breakable}>{entry.message || '-'}</span>
                        <br />
                        <FormattedDateTime value={entry.createdAt} />
                      </>
                    ),
                  }))}
                />
              </>
            ) : null}
          </div>
        ) : null}
      </DetailModal>
      <Modal
        open={editMode === 'tracking'}
        title={t('portal.shipments.editTracking')}
        confirmLoading={updateTracking.isPending}
        okButtonProps={{ disabled: !carrier.trim() || !newTrackingNumber.trim() }}
        onCancel={handleCloseModal}
        onOk={handleSaveTracking}
      >
        <Space direction="vertical" className={styles.modalFields}>
          <Input
            value={carrier}
            placeholder={t('portal.shipments.carrier')}
            onChange={(event) => setCarrier(event.target.value)}
          />
          <Input
            value={newTrackingNumber}
            placeholder={t('portal.shipments.trackingNumber')}
            onChange={(event) => setNewTrackingNumber(event.target.value)}
          />
          <Input
            value={trackingUrl}
            placeholder={t('portal.shipments.trackingUrl')}
            onChange={(event) => setTrackingUrl(event.target.value)}
          />
          <Input.TextArea
            value={note}
            placeholder={t('portal.shipments.note')}
            onChange={(event) => setNote(event.target.value)}
          />
        </Space>
      </Modal>
      <Modal
        open={editMode === 'status'}
        title={t('portal.shipments.changeStatus')}
        confirmLoading={updateStatus.isPending}
        onCancel={handleCloseModal}
        onOk={handleSaveStatus}
      >
        <Space direction="vertical" className={styles.modalFields}>
          <Select
            className={styles.fullWidth}
            value={nextStatus}
            options={(['DELIVERED', 'EXCEPTION', 'RETURNED', 'CANCELLED'] as const).map(
              (value) => ({
                value,
                label: t(`portal.shipments.statuses.${value}`),
              }),
            )}
            onChange={setNextStatus}
          />
          <Input.TextArea
            value={note}
            placeholder={t('portal.shipments.note')}
            onChange={(event) => setNote(event.target.value)}
          />
        </Space>
      </Modal>
    </section>
  )
}

export default ShipmentWorkbenchPage
