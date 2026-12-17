import { useActionAccess } from '@/shared/auth/permissions'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  DownloadOutlined,
  HistoryOutlined,
  ReloadOutlined,
  SafetyOutlined,
} from '@ant-design/icons'
import type { TableColumnsType } from 'antd'
import { Button, Descriptions, Result, Select, Space, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import { usePermissions } from '@/shared/auth/useAuthStore'
import { DEFAULT_TABLE_PAGINATION } from '@/shared/constants/enum'
import {
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  MetricCard,
  PageHeader,
  SearchInput,
  useSearchDates,
  StatusTag,
  TableTextCell,
  DetailModal,
} from '@/shared/ui'

import { type AuditEvent, type AuditFilters } from '../api/auditApi'
import {
  useAuditEventDetailQuery,
  useAuditEventsInfiniteQuery,
  useExportAuditCsvMutation,
} from '../hooks'
import styles from './AuditLogPage.module.scss'

const outcomeOptions = ['SUCCEEDED', 'FAILED'] as const
const sourceOptions = ['HTTP', 'WORKER', 'SYSTEM', 'IMPORT'] as const

const readableCode = (value: string) =>
  value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
const shortId = (value: string | null) => (value ? `#${value.slice(-8)}` : '')

export function AuditLogPage() {
  const { t } = useTranslation()
  const can = useActionAccess()
  const permissions = usePermissions()
  const [filters, setFilters] = useState<AuditFilters>({ importantOnly: true })
  const { dates: calendarDates, setDates: setCalendarDates, timeZone } = useZonedDateRange(7)
  const { allTime, selectDate } = useSearchDates(
    [filters.action, filters.entityId, filters.entityType].some((value) => value?.trim()),
  )
  const dates = allTime ? undefined : calendarDates
  const setDates = (range?: Parameters<typeof setCalendarDates>[0]) => {
    selectDate()
    setCalendarDates(range)
  }
  const params = { ...filters, ...dates }
  const [selected, setSelected] = useState<AuditEvent>()
  const [currentPage, setCurrentPage] = useZonedPage()
  const [pageSize, setPageSize] = useState<number>(DEFAULT_TABLE_PAGINATION.defaultPageSize)

  const query = useAuditEventsInfiniteQuery(params, pageSize)
  const detail = useAuditEventDetailQuery(selected?.id)
  const exportCsv = useExportAuditCsvMutation(params)

  const events = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data])
  const firstVisibleRow = (currentPage - 1) * pageSize
  const event = detail.data ?? selected
  const updateFilters = useCallback(
    (nextFilters: AuditFilters) => {
      setCurrentPage(1)
      setFilters(nextFilters)
    },
    [setCurrentPage],
  )

  const totalCount = events.length
  const succeededCount = useMemo(
    () => events.filter((e) => e.outcome === 'SUCCEEDED').length,
    [events],
  )
  const failedCount = useMemo(() => events.filter((e) => e.outcome === 'FAILED').length, [events])

  const localizedCode = useCallback(
    (value: string) =>
      value
        .split(/[._:]+/)
        .filter(Boolean)
        .map((part) =>
          t(`audit.codeTerms.${part.toUpperCase()}`, {
            defaultValue: readableCode(part),
          }),
        )
        .join(' · '),
    [t],
  )

  const columns = useMemo<TableColumnsType<AuditEvent>>(
    () => [
      {
        title: t('audit.columns.time'),
        dataIndex: 'createdAt',
        width: 170,
        render: (value) => <FormattedDateTime value={value} />,
      },
      {
        title: t('audit.columns.actor'),
        width: 220,
        render: (_, event) => {
          const subInfo = [event.actorEmployeeCode, event.actorEmail, shortId(event.actorAccountId)]
            .filter(Boolean)
            .filter((value, index, values) => values.indexOf(value) === index)
            .join(' | ')
          return (
            <Space orientation="vertical" size={0} style={{ maxWidth: '100%' }}>
              <TableTextCell
                value={event.actorLabel ?? String(event.actorSnapshot.email ?? event.actorType)}
                strong
                maxWidth={200}
              />
              {subInfo ? <TableTextCell value={subInfo} secondary maxWidth={200} /> : null}
            </Space>
          )
        },
      },
      {
        title: t('audit.columns.action'),
        dataIndex: 'action',
        width: 150,
        render: (value: string) => <TableTextCell value={localizedCode(value)} maxWidth={130} />,
      },
      {
        title: t('audit.columns.entity'),
        width: 220,
        render: (_, event) => {
          const primaryLabel =
            event.entityLabel ??
            (event.entityType === 'AUTH_SESSION' && event.actorLabel
              ? `${event.actorLabel} - ${t('audit.entities.session')}`
              : localizedCode(event.entityType))
          const subLabel = `${localizedCode(event.entityType)} | ${shortId(event.entityId)}`
          return (
            <Space orientation="vertical" size={0} style={{ maxWidth: '100%' }}>
              <TableTextCell value={primaryLabel} strong maxWidth={200} />
              <TableTextCell value={subLabel} secondary maxWidth={200} />
            </Space>
          )
        },
      },
      {
        title: t('audit.columns.scope'),
        width: 170,
        render: (_, event) =>
          event.scopeType ? (
            <Space orientation="vertical" size={0} style={{ maxWidth: '100%' }}>
              <TableTextCell
                value={event.scopeLabel ?? localizedCode(event.scopeType)}
                strong
                maxWidth={150}
              />
              <TableTextCell
                value={`${localizedCode(event.scopeType)} | ${shortId(event.scopeId)}`}
                secondary
                maxWidth={150}
              />
            </Space>
          ) : (
            t('audit.globalScope')
          ),
      },
      {
        title: t('audit.columns.source'),
        dataIndex: 'source',
        width: 110,
        render: (value) => t(`audit.sources.${value}`, { defaultValue: value }),
      },
      {
        title: t('audit.columns.outcome'),
        width: 120,
        render: (_, event) => (
          <StatusTag status={event.outcome === 'SUCCEEDED' ? 'approved' : 'rejected'}>
            {t(`audit.outcomes.${event.outcome}`)}
          </StatusTag>
        ),
      },
    ],
    [localizedCode, t],
  )

  if (!can('AUDIT:READ', permissions.includes('AUDIT:READ'))) return <AccessDeniedResult />

  return (
    <section className="grid gap-6">
      <PageHeader
        title={t('audit.title')}
        description={t('audit.description')}
        actions={
          can('AUDIT:EXPORT', true) && (
            <Button
              icon={<DownloadOutlined />}
              loading={exportCsv.isPending}
              onClick={() => exportCsv.mutate()}
            >
              {t('audit.exportCsv')}
            </Button>
          )
        }
      />

      {/* Summary Metric Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
        <MetricCard
          icon={<HistoryOutlined />}
          variant="neutral"
          label={t('audit.metrics.total')}
          value={totalCount}
          loading={query.isLoading}
        />
        <MetricCard
          icon={<CheckCircleOutlined />}
          variant="success"
          label={t('audit.metrics.succeeded')}
          value={succeededCount}
          loading={query.isLoading}
        />
        <MetricCard
          icon={<CloseCircleOutlined />}
          variant="danger"
          label={t('audit.metrics.failed')}
          value={failedCount}
          loading={query.isLoading}
        />
        <MetricCard
          icon={<SafetyOutlined />}
          variant="info"
          label={t('audit.metrics.security')}
          value={t('audit.metrics.systemWide')}
          loading={query.isLoading}
        />
      </div>

      {query.error ? (
        <FeedbackAlert
          type="error"
          title={t('audit.loadFailed')}
          action={
            <Button type="link" icon={<ReloadOutlined />} onClick={() => void query.refetch()}>
              {t('audit.retry')}
            </Button>
          }
        />
      ) : null}

      <CoreDataTable
        rowKey="id"
        columns={columns}
        dataSource={events.slice(firstVisibleRow, firstVisibleRow + pageSize)}
        loading={query.isLoading || query.isFetchingNextPage}
        onRow={(event) =>
          can('AUDIT:READ_DETAIL', true, {
            scopeType: event.scopeType?.toLowerCase() ?? 'global',
            scopeId: event.scopeId,
          })
            ? { onClick: () => setSelected(event), className: 'cursor-pointer' }
            : {}
        }
        pagination={{
          ...DEFAULT_TABLE_PAGINATION,
          current: currentPage,
          pageSize,
          total: events.length + (query.hasNextPage ? 1 : 0),
          onChange: (page, nextPageSize) => {
            if (nextPageSize !== pageSize) {
              setCurrentPage(1)
              setPageSize(nextPageSize)
              return
            }

            setCurrentPage(page)
            if (
              query.hasNextPage &&
              !query.isFetchingNextPage &&
              (page - 1) * pageSize >= events.length
            ) {
              void query.fetchNextPage()
            }
          },
        }}
        toolbar={
          <FilterBar label={t('audit.filters.label')} contentClassName={styles.filters}>
            <Select
              aria-label={t('audit.filters.eventView')}
              style={{ minWidth: 168 }}
              value={filters.importantOnly ? 'important' : 'all'}
              options={[
                { value: 'important', label: t('audit.filters.importantEvents') },
                { value: 'all', label: t('audit.filters.allEvents') },
              ]}
              onChange={(view) =>
                updateFilters({ ...filters, importantOnly: view === 'important' })
              }
            />
            <SearchInput
              placeholder={t('audit.filters.action')}
              value={filters.action}
              onSearchChange={(action) =>
                updateFilters({ ...filters, action: action || undefined })
              }
            />
            <SearchInput
              placeholder={t('audit.filters.entityType')}
              value={filters.entityType}
              onSearchChange={(entityType) =>
                updateFilters({ ...filters, entityType: entityType || undefined })
              }
            />
            <SearchInput
              placeholder={t('audit.filters.entityId')}
              value={filters.entityId}
              onSearchChange={(entityId) =>
                updateFilters({ ...filters, entityId: entityId || undefined })
              }
            />
            <Select
              allowClear
              placeholder={t('audit.filters.outcome')}
              options={outcomeOptions.map((value) => ({
                value,
                label: t(`audit.outcomes.${value}`),
              }))}
              onChange={(outcome) => updateFilters({ ...filters, outcome })}
            />
            <Select
              allowClear
              placeholder={t('audit.filters.source')}
              options={sourceOptions.map((value) => ({
                value,
                label: t(`audit.sources.${value}`),
              }))}
              onChange={(source) => updateFilters({ ...filters, source })}
            />
            <DateRangePicker
              timeZone={timeZone}
              value={dates ?? {}}
              placeholder={allTime ? [t('batchSearch.allTime'), ''] : undefined}
              onChange={(range) => {
                setDates(range)
                setCurrentPage(1)
              }}
            />
          </FilterBar>
        }
        emptyText={t('audit.empty')}
      />

      <DetailModal
        open={Boolean(selected)}
        width="min(1000px, 90vw)"
        drawerWidth="min(720px, 60vw)"
        title={t('audit.detailTitle')}
        footer={null}
        onClose={() => setSelected(undefined)}
      >
        {detail.isLoading ? (
          <Result status="info" title={t('audit.loadingDetail')} />
        ) : event ? (
          <>
            <Descriptions
              bordered
              column={2}
              size="small"
              items={[
                {
                  key: 'request',
                  label: t('audit.detail.requestId'),
                  children: event.requestId ?? t('audit.notAvailable'),
                },
                {
                  key: 'ip',
                  label: t('audit.detail.ip'),
                  children: event.ipAddress ?? t('audit.notAvailable'),
                },
                {
                  key: 'actor',
                  label: t('audit.columns.actor'),
                  children: event.actorLabel
                    ? `${event.actorLabel} (${event.actorEmail ?? event.actorType})`
                    : (event.actorAccountId ?? event.actorType),
                },
                {
                  key: 'scope',
                  label: t('audit.columns.scope'),
                  children: event.scopeType
                    ? `${event.scopeLabel ?? localizedCode(event.scopeType)} (${event.scopeId})`
                    : t('audit.globalScope'),
                },
              ]}
            />
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('audit.detail.changes')}
            </Typography.Title>
            <pre
              className="max-h-64 overflow-auto rounded-lg bg-page p-4"
              style={{
                background: 'var(--ant-color-fill-quaternary)',
                border: '1px solid var(--ant-color-border-secondary)',
                padding: 12,
                borderRadius: 6,
              }}
            >
              {JSON.stringify(event.changes ?? {}, null, 2)}
            </pre>
            <Typography.Title level={5} style={{ marginTop: 16 }}>
              {t('audit.detail.metadata')}
            </Typography.Title>
            <pre
              className="max-h-64 overflow-auto rounded-lg bg-page p-4"
              style={{
                background: 'var(--ant-color-fill-quaternary)',
                border: '1px solid var(--ant-color-border-secondary)',
                padding: 12,
                borderRadius: 6,
              }}
            >
              {JSON.stringify(event.metadata, null, 2)}
            </pre>
          </>
        ) : null}
      </DetailModal>
    </section>
  )
}

export default AuditLogPage
