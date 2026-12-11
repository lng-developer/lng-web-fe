import { useTranslation } from 'react-i18next'
import { Button, Space, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import {
  DATA_COLORS,
  DetailDrawer,
  FeedbackAlert,
  FormattedDateTime,
  StatusPill,
} from '@/shared/ui'

import type { ImageJobItem } from '../api/listingImageApi'
import { useImageJobDetails } from '../api/useListingImageSync'

const statusColors = {
  PENDING: DATA_COLORS.pending,
  IN_PROGRESS: DATA_COLORS.process,
  SUCCEEDED: DATA_COLORS.success,
  UNCHANGED: DATA_COLORS.default,
  SKIPPED: DATA_COLORS.default,
  FAILED: DATA_COLORS.cancelled,
}

export default function ListingImageJobDetails({
  jobId,
  page,
  onChangePage,
  onClose,
}: {
  jobId?: string
  page: number
  onChangePage: (page: number) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const key = 'listingImageSync.'
  const query = useImageJobDetails(jobId, page)
  const { job, items, total, limit } = query.data ?? {}
  const loadError = query.error ? (
    <FeedbackAlert
      type="error"
      title={t(`${key}detailsError`)}
      description={query.error.message}
      action={
        <Button size="small" loading={query.isFetching} onClick={() => void query.refetch()}>
          {t('common.retry')}
        </Button>
      }
    />
  ) : undefined

  return (
    <DetailDrawer
      title={t(`${key}detailsTitle`)}
      open={Boolean(jobId)}
      onClose={onClose}
      width="min(860px, 94vw)"
      allowModeToggle={false}
      allowMaximize={false}
    >
      <Space orientation="vertical" size="middle" className="w-full">
        {job ? (
          <Space wrap>
            <Typography.Text strong>{t(`${key}statuses.${job.status}`)}</Typography.Text>
            <Typography.Text>
              {t(`${key}processed`, { processed: job.processed, total: job.total })}
            </Typography.Text>
            <Typography.Text type="secondary">{t(`${key}counts`, job)}</Typography.Text>
          </Space>
        ) : null}
        {job && loadError}
        <CoreDataTable<ImageJobItem>
          rowKey="id"
          size="small"
          loading={query.isLoading || query.isPlaceholderData}
          dataSource={items}
          emptyText={t(`${key}noItems`)}
          error={job ? undefined : loadError}
          scroll={{ x: 740, y: 'min(55vh, 520px)' }}
          pagination={{
            current: page,
            pageSize: limit ?? DEFAULT_PAGE_SIZE,
            total: total ?? 0,
            onChange: onChangePage,
            hideOnSinglePage: true,
            showSizeChanger: false,
            showQuickJumper: false,
          }}
          columns={[
            { title: 'ASIN', dataIndex: 'asin', width: 110 },
            { title: t(`${key}marketplace`), dataIndex: 'marketplaceCode', width: 105 },
            {
              title: t(`${key}status`),
              dataIndex: 'status',
              width: 125,
              render: (status: ImageJobItem['status']) => (
                <StatusPill
                  title={t(`${key}itemStatuses.${status}`)}
                  color={statusColors[status]}
                />
              ),
            },
            {
              title: t(`${key}startedAt`),
              dataIndex: 'startedAt',
              width: 120,
              render: (value: string | null) => (
                <FormattedDateTime value={value} format="DD/MM/YYYY HH:mm" showRelative={false} />
              ),
            },
            {
              title: t(`${key}completedAt`),
              dataIndex: 'completedAt',
              width: 120,
              render: (value: string | null) => (
                <FormattedDateTime value={value} format="DD/MM/YYYY HH:mm" showRelative={false} />
              ),
            },
            {
              title: t(`${key}error`),
              key: 'error',
              align: 'left',
              render: (_, item) =>
                item.errorCode || item.errorMessage ? (
                  <div style={{ overflowWrap: 'anywhere' }}>
                    {item.errorCode ? (
                      <Typography.Text strong>{item.errorCode}</Typography.Text>
                    ) : null}
                    {item.errorMessage ? <div>{item.errorMessage}</div> : null}
                  </div>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      </Space>
    </DetailDrawer>
  )
}
