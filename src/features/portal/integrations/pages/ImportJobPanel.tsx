import { useState } from 'react'
import { importJobSource, importJobResults, importJobIssues } from './importJobPresentation'
import { useTranslation } from 'react-i18next'
import { ReloadOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { Alert, Button, Modal, Progress, Select, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { modalQueryOptions } from '@/shared/query/modalQuery'
import {
  CopyableOrderId,
  DetailDrawer,
  FeedbackAlert,
  FormattedDateTime,
  humanizeCode,
  LoadingState,
  StatusTag,
  useFeedbackToast,
} from '@/shared/ui'

import {
  type ImportJobStatus,
  type ImportRawRecord,
  type RawRecordListParams,
  getImportJob,
  listJobRawRecords,
  retryImportJob,
  retryPostImportRawRecords,
} from '../api/integrationApi'
import { integrationKeys } from '../api/integrationKeys'
import { canWriteOrdersForShop } from '../auth/integrationAccess'
import { getExtensionCommandErrorKey } from '../components/extensionHelpers'
import { useImportJobPolling } from '../hooks/useImportJobPolling'
import styles from './IntegrationWorkbenchPage.module.scss'

const ACTIVE_POST_IMPORT_STATUSES = new Set(['QUEUED', 'PROCESSING'])
const EXTENSION_RAW_PAGE_SIZE = 10
const rawFilters = {
  all: {},
  imported: { importStatus: 'IMPORTED' },
  skipped: { importStatus: 'SKIPPED' },
  parseFailed: { normalizeStatus: 'FAILED' },
  importFailed: { importStatus: 'FAILED' },
  postImportFailed: { postImportStatus: 'FAILED' },
} satisfies Record<string, Omit<RawRecordListParams, 'page' | 'limit'>>

type RawFilter = keyof typeof rawFilters

function recordTone(status: string) {
  if (status === 'COMPLETED' || status === 'IMPORTED' || status === 'NORMALIZED') {
    return 'operational'
  }
  if (status === 'FAILED') return 'critical'
  if (status === 'PARTIAL_FAILED') return 'warning'
  if (status === 'SKIPPED' || status === 'CANCELLED') return 'cancelled'
  return 'pending'
}

export interface ImportJobPanelProps {
  readonly account?: CurrentAccount
  readonly jobId?: string
  readonly shopId?: string | null
  readonly commandError?: string | null
  readonly status?: ImportJobStatus
  readonly open: boolean
  readonly onClose: () => void
  readonly presentation?: 'drawer' | 'panel'
  readonly extensionContext?: { commandId: string; shop: string; client: string }
}

export function ImportJobPanel(props: ImportJobPanelProps) {
  return <ImportJobPanelForJob key={props.jobId ?? 'none'} {...props} />
}

function ImportJobPanelForJob({
  account,
  jobId,
  shopId,
  commandError,
  status,
  open,
  onClose,
  presentation = 'drawer',
  extensionContext,
}: ImportJobPanelProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const [rawPage, setRawPage] = useState(1)
  const [rawLimit, setRawLimit] = useState(DEFAULT_PAGE_SIZE)
  const [rawFilter, setRawFilter] = useState<RawFilter>('all')
  const [confirmRetry, setConfirmRetry] = useState(false)
  const [rawDrawerOpen, setRawDrawerOpen] = useState(false)
  const can = useActionAccess()
  const shopScope = shopId ? { scopeType: 'shop', scopeId: shopId } : undefined
  const canPoll = can('ORDER_IMPORTS:READ_PROGRESS', true, shopScope)
  const canRead = can('ORDER_IMPORTS:READ', false, shopScope)
  const progressQuery = useImportJobPolling(open && canPoll ? jobId : undefined, status)
  const detailQuery = useQuery({
    queryKey: integrationKeys.job(jobId ?? ''),
    queryFn: () => getImportJob(jobId!),
    ...modalQueryOptions,
    enabled: open && Boolean(jobId) && !canPoll && canRead,
    retry: false,
  })
  const job = canPoll ? progressQuery : detailQuery
  const progress = canPoll ? progressQuery.data : undefined
  const metadata = canPoll ? progress?.job : canRead ? detailQuery.data : undefined
  const scope = { scopeType: 'shop', scopeId: metadata?.shopId ?? shopId }
  const canRaw = can('ORDER_IMPORTS:READ_RAW', true, scope)
  const loggedCommandError = commandError?.trim()
  const commandErrorKey = getExtensionCommandErrorKey(loggedCommandError)
  const commandNeedsReview = commandErrorKey === 'etsyImportNeedsReview'
  const importError = metadata?.errorMessage?.trim()
  const importErrorCode = metadata?.errorCode
  const importErrorIsReviewCode =
    getExtensionCommandErrorKey(importError) === 'etsyImportNeedsReview'
  const importNeedsReview =
    importErrorIsReviewCode ||
    getExtensionCommandErrorKey(importErrorCode) === 'etsyImportNeedsReview'
  const showCommandNotice =
    loggedCommandError &&
    (commandNeedsReview ? !importNeedsReview : loggedCommandError !== importError)
  const rawPageSize = extensionContext ? EXTENSION_RAW_PAGE_SIZE : rawLimit
  const rawParams = { page: rawPage, limit: rawPageSize, ...rawFilters[rawFilter] }
  const rawRecords = useQuery({
    queryKey: integrationKeys.rawRecords(jobId ?? '', rawParams),
    queryFn: () => listJobRawRecords(jobId!, rawParams),
    ...modalQueryOptions,
    enabled: open && Boolean(jobId) && canRaw,
    retry: false,
    refetchInterval: (query) =>
      (extensionContext && progress?.isTerminal === false) ||
      query.state.data?.items.some(({ postImportStatus }) =>
        ACTIVE_POST_IMPORT_STATUSES.has(postImportStatus),
      )
        ? 5_000
        : false,
  })
  const retry = useMutation({
    mutationFn: () => retryImportJob(jobId!),
    onSuccess: async () => {
      setConfirmRetry(false)
      showFeedbackToast(
        'success',
        t('portal.integrations.panel.retryQueued', { defaultValue: 'Import retry completed' }),
      )
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey:
            extensionContext || !canPoll
              ? integrationKeys.job(jobId!)
              : integrationKeys.jobProgress(jobId!),
        }),
        queryClient.invalidateQueries({ queryKey: [...integrationKeys.all, 'jobs'] }),
      ])
    },
    onError: (error) =>
      showFeedbackToast(
        'error',
        t('portal.integrations.panel.retryFailed', { defaultValue: 'Import retry failed' }),
        error.message,
      ),
  })
  const retryPostImport = useMutation({
    mutationFn: (rawRecordId: string) => retryPostImportRawRecords(jobId!, [rawRecordId]),
    onSuccess: async (result) => {
      showFeedbackToast(
        result.queuedCount > 0 ? 'success' : 'warning',
        t('portal.integrations.panel.postImportRetryQueued', {
          defaultValue: `${result.queuedCount} mapping retry queued`,
        }),
      )
      if (extensionContext || !canPoll) {
        await queryClient.invalidateQueries({ queryKey: integrationKeys.job(jobId!) })
      } else {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: integrationKeys.jobProgress(jobId!) }),
          queryClient.invalidateQueries({
            queryKey: integrationKeys.rawRecords(jobId!, rawParams),
          }),
        ])
      }
    },
    onError: (error) =>
      showFeedbackToast(
        'error',
        t('portal.integrations.panel.postImportRetryFailed', {
          defaultValue: 'Mapping retry failed',
        }),
        error.message,
      ),
  })
  const canRetry =
    can(
      'ORDER_IMPORTS:RETRY',
      Boolean(account && canWriteOrdersForShop(account, metadata?.shopId ?? null)),
      scope,
    ) && ['FAILED', 'PARTIAL_FAILED'].includes(metadata?.status ?? status ?? '')
  const canRetryPostImport = can(
    'ORDER_IMPORTS:RETRY_POST_IMPORT',
    Boolean(account && canWriteOrdersForShop(account, metadata?.shopId ?? null)),
    scope,
  )
  const renderMappingRetry = (raw: ImportRawRecord) => {
    if (
      !canRetryPostImport ||
      raw.importStatus !== 'IMPORTED' ||
      !raw.orderItemId ||
      raw.postImportStatus === 'COMPLETED' ||
      ACTIVE_POST_IMPORT_STATUSES.has(raw.postImportStatus)
    ) {
      return null
    }
    return (
      <Button
        size="small"
        loading={retryPostImport.isPending}
        onClick={() => retryPostImport.mutate(raw.id)}
      >
        {t(
          metadata?.source === 'AMAZON_EXTENSION_REPORT'
            ? 'portal.integrations.raw.retryProcessing'
            : 'portal.integrations.raw.retryMapping',
        )}
      </Button>
    )
  }
  const isAmazonExtensionImport = metadata?.source === 'AMAZON_EXTENSION_REPORT'
  const progressItems = progress
    ? [
        {
          key: 'parse',
          label: t('portal.integrations.panel.parseProgress', { defaultValue: 'Parse file' }),
          phase: progress.phases.parse,
        },
        {
          key: 'import',
          label: t(
            isAmazonExtensionImport
              ? 'portal.integrations.panel.ordersSaved'
              : 'portal.integrations.panel.importProgress',
          ),
          phase: progress.phases.import,
        },
        {
          key: 'postImport',
          label: t(
            isAmazonExtensionImport
              ? 'portal.integrations.panel.processingCompleted'
              : 'portal.integrations.panel.postImportProgress',
          ),
          phase: progress.phases.postImport,
        },
      ]
    : []

  const rawColumns: TableColumnsType<ImportRawRecord> = [
    {
      title: t('portal.integrations.raw.row', { defaultValue: 'Row' }),
      dataIndex: 'rowNumber',
      width: extensionContext ? 54 : 80,
    },
    {
      title: t('portal.integrations.raw.reference', { defaultValue: 'Reference' }),
      align: extensionContext ? 'left' : undefined,
      width: extensionContext ? 210 : 240,
      render: (_, raw) => (
        <>
          <CopyableOrderId value={raw.externalOrderId} fallback="—" />
          {extensionContext ? (
            <div className={styles.rawNote}>
              {[raw.externalItemId, raw.sku || raw.asin].filter(Boolean).join(' · ')}
            </div>
          ) : (
            <> / {raw.externalItemId ?? '-'}</>
          )}
        </>
      ),
    },
    ...(['normalizeStatus', 'importStatus', 'postImportStatus'] as const).map((field) => ({
      title: extensionContext
        ? t(`portal.integrations.raw.stage.${field}`)
        : t(`portal.integrations.raw.${field}`, { defaultValue: field }),
      dataIndex: field,
      width: extensionContext ? 108 : 128,
      render: (value: string) => (
        <StatusTag status={extensionContext && value === 'SKIPPED' ? 'draft' : recordTone(value)}>
          {t(`portal.integrations.recordStatuses.${value}`, {
            defaultValue: humanizeCode(value),
          })}
        </StatusTag>
      ),
    })),
  ]

  if (extensionContext) {
    rawColumns.push({
      title: t('portal.integrations.raw.notes'),
      align: 'left',
      key: 'notes',
      width: 225,
      render: (_, raw) => {
        const notes = [
          { stage: 'import', code: raw.errorCode, message: raw.errorMessage },
          {
            stage: 'postImport',
            code: raw.postImportErrorCode,
            message: raw.postImportErrorMessage,
          },
        ].filter(({ code, message }) => code || message)
        const retryMapping = renderMappingRetry(raw)
        if (!notes.length && !retryMapping) return '—'
        return (
          <div className={styles.rawDiagnostics}>
            {notes.map(({ stage, code, message }) => (
              <div className={styles.rawNote} key={stage}>
                {message ? <div>{message}</div> : null}
                {code && code !== message ? (
                  <Typography.Text type="secondary">{code}</Typography.Text>
                ) : null}
              </div>
            ))}
            {retryMapping}
          </div>
        )
      },
    })
  } else {
    rawColumns.push({
      title: t('portal.integrations.raw.actions', { defaultValue: 'Actions' }),
      width: 132,
      render: (_, raw) => renderMappingRetry(raw),
    })
  }

  const counts = metadata?.resultSummary
  const outcomes = metadata
    ? [
        ...(counts?.createdOrders != null && counts.updatedOrders != null
          ? [
              { key: 'ordersCreated', value: counts.createdOrders },
              { key: 'ordersUpdated', value: counts.updatedOrders },
            ]
          : [{ key: 'rowsImported', value: metadata.importedCount }]),
        { key: 'rowsSkipped', value: metadata.skippedCount },
        { key: 'rowsFailed', value: metadata.failedCount, danger: true },
      ]
    : []
  const dateFormat =
    i18n.resolvedLanguage === 'vi' ? 'DD/MM/YYYY · HH:mm:ss' : 'MMM D, YYYY · HH:mm:ss'
  const rawTable = (
    <CoreDataTable
      tableLayout="fixed"
      size={extensionContext ? 'small' : undefined}
      scroll={{ x: extensionContext ? 815 : 960 }}
      columns={rawColumns}
      dataSource={rawRecords.data?.items ?? []}
      loading={rawRecords.isLoading}
      rowKey="id"
      pagination={{
        current: rawPage,
        pageSize: rawPageSize,
        total: rawRecords.data?.pagination.total,
        showSizeChanger: extensionContext ? false : undefined,
        onChange: (page, limit) => {
          setRawPage(page)
          if (!extensionContext) setRawLimit(limit)
        },
      }}
    />
  )
  const rawError = rawRecords.error ? (
    <FeedbackAlert
      type="error"
      title={t('portal.integrations.panel.rawRecordsUnavailable')}
      action={
        <Button
          aria-label={t('portal.integrations.panel.retryRawRecords')}
          icon={<ReloadOutlined aria-hidden />}
          type="link"
          onClick={() => void rawRecords.refetch()}
        >
          {t('portal.integrations.retry')}
        </Button>
      }
    />
  ) : null

  const detailContent = (
    <div className={styles.executionDetail}>
      {showCommandNotice ? (
        <Alert
          className={styles.executionNotice}
          type={commandNeedsReview ? 'warning' : 'error'}
          showIcon
          title={t(`extensionCommandErrors.${commandErrorKey}`)}
          description={commandErrorKey === 'seeDetails' ? loggedCommandError : undefined}
        />
      ) : null}
      {importNeedsReview || importError ? (
        <Alert
          className={styles.executionNotice}
          type={importNeedsReview ? 'warning' : 'error'}
          showIcon
          title={
            importNeedsReview ? t('extensionCommandErrors.etsyImportNeedsReview') : importError
          }
          description={
            importNeedsReview
              ? importErrorIsReviewCode
                ? undefined
                : importError
              : importErrorCode
          }
        />
      ) : null}
      {job.isLoading ? <LoadingState variant="card" /> : null}
      {job.error ? (
        <FeedbackAlert
          type="error"
          title={t('portal.integrations.panel.unavailable', {
            defaultValue: 'Import job is unavailable',
          })}
          action={
            <Button
              icon={<ReloadOutlined aria-hidden />}
              type="link"
              onClick={() => void job.refetch()}
            >
              {t('portal.integrations.retry', { defaultValue: 'Retry' })}
            </Button>
          }
        />
      ) : null}
      {metadata ? (
        <div className={extensionContext ? styles.extensionImportDetail : styles.panelContent}>
          <section className={styles.executionSummary}>
            <Typography.Title level={5} className={styles.executionSummaryTitle}>
              {extensionContext
                ? t('portal.integrations.panel.execution')
                : t('portal.integrations.panel.summary', { defaultValue: 'Summary' })}
            </Typography.Title>
            <dl
              className={extensionContext ? styles.extensionExecutionFacts : styles.executionFacts}
            >
              <div>
                <dt>{t('portal.integrations.panel.importStatus')}</dt>
                <dd>
                  <StatusTag status={recordTone(metadata.status)}>
                    {t(`portal.integrations.statuses.${metadata.status}`, {
                      defaultValue: humanizeCode(metadata.status),
                    })}
                  </StatusTag>
                </dd>
              </div>
              <div>
                <dt>{t('portal.integrations.jobs.source')}</dt>
                <dd>{importJobSource(metadata, t)}</dd>
              </div>
              {extensionContext ? (
                <>
                  <div>
                    <dt>{t('portal.extensions.logs.table.shop')}</dt>
                    <dd>{extensionContext.shop}</dd>
                  </div>
                  <div>
                    <dt>{t('portal.integrations.panel.extensionClient')}</dt>
                    <dd>{extensionContext.client}</dd>
                  </div>
                </>
              ) : null}
              <div>
                <dt>{t('portal.integrations.panel.started')}</dt>
                <dd>
                  <FormattedDateTime
                    value={metadata.startedAt}
                    format={extensionContext ? dateFormat : undefined}
                    showRelative={!extensionContext}
                  />
                </dd>
              </div>
              <div>
                <dt>{t('portal.integrations.panel.finished')}</dt>
                <dd>
                  <FormattedDateTime
                    value={metadata.finishedAt}
                    format={extensionContext ? dateFormat : undefined}
                    showRelative={!extensionContext}
                  />
                </dd>
              </div>
              {extensionContext ? (
                <div>
                  <dt>{t('portal.integrations.panel.commandId')}</dt>
                  <dd>
                    <Typography.Text copyable>{extensionContext.commandId}</Typography.Text>
                  </dd>
                </div>
              ) : null}
              {extensionContext ? null : (
                <div className={styles.importJobResult}>
                  <dt>{t('portal.integrations.panel.imported')}</dt>
                  <dd>
                    <div>{importJobResults(metadata, t)}</div>
                    {importJobIssues(metadata, t)}
                  </dd>
                </div>
              )}
            </dl>
            {extensionContext ? (
              <>
                <Typography.Title level={5} className={styles.executionSummaryTitle}>
                  {t('portal.integrations.panel.results')}
                </Typography.Title>
                <dl className={styles.importOutcomeGrid}>
                  {outcomes.map(({ key, value, danger }) => (
                    <div key={key}>
                      <dt>{t(`portal.integrations.panel.outcomes.${key}`)}</dt>
                      <dd>
                        <Typography.Text type={danger && value ? 'danger' : undefined}>
                          {value.toLocaleString(i18n.resolvedLanguage)}
                        </Typography.Text>
                      </dd>
                    </div>
                  ))}
                </dl>
                {importJobIssues(metadata, t)}
                {progress && (
                  <Typography.Title level={5} className={styles.executionSummaryTitle}>
                    {t('portal.integrations.panel.processingStages')}
                  </Typography.Title>
                )}
              </>
            ) : null}
            <div className={styles.progressList}>
              {progressItems.map(({ key, label, phase }) => (
                <div className={styles.progressRow} key={key}>
                  <div className={styles.progressMeta}>
                    <Typography.Text strong>{label}</Typography.Text>
                    <Typography.Text type="secondary">
                      {isAmazonExtensionImport && key === 'import'
                        ? t('portal.integrations.panel.savedRows', {
                            count: progress?.phases.import.imported ?? 0,
                          })
                        : `${phase.completed + (extensionContext && !isAmazonExtensionImport && key === 'postImport' ? phase.failed : 0)}/${phase.total}`}
                      {phase.failed
                        ? ` · ${t('portal.integrations.panel.phaseFailed', { count: phase.failed })}`
                        : ''}
                      {phase.processing
                        ? ` · ${t('portal.integrations.panel.phaseProcessing', { count: phase.processing })}`
                        : ''}
                      {phase.queued
                        ? ` · ${t('portal.integrations.panel.phaseQueued', { count: phase.queued })}`
                        : ''}
                      {extensionContext && key !== 'postImport' && phase.skipped
                        ? ` · ${t('portal.integrations.panel.phaseSkipped', { count: phase.skipped })}`
                        : ''}
                    </Typography.Text>
                  </div>
                  <Progress
                    size="small"
                    showInfo={false}
                    aria-label={label}
                    percent={phase.percentage}
                    status={
                      phase.failed ? 'exception' : phase.percentage >= 100 ? 'success' : 'active'
                    }
                  />
                </div>
              ))}
            </div>
            {progress?.issues.open ? (
              <FeedbackAlert
                type="warning"
                title={t('portal.integrations.panel.openIssues', {
                  defaultValue: `${progress.issues.open} open import issues`,
                  count: progress.issues.open,
                })}
              />
            ) : null}
          </section>
          {canRaw && extensionContext ? (
            <section className={styles.executionSummary}>
              <div className={styles.importRowsHeader}>
                <Typography.Title level={5} className={styles.executionSummaryTitle}>
                  {t('portal.integrations.raw.results')}
                </Typography.Title>
                <Select<RawFilter>
                  aria-label={t('portal.integrations.raw.filterLabel')}
                  virtual={false}
                  value={rawFilter}
                  options={(Object.keys(rawFilters) as RawFilter[]).map((value) => ({
                    value,
                    label: t(`portal.integrations.raw.filters.${value}`),
                  }))}
                  onChange={(value) => {
                    setRawFilter(value)
                    setRawPage(1)
                  }}
                  className={styles.importRowsFilter}
                />
              </div>
              {rawError ?? rawTable}
            </section>
          ) : canRaw && presentation !== 'panel' ? (
            <section>
              <Typography.Title level={3}>
                {t('portal.integrations.panel.rawRecords', { defaultValue: 'Raw records' })}
              </Typography.Title>
              {rawTable}
              {rawError}
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  )

  const retryAction = canRetry ? (
    <Button onClick={() => setConfirmRetry(true)}>
      {t('portal.integrations.panel.retry', { defaultValue: 'Retry import' })}
    </Button>
  ) : null

  return (
    <>
      {presentation === 'panel' ? (
        <DetailDrawer
          destroyOnClose
          open={open}
          width={extensionContext ? 'min(1200px, 94vw)' : 'min(960px, 94vw)'}
          drawerWidth={extensionContext ? 'min(1100px, 94vw)' : undefined}
          styles={
            extensionContext
              ? { body: { maxHeight: 'calc(100dvh - 96px)', overscrollBehaviorY: 'contain' } }
              : undefined
          }
          title={`${t('portal.integrations.panel.title', { defaultValue: 'Import job' })} ${jobId ?? ''}`}
          onClose={onClose}
          footer={retryAction ?? null}
          allowModeToggle
          allowMaximize
        >
          <aside
            aria-label={t('portal.integrations.panel.detailRegion', {
              defaultValue: 'Import job details',
            })}
            className={styles.executionDetail}
          >
            {detailContent}
            {extensionContext ? null : (
              <div className={styles.importJobActions}>
                {canRaw ? (
                  <Button onClick={() => setRawDrawerOpen(true)}>
                    {t('portal.integrations.panel.viewRawRecords', {
                      defaultValue: 'View raw records',
                    })}
                  </Button>
                ) : null}
              </div>
            )}
          </aside>
          <DetailDrawer
            destroyOnClose
            open={!extensionContext && rawDrawerOpen}
            title={t('portal.integrations.panel.rawRecords', { defaultValue: 'Raw records' })}
            width="min(1560px, 95vw)"
            wrapClassName={styles.rawRecordsModalWrap}
            style={{ paddingBottom: 0 }}
            styles={{ body: { minHeight: 0, overscrollBehaviorY: 'contain' } }}
            onClose={() => setRawDrawerOpen(false)}
            footer={null}
            allowModeToggle
            allowMaximize
          >
            {rawError ?? rawTable}
          </DetailDrawer>
        </DetailDrawer>
      ) : (
        <DetailDrawer
          open={open}
          width="min(1500px, 94vw)"
          title={`${t('portal.integrations.panel.title', { defaultValue: 'Import job' })} ${jobId ?? ''}`}
          onClose={onClose}
          footer={retryAction}
        >
          {detailContent}
        </DetailDrawer>
      )}
      <Modal
        open={confirmRetry}
        title={t('portal.integrations.panel.confirmTitle', { defaultValue: 'Retry this import?' })}
        okText={t('portal.integrations.panel.confirmRetry', { defaultValue: 'Confirm retry' })}
        cancelText={t('portal.integrations.cancel', { defaultValue: 'Cancel' })}
        confirmLoading={retry.isPending}
        onCancel={() => setConfirmRetry(false)}
        onOk={() => retry.mutate()}
      >
        {t('portal.integrations.panel.confirmDescription', {
          defaultValue: 'Failed rows and eligible post-import work will be retried.',
        })}
      </Modal>
    </>
  )
}
