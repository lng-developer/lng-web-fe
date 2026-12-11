import { CheckCircleOutlined, ShopOutlined } from '@ant-design/icons'
import { Button, Segmented, Select } from 'antd'

import { TrackingUploadPreviewModal } from '@/features/portal/integrations/components/TrackingUploadPreviewModal'
import {
  DataFreshness,
  FeedbackAlert,
  FilterBar,
  MetricCard,
  PageHeader,
  SearchInput,
} from '@/shared/ui'

import { ExtensionTrackingTable } from './components/ExtensionTrackingTable/ExtensionTrackingTable'
import styles from './ExtensionTrackingPage.module.scss'
import { useExtensionTrackingPage } from './useExtensionTrackingPage'

export const ExtensionTrackingPage = () => {
  const [values, handles] = useExtensionTrackingPage()
  const {
    platformFilter,
    platformOptions,
    workerStatus,
    workerStatusOptions,
    search,
    rows,
    pagination,
    fillViewport,
    eligibleShopsCount,
    onlineShopsCount,
    isLoading,
    isError,
    isRefreshing,
    workersUpdatedAt,
    onlineManagementAgents,
    previewShop,
    canSubmitPreview,
    canEditStatus,
  } = values
  const {
    t,
    onPlatformChange,
    onWorkerStatusChange,
    onSearchChange,
    onRefresh,
    onPreview,
    onClosePreview,
  } = handles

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
          value={eligibleShopsCount}
          loading={isLoading}
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          label={t('portal.extensions.tracking.onlineShops')}
          value={onlineShopsCount}
          loading={isLoading}
          variant="success"
        />
      </div>

      <ExtensionTrackingTable
        rows={rows}
        onPreview={onPreview}
        fillViewport={fillViewport}
        loading={isLoading}
        error={
          isError ? (
            <FeedbackAlert
              type="error"
              title={t('portal.extensions.tracking.unavailable')}
              action={
                <Button type="link" onClick={onRefresh}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : undefined
        }
        pagination={pagination}
        toolbar={
          <FilterBar
            label={t('portal.extensions.tracking.filters')}
            className={styles.filters}
            actions={
              <DataFreshness
                timestamp={workersUpdatedAt}
                onRefresh={onRefresh}
                loading={isRefreshing}
              />
            }
          >
            <Segmented
              aria-label={t('portal.extensions.tracking.table.platform')}
              value={platformFilter}
              onChange={onPlatformChange}
              options={platformOptions}
            />
            <SearchInput
              aria-label={t('portal.extensions.tracking.search')}
              placeholder={t('portal.extensions.tracking.search')}
              value={search}
              onSearchChange={onSearchChange}
            />
            <Select
              aria-label={t('portal.extensions.tracking.table.botAgent')}
              placeholder={t('portal.extensions.tracking.workerStatuses')}
              className={styles.statusControl}
              allowClear
              value={workerStatus}
              onChange={onWorkerStatusChange}
              options={workerStatusOptions}
            />
          </FilterBar>
        }
      />

      {previewShop ? (
        <TrackingUploadPreviewModal
          shopId={previewShop.shopId}
          agentId={previewShop.agentId}
          onlineAgents={onlineManagementAgents}
          canSubmit={canSubmitPreview}
          canEditStatus={canEditStatus}
          mode={previewShop.platform}
          onClose={onClosePreview}
        />
      ) : null}
    </section>
  )
}
