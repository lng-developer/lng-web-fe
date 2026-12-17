import { useActionAccess } from '@/shared/auth/permissions'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouteLoaderData } from 'react-router-dom'
import {
  AppstoreOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  PictureOutlined,
  ScissorOutlined,
  SettingOutlined,
  StopOutlined,
  TrophyOutlined,
} from '@ant-design/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { TableColumnsType } from 'antd'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'
import { Button, Select, Space, Tag, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { ApiError } from '@/shared/api/apiError'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { AuthenticatedMediaImage, downloadMediaAsset } from '@/shared/media'
import {
  CopyableSku,
  DataFreshness,
  DateRangePicker,
  FeedbackAlert,
  FilterBar,
  FormattedDateTime,
  MetricCard,
  ProductInfoCell,
  SearchInput,
  useBatchSearch,
  SectionCard,
  StatusTag,
  TableTextCell,
  useDebouncedValue,
  useFeedbackToast,
} from '@/shared/ui'

import {
  getWorkScore,
  overrideWorkScore,
  voidWorkScore,
  type WorkScoreDetail,
  type WorkScoreLevel,
  type WorkScoreListItem,
  type WorkScoreSourceType,
} from '../api/workScoreApi'
import { workScoreKeys } from '../api/workScoreKeys'
import { useWorkScoreDetailQuery, useWorkScoresQuery, useWorkScoreSummaryQuery } from '../hooks'
import { WorkScoreAdjustmentModal } from './WorkScoreAdjustmentModal'
import { WorkScoreDetailDrawer } from './WorkScoreDetailDrawer'
import { WorkScoreRuleModal } from './WorkScoreRuleModal'
import styles from './WorkScoreWorkbenchPage.module.scss'

export type WorkScoreScope = 'DESIGN' | 'PRODUCTION' | 'ALL'

export interface WorkScoreWorkbenchPageProps {
  readonly account?: CurrentAccount
  readonly scope?: WorkScoreScope
}

const RULE_SOURCE_TYPES: WorkScoreSourceType[] = ['DESIGN_SUBMISSION', 'PRODUCTION_SCALE']
const DESIGN_TASK_TYPES = ['PSD_TEMPLATE', 'IDEA', 'PNG_ASSET', 'MOCKUP', 'CLONE']
const SCALE_DIFFICULTIES: Array<'NORMAL' | 'HARD' | 'SPECIAL'> = ['NORMAL', 'HARD', 'SPECIAL']
const objectIdPattern = /^[a-f\d]{24}$/i
const defaultAssetPreview =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><rect width='100' height='100' rx='10' fill='%23f1f5f9'/><path d='M28 70h44M34 30h32v28H34z' fill='none' stroke='%2394a3b8' stroke-width='6' stroke-linecap='round' stroke-linejoin='round'/></svg>"

function textOrNull(value: unknown) {
  const text = String(value || '').trim()
  return text && !objectIdPattern.test(text) ? text : null
}

export function WorkScoreWorkbenchPage({
  account: accountProp,
  scope = 'ALL',
}: WorkScoreWorkbenchPageProps) {
  const { t } = useTranslation()
  const loaded = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const account = accountProp ?? loaded
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()

  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const searchLabel =
    scope === 'DESIGN'
      ? t('portal.workScores.searchDesign')
      : scope === 'PRODUCTION'
        ? t('portal.workScores.searchScale')
        : t('portal.workScores.search')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [sourceType, setSourceType] = useState<WorkScoreSourceType>()
  const [taskType, setTaskType] = useState<string>()
  const [scaleDifficultyLevel, setScaleDifficultyLevel] = useState<'NORMAL' | 'HARD' | 'SPECIAL'>()
  const [scoreStatus, setScoreStatus] = useState<'ACTIVE' | 'VOIDED' | 'ALL'>('ACTIVE')
  const { dates: calendarDates, setDates: setCalendarDates, timeZone } = useZonedDateRange(7)
  function onSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }
  const batch = useBatchSearch({
    search: debouncedSearch,
    onSearchChange,
    fields: ['orderId', 'sku'],
  })
  const { allTime, selectDate, params: batchParams } = batch
  const dates = allTime ? undefined : calendarDates
  const [selectedId, setSelectedId] = useState<string>()
  const [ruleModalOpen, setRuleModalOpen] = useState(false)
  const [adjustment, setAdjustment] = useState<{
    mode: 'override' | 'void'
    score: WorkScoreDetail
  }>()

  const permissions = useMemo(
    () =>
      account
        ? [...account.permissions, ...account.scopes.flatMap((scope) => scope.permissions)]
        : [],
    [account],
  )
  const can = useActionAccess()
  const legacyAdjust = permissions.includes('WORK_SCORES:ADJUST')
  const canAdjust =
    can('WORK_SCORES:OVERRIDE', legacyAdjust) || can('WORK_SCORES:VOID', legacyAdjust)
  const canEditRules =
    can('WORK_SCORE_RULES:READ', legacyAdjust, { scopeType: 'global' }) &&
    can('WORK_SCORE_RULES:UPDATE', legacyAdjust, { scopeType: 'global' })

  const effectiveSourceType: WorkScoreSourceType | undefined = useMemo(() => {
    if (scope === 'DESIGN') return 'DESIGN_SUBMISSION'
    if (scope === 'PRODUCTION') return 'PRODUCTION_SCALE'
    return sourceType
  }, [scope, sourceType])

  const summaryParams = useMemo(
    () => ({
      search: batchParams.batchSearch ? undefined : debouncedSearch || undefined,
      ...batchParams,
      sourceType: effectiveSourceType,
      taskType: scope === 'DESIGN' ? taskType : undefined,
      scaleDifficultyLevel: scope === 'PRODUCTION' ? scaleDifficultyLevel : undefined,
      scoreStatus,
      ...dates,
    }),
    [
      debouncedSearch,
      batchParams,
      effectiveSourceType,
      scope,
      taskType,
      scaleDifficultyLevel,
      scoreStatus,
      dates,
    ],
  )

  const params = useMemo(
    () => ({ ...summaryParams, page, limit: pageSize }),
    [summaryParams, page, pageSize],
  )
  const canRead = can('WORK_SCORES:READ', true) || can('WORK_SCORES:READ_SELF', true)
  const canSummarize = can('WORK_SCORES:SUMMARIZE', true) || can('WORK_SCORES:SUMMARIZE_SELF', true)
  const rows = useWorkScoresQuery(params, canRead)
  const summary = useWorkScoreSummaryQuery(summaryParams, canSummarize)
  const detail = useWorkScoreDetailQuery(selectedId)

  const mutation = useMutation({
    mutationFn: async (input: {
      points?: number
      scoreLevel?: WorkScoreDetail['scoreLevel']
      reason: string
      expectedVersion: number
      targetId?: string
    }) => {
      const targetId = input.targetId ?? adjustment?.score.id
      const isVoid = input.points === undefined && !input.scoreLevel
      if (!targetId) throw new Error(t('portal.workScores.actionFailed'))

      if (isVoid) {
        return voidWorkScore(targetId, {
          reason: input.reason,
          expectedVersion: input.expectedVersion,
        })
      }
      return overrideWorkScore(targetId, {
        points: input.points!,
        scoreLevel: input.scoreLevel,
        reason: input.reason,
        expectedVersion: input.expectedVersion,
      })
    },
    onSuccess: async () => {
      setAdjustment(undefined)
      await queryClient.invalidateQueries({ queryKey: workScoreKeys.all })
      toast('success', t('portal.workScores.updated'))
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status === 409 && adjustment) {
        const freshScore = await queryClient.fetchQuery({
          queryKey: workScoreKeys.detail(adjustment.score.id),
          queryFn: () => getWorkScore(adjustment.score.id),
        })
        setAdjustment((current) => (current ? { ...current, score: freshScore } : current))
      }
      toast('error', error instanceof Error ? error.message : t('portal.workScores.actionFailed'))
    },
  })
  const taskTypeLabel = useCallback(
    (value: string) => t(`portal.workScores.taskTypes.${value}`, { defaultValue: value }),
    [t],
  )
  const scaleDifficultyLabel = useCallback(
    (value: string) => t(`portal.workScores.scaleDifficulties.${value}`, { defaultValue: value }),
    [t],
  )

  const openAction = useCallback((mode: 'override' | 'void', score: WorkScoreDetail) => {
    setSelectedId(undefined)
    setAdjustment({ mode, score })
  }, [])

  const handleDrawerOverride = useCallback(
    async (input: {
      points: number
      scoreLevel?: WorkScoreLevel
      reason: string
      expectedVersion: number
    }) => {
      if (!detail.data) return
      await mutation.mutateAsync({
        targetId: detail.data.id,
        points: input.points,
        scoreLevel: input.scoreLevel,
        reason: input.reason,
        expectedVersion: input.expectedVersion,
      })
    },
    [detail.data, mutation],
  )

  const handleDrawerVoid = useCallback(
    async (input: { reason: string; expectedVersion: number }) => {
      if (!detail.data) return
      await mutation.mutateAsync({
        targetId: detail.data.id,
        reason: input.reason,
        expectedVersion: input.expectedVersion,
      })
    },
    [detail.data, mutation],
  )

  const columns = useMemo<TableColumnsType<WorkScoreListItem>>(
    () => [
      {
        title: t('portal.workScores.columns.asset', { defaultValue: 'Asset' }),
        width: scope === 'DESIGN' ? 290 : 220,
        render: (_, row) => {
          const snapshot = row.contextSnapshot ?? {}
          const taskType = textOrNull(snapshot.taskType)
          const title =
            textOrNull(snapshot.slotLabel) ||
            textOrNull(snapshot.taskTitle) ||
            textOrNull(snapshot.fileName) ||
            taskType ||
            t(`portal.workScores.sources.${row.sourceType}`)
          const sku =
            textOrNull(snapshot.sku) ||
            textOrNull(snapshot.externalOrderId) ||
            textOrNull(snapshot.asin) ||
            title
          const listingImageUrl =
            textOrNull(snapshot.productImageUrl) ||
            textOrNull(snapshot.listingPreviewImageUrl) ||
            textOrNull(snapshot.mainListingImageUrl)
          const shouldUseListingImage =
            row.sourceType === 'DESIGN_SUBMISSION' && taskType === 'PSD_TEMPLATE'
          const image =
            listingImageUrl && shouldUseListingImage ? (
              <img alt={title} className={styles.assetThumb} src={listingImageUrl} />
            ) : row.assetDownloadUrl &&
              !shouldUseListingImage &&
              can('MEDIA:DOWNLOAD', true, { scopeType: 'shop', scopeId: row.shopId }) ? (
              <AuthenticatedMediaImage
                downloadUrl={row.assetDownloadUrl}
                alt={title}
                className={styles.assetThumb}
                fallback={listingImageUrl || defaultAssetPreview}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <img
                alt={title}
                className={styles.assetThumb}
                src={listingImageUrl || defaultAssetPreview}
              />
            )
          const identifier = textOrNull(snapshot.sku) ? (
            <CopyableSku strong value={textOrNull(snapshot.sku)} />
          ) : (
            <Typography.Text className={styles.assetName} title={sku}>
              {sku}
            </Typography.Text>
          )
          if (scope === 'DESIGN') {
            return (
              <ProductInfoCell
                image={image}
                title={identifier}
                details={
                  <Space orientation="vertical" size={0}>
                    {title !== sku && title !== taskType && (
                      <TableTextCell secondary value={title} maxWidth={210} />
                    )}
                    <Typography.Text type="secondary">
                      {taskTypeLabel(taskType || 'OTHER')}
                    </Typography.Text>
                  </Space>
                }
              />
            )
          }
          return (
            <div className={styles.assetCell}>
              {image}
              <div className={styles.assetMeta}>
                {identifier}
                <TableTextCell secondary value={title} maxWidth={140} />
              </div>
            </div>
          )
        },
      },
      ...(scope === 'DESIGN'
        ? []
        : scope === 'PRODUCTION'
          ? [
              {
                title: t('portal.workScores.rules.scaleDifficulty', {
                  defaultValue: 'Độ khó Scale',
                }),
                width: 150,
                render: (_: unknown, row: WorkScoreListItem) => {
                  const snapshot = row.contextSnapshot ?? {}
                  const level = textOrNull(snapshot.scaleDifficultyLevel) || 'NORMAL'
                  const color =
                    level === 'SPECIAL' ? 'purple' : level === 'HARD' ? 'orange' : 'blue'
                  return <Tag color={color}>{scaleDifficultyLabel(level)}</Tag>
                },
              },
            ]
          : [
              {
                title: t('portal.workScores.columns.source'),
                width: 190,
                render: (_: unknown, row: WorkScoreListItem) => {
                  const snapshot = row.contextSnapshot ?? {}
                  const subtype =
                    row.sourceType === 'DESIGN_SUBMISSION'
                      ? snapshot.taskType
                      : snapshot.scaleDifficultyLevel
                  return (
                    <Space orientation="vertical" size={2}>
                      <StatusTag
                        status={row.sourceType === 'DESIGN_SUBMISSION' ? 'processing' : 'ready'}
                      >
                        {t(`portal.workScores.sources.${row.sourceType}`)}
                      </StatusTag>
                      {subtype ? (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {row.sourceType === 'DESIGN_SUBMISSION'
                            ? taskTypeLabel(String(subtype))
                            : scaleDifficultyLabel(String(subtype))}
                        </Typography.Text>
                      ) : null}
                    </Space>
                  )
                },
              },
            ]),
      {
        title:
          scope === 'DESIGN'
            ? t('portal.workScores.columns.designer', { defaultValue: 'Designer' })
            : scope === 'PRODUCTION'
              ? t('portal.workScores.columns.scaler', { defaultValue: 'Scaler' })
              : t('portal.workScores.columns.worker'),
        width: 180,
        render: (_, row) => <TableTextCell strong value={row.workerName || row.workerId} />,
      },
      {
        title: t('portal.workScores.columns.points'),
        width: 110,
        render: (_, row) => (
          <Typography.Text
            strong
            style={{
              color:
                row.finalPoints !== row.basePoints ? 'var(--ant-color-primary-text)' : undefined,
            }}
          >
            {row.finalPoints}{' '}
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {t('portal.workScores.units.basePoints', { count: row.basePoints })}
            </Typography.Text>
          </Typography.Text>
        ),
      },
      {
        title: t('portal.workScores.columns.status'),
        dataIndex: 'status',
        width: scope === 'DESIGN' ? 150 : 100,
        render: (value, row) => {
          const status = (
            <StatusTag status={value === 'ACTIVE' ? 'operational' : 'cancelled'}>
              {t(`portal.workScores.statuses.${value}`)}
            </StatusTag>
          )
          return scope === 'DESIGN' ? (
            <Space orientation="vertical" size={2}>
              {status}
              <FormattedDateTime value={row.scoredAt} showRelative={false} />
            </Space>
          ) : (
            status
          )
        },
      },
      ...(scope === 'DESIGN'
        ? []
        : [
            {
              title: t('portal.workScores.columns.scoredAt'),
              dataIndex: 'scoredAt',
              width: 160,
              render: (value: string) => <FormattedDateTime value={value} />,
            },
          ]),
      {
        title: t('portal.workScores.columns.action'),
        width: 140,
        render: (_, row) => (
          <Space size={4}>
            <Button
              title={t('portal.workScores.actions.view')}
              aria-label={t('portal.workScores.actions.view')}
              size="small"
              icon={<EyeOutlined />}
              onClick={(event) => {
                event.stopPropagation()
                setSelectedId(row.id)
              }}
            />
            {row.assetDownloadUrl &&
            can('MEDIA:DOWNLOAD', true, { scopeType: 'shop', scopeId: row.shopId }) ? (
              <Button
                title={t('portal.workScores.actions.download')}
                aria-label={t('portal.workScores.actions.download')}
                size="small"
                icon={<DownloadOutlined />}
                onClick={(event) => {
                  event.stopPropagation()
                  void downloadMediaAsset(row.assetDownloadUrl!)
                }}
              />
            ) : null}
            {canAdjust && row.status === 'ACTIVE' ? (
              <>
                {can('WORK_SCORES:OVERRIDE', legacyAdjust, {
                  scopeType: 'shop',
                  scopeId: row.shopId,
                }) && (
                  <Button
                    title={t('portal.workScores.actions.override')}
                    aria-label={t('portal.workScores.actions.override')}
                    size="small"
                    icon={<EditOutlined />}
                    onClick={(event) => {
                      event.stopPropagation()
                      openAction('override', row)
                    }}
                  />
                )}
                {can('WORK_SCORES:VOID', legacyAdjust, {
                  scopeType: 'shop',
                  scopeId: row.shopId,
                }) && (
                  <Button
                    danger
                    title={t('portal.workScores.actions.void')}
                    aria-label={t('portal.workScores.actions.void')}
                    size="small"
                    icon={<StopOutlined />}
                    onClick={(event) => {
                      event.stopPropagation()
                      openAction('void', row)
                    }}
                  />
                )}
              </>
            ) : null}
          </Space>
        ),
      },
    ],
    [can, legacyAdjust, canAdjust, openAction, scaleDifficultyLabel, scope, t, taskTypeLabel],
  )

  const designFiles = summary.data?.bySourceType?.find((item) => item._id === 'DESIGN_SUBMISSION')
  const scaleFiles = summary.data?.bySourceType?.find((item) => item._id === 'PRODUCTION_SCALE')
  const topWorkers = useMemo(
    () => (summary.data?.byWorker ?? []).slice(0, 5),
    [summary.data?.byWorker],
  )

  const handleRow = useCallback(
    (row: WorkScoreListItem) => ({
      onClick: () => setSelectedId(row.id),
    }),
    [],
  )

  return (
    <section className={styles.page}>
      <WorkspaceRefresh
        queries={[...(canRead ? [rows] : []), ...(canSummarize ? [summary] : [])]}
        disabled={search !== debouncedSearch}
      />
      {canSummarize && summary.error && !rows.error ? (
        <FeedbackAlert
          type="warning"
          title={t('portal.workScores.unavailable')}
          action={<Button onClick={() => void summary.refetch()}>{t('common.retry')}</Button>}
        />
      ) : null}

      {/* Synchronized Summary Metric Cards */}
      <div className={styles.metrics}>
        {!canSummarize ? null : scope === 'DESIGN' ? (
          <>
            <MetricCard
              icon={<PictureOutlined />}
              variant="neutral"
              label={t('portal.workScores.metrics.designFiles')}
              value={summary.data?.totalFiles ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<TrophyOutlined />}
              variant="primary"
              label={t('portal.workScores.metrics.designTotalPoints', {
                defaultValue: 'Tổng điểm Design',
              })}
              value={summary.data?.totalPoints ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<AppstoreOutlined />}
              variant="info"
              label={t('portal.workScores.metrics.psdFiles', { defaultValue: 'File PSD' })}
              value={
                summary.data?.byTaskType?.find((item) => item._id === 'PSD_TEMPLATE')?.totalFiles ??
                0
              }
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<CheckCircleOutlined />}
              variant="success"
              label={t('portal.workScores.metrics.ideaFiles', { defaultValue: 'File Idea / PNG' })}
              value={
                (summary.data?.byTaskType?.find((item) => item._id === 'IDEA')?.totalFiles ?? 0) +
                (summary.data?.byTaskType?.find((item) => item._id === 'PNG_ASSET')?.totalFiles ??
                  0)
              }
              loading={summary.isLoading}
            />
          </>
        ) : scope === 'PRODUCTION' ? (
          <>
            <MetricCard
              icon={<ScissorOutlined />}
              variant="neutral"
              label={t('portal.workScores.metrics.scaleFiles')}
              value={summary.data?.totalFiles ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<TrophyOutlined />}
              variant="primary"
              label={t('portal.workScores.metrics.scaleTotalPoints', {
                defaultValue: 'Tổng điểm Scale',
              })}
              value={summary.data?.totalPoints ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<AppstoreOutlined />}
              variant="info"
              label={t('portal.workScores.metrics.normalFiles', { defaultValue: 'File Thường' })}
              value={
                summary.data?.byDifficulty?.find((item) => item._id === 'NORMAL')?.totalFiles ?? 0
              }
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<CheckCircleOutlined />}
              variant="success"
              label={t('portal.workScores.metrics.hardFiles', { defaultValue: 'File Khó / ĐB' })}
              value={
                (summary.data?.byDifficulty?.find((item) => item._id === 'HARD')?.totalFiles ?? 0) +
                (summary.data?.byDifficulty?.find((item) => item._id === 'SPECIAL')?.totalFiles ??
                  0)
              }
              loading={summary.isLoading}
            />
          </>
        ) : (
          <>
            <MetricCard
              icon={<AppstoreOutlined />}
              variant="neutral"
              label={t('portal.workScores.metrics.totalFiles')}
              value={summary.data?.totalFiles ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<TrophyOutlined />}
              variant="primary"
              label={t('portal.workScores.metrics.totalPoints')}
              value={summary.data?.totalPoints ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<PictureOutlined />}
              variant="info"
              label={t('portal.workScores.metrics.designFiles')}
              value={designFiles?.totalFiles ?? 0}
              loading={summary.isLoading}
            />
            <MetricCard
              icon={<ScissorOutlined />}
              variant="success"
              label={t('portal.workScores.metrics.scaleFiles')}
              value={scaleFiles?.totalFiles ?? 0}
              loading={summary.isLoading}
            />
          </>
        )}
      </div>

      {/* Top Worker Performance Leaderboard Bar */}
      {canSummarize && topWorkers.length > 0 ? (
        <div className={styles.leaderboardCard}>
          <span className={styles.leaderboardTitle}>
            <TrophyOutlined style={{ color: '#faad14' }} />
            {scope === 'DESIGN'
              ? t('portal.workScores.topDesigners', { defaultValue: 'Top Designers' })
              : scope === 'PRODUCTION'
                ? t('portal.workScores.topScalers', { defaultValue: 'Top Scalers' })
                : t('portal.workScores.topWorkers')}
            :
          </span>
          <div className={styles.leaderboardList}>
            {topWorkers.map((w, idx) => (
              <span key={w._id || idx} className={styles.leaderboardChip}>
                <span className={styles.rank}>
                  {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                </span>
                <span className={styles.name}>{w.workerName || w._id}</span>
                <span className={styles.pts}>
                  {t('portal.workScores.units.points', { count: w.totalPoints })}
                </span>
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                  ({t('portal.workScores.units.files', { count: w.totalFiles })})
                </Typography.Text>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <FilterBar
        label={t('portal.workScores.filters.label')}
        contentClassName={styles.filters}
        actions={
          <>
            {Boolean(
              batchParams.batchSearch ||
              search ||
              sourceType ||
              taskType ||
              scaleDifficultyLevel ||
              dates?.dateFrom ||
              dates?.dateTo ||
              scoreStatus !== 'ACTIVE',
            ) && (
              <Button
                type="text"
                onClick={() => {
                  batch.clear()
                  setSearch('')
                  setTaskType(undefined)
                  setSourceType(undefined)
                  setScaleDifficultyLevel(undefined)
                  setCalendarDates({})
                  setScoreStatus('ACTIVE')
                  setPage(1)
                }}
              >
                {t('portal.design.clearFilters')}
              </Button>
            )}
            {canEditRules && (
              <Button
                aria-label={t('portal.workScores.rules.title')}
                icon={<SettingOutlined />}
                onClick={() => setRuleModalOpen(true)}
              >
                {t('portal.workScores.rules.title')}
              </Button>
            )}
            <DataFreshness timestamp={rows.dataUpdatedAt} />
          </>
        }
      >
        <SearchInput
          batch={batch}
          batchMatched={rows.data?.batchMatched}
          className={styles.search}
          placeholder={searchLabel}
          aria-label={searchLabel}
          delay={0}
          value={search}
          onSearchChange={onSearchChange}
        />
        {scope === 'DESIGN' ? (
          <Select
            allowClear
            className={styles.filter}
            aria-label={t('portal.workScores.filters.allTaskTypes')}
            placeholder={t('portal.workScores.filters.allTaskTypes')}
            value={taskType}
            onChange={(value) => {
              setTaskType(value)
              setPage(1)
            }}
            options={DESIGN_TASK_TYPES.map((value) => ({
              value,
              label: taskTypeLabel(value),
            }))}
          />
        ) : scope === 'PRODUCTION' ? (
          <Select
            allowClear
            className={styles.filter}
            aria-label={t('portal.workScores.filters.allDifficulties')}
            placeholder={t('portal.workScores.filters.allDifficulties')}
            value={scaleDifficultyLevel}
            onChange={(value) => {
              setScaleDifficultyLevel(value)
              setPage(1)
            }}
            options={SCALE_DIFFICULTIES.map((value) => ({
              value,
              label: scaleDifficultyLabel(value),
            }))}
          />
        ) : (
          <Select
            allowClear
            className={styles.filter}
            aria-label={t('portal.workScores.allSources')}
            placeholder={t('portal.workScores.allSources')}
            value={sourceType}
            onChange={(value) => {
              setSourceType(value)
              setPage(1)
            }}
            options={RULE_SOURCE_TYPES.map((value) => ({
              value,
              label: t(`portal.workScores.sources.${value}`),
            }))}
          />
        )}
        <Select
          className={styles.filter}
          aria-label={t('foundation.controls.status')}
          value={scoreStatus}
          onChange={(value) => {
            setScoreStatus(value)
            setPage(1)
          }}
          options={['ACTIVE', 'VOIDED', 'ALL'].map((value) => ({
            value,
            label: t(`portal.workScores.statuses.${value}`),
          }))}
        />
        <div className={styles.dates}>
          <DateRangePicker
            timeZone={timeZone}
            aria-label={t('foundation.controls.dateRange')}
            style={{ maxWidth: 'none' }}
            value={dates ?? {}}
            onChange={(value) => {
              selectDate()
              setCalendarDates(value)
              setPage(1)
            }}
          />
        </div>
      </FilterBar>

      <SectionCard className={styles.tableCard}>
        <CoreDataTable
          feedback={{ control: batch, query: rows }}
          fillViewport
          tableLayout="fixed"
          scroll={{ x: scope === 'DESIGN' ? 870 : 1_100 }}
          rowKey="id"
          columns={columns}
          dataSource={rows.data?.items ?? []}
          loading={rows.isLoading}
          error={
            rows.isError ? (
              <FeedbackAlert
                type="error"
                title={t('portal.workScores.unavailable')}
                action={
                  <Button
                    onClick={() => {
                      void rows.refetch()
                      if (canSummarize && summary.isError) void summary.refetch()
                    }}
                  >
                    {t('common.retry')}
                  </Button>
                }
              />
            ) : undefined
          }
          emptyText={t('portal.workScores.empty')}
          onRow={handleRow}
          pagination={{
            current: page,
            pageSize,
            total: rows.data?.total,
            showSizeChanger: true,
            onChange: (nextPage, nextPageSize) => {
              setPage(nextPageSize === pageSize ? nextPage : 1)
              setPageSize(nextPageSize)
            },
          }}
        />
      </SectionCard>

      <WorkScoreDetailDrawer
        open={Boolean(selectedId)}
        canAdjust={canAdjust}
        score={detail.data}
        loading={detail.isLoading}
        error={detail.isError}
        saving={mutation.isPending}
        onClose={() => setSelectedId(undefined)}
        onSubmitOverride={handleDrawerOverride}
        onSubmitVoid={handleDrawerVoid}
      />

      <WorkScoreAdjustmentModal
        open={Boolean(adjustment)}
        mode={adjustment?.mode ?? 'override'}
        score={adjustment?.score}
        loading={mutation.isPending}
        onClose={() => setAdjustment(undefined)}
        onSubmit={(input) => mutation.mutate(input)}
      />

      {canEditRules ? (
        <WorkScoreRuleModal
          open={ruleModalOpen}
          allowedSourceType={
            scope === 'DESIGN'
              ? 'DESIGN_SUBMISSION'
              : scope === 'PRODUCTION'
                ? 'PRODUCTION_SCALE'
                : undefined
          }
          onClose={() => setRuleModalOpen(false)}
        />
      ) : null}
    </section>
  )
}

export default WorkScoreWorkbenchPage
