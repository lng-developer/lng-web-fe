import { useCurrentAccount } from '@/shared/auth/useAuthStore'
import { canAccessTogether } from '@/shared/auth/permissions'
import { type FC, type KeyboardEvent, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DownloadOutlined,
  FilterOutlined,
  SearchOutlined,
  SyncOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { Button, Flex, Input, Popover, Select, type RefSelectProps, Tooltip } from 'antd'

import {
  type BatchSearchControl,
  DateRangePicker,
  FilterBar,
  SearchInput,
  type DateRangeValue,
} from '@/shared/ui'

import type { ProductionFileFilters } from '../api/productionApi'
import styles from './ProductionWorkbenchPage.module.scss'

type AssigneeOption = {
  readonly value: string
  readonly label: string
}

type ScaleDifficultyLevel = 'NORMAL' | 'HARD' | 'SPECIAL'
const popupContainer = (trigger: HTMLElement) => trigger.parentElement ?? trigger

function dismissOnEscape(event: KeyboardEvent, close: () => void, trigger: HTMLElement | null) {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  event.stopPropagation()
  close()
  trigger?.focus()
}

export const ProductionWorkbenchFilterBar: FC<{
  readonly batch: BatchSearchControl
  readonly batchMatched?: string[]
  readonly search: string
  readonly scaleDifficultyLevel?: ScaleDifficultyLevel
  readonly timeZone: string
  readonly dates: DateRangeValue
  readonly fileFilters?: ProductionFileFilters
  readonly tab: 'scale' | 'blocked' | 'qc' | 'all' | 'ready' | 'sent' | 'cancelled' | string
  readonly viewMode?: 'scale' | 'qc' | 'general'
  readonly scaleAssigneeId?: string
  readonly assigneeFilterId?: string
  readonly assigneesLoading: boolean
  readonly canAssignDesigner: boolean
  readonly canRecheckBlocked: boolean
  readonly scaleAssigneeOptions: AssigneeOption[]
  readonly selectedTaskCount: number
  readonly exportCsvLoading: boolean
  readonly exportQcLoading: boolean
  readonly exportDisabled?: boolean
  readonly recheckLoading: boolean
  readonly reassignLoading: boolean
  readonly onSearchChange: (value: string) => void
  readonly onSearchSubmit: (value: string) => void
  readonly onScaleDifficultyChange: (value?: ScaleDifficultyLevel) => void
  readonly onDatesChange: (value: DateRangeValue) => void
  readonly onFileFiltersChange: (value: ProductionFileFilters) => void
  readonly onExportCsv: () => void
  readonly onExportQc: () => void
  readonly onRecheck: () => void
  readonly onScaleAssigneeChange: (value?: string) => void
  readonly onAssigneeFilterChange: (value?: string) => void
  readonly onBulkAssign: () => void
}> = ({
  search,
  batch,
  batchMatched,
  scaleDifficultyLevel,
  timeZone,
  dates,
  fileFilters,
  tab,
  viewMode = 'general',
  scaleAssigneeId,
  assigneeFilterId,
  assigneesLoading,
  canAssignDesigner,
  canRecheckBlocked,
  scaleAssigneeOptions,
  selectedTaskCount,
  exportCsvLoading,
  exportQcLoading,
  exportDisabled,
  recheckLoading,
  reassignLoading,
  onSearchChange,
  onSearchSubmit,
  onScaleDifficultyChange,
  onDatesChange,
  onFileFiltersChange,
  onExportCsv,
  onExportQc,
  onRecheck,
  onScaleAssigneeChange,
  onAssigneeFilterChange,
  onBulkAssign,
}) => {
  const authAccount = useCurrentAccount()

  const { t } = useTranslation()
  const fieldId = useId()
  const [fileFiltersOpen, setFileFiltersOpen] = useState(false)
  const [assignmentOpen, setAssignmentOpen] = useState(false)
  const fileFilterButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null)
  const assignmentButton = useRef<HTMLButtonElement | HTMLAnchorElement>(null)
  const difficultyPicker = useRef<RefSelectProps>(null)
  const assigneePicker = useRef<RefSelectProps>(null)
  const onAssignmentEscape = (event: KeyboardEvent) =>
    dismissOnEscape(event, () => setAssignmentOpen(false), assignmentButton.current)
  const onFileFiltersEscape = (event: KeyboardEvent) =>
    dismissOnEscape(event, () => setFileFiltersOpen(false), fileFilterButton.current)
  const advancedFilterCount = [
    scaleDifficultyLevel,
    fileFilters?.fileOutput,
    fileFilters?.outputFilename?.trim(),
    fileFilters?.fileQcStatus,
  ].filter(Boolean).length
  const difficultyOptions = (['NORMAL', 'HARD', 'SPECIAL'] as const).map((value) => ({
    value,
    label: t(`portal.production.scaleDifficulties.${value}`),
  }))

  const actions = (
    <Flex className={styles.filterActions} gap={8} align="center" justify="flex-end" wrap>
      {canAssignDesigner ? (
        <Popover
          trigger="click"
          placement="bottomRight"
          destroyOnHidden
          open={assignmentOpen}
          onOpenChange={setAssignmentOpen}
          afterOpenChange={(open) => {
            if (open && document.activeElement === assignmentButton.current)
              assigneePicker.current?.focus()
          }}
          title={t('portal.production.assignDesigner')}
          content={
            <div
              className={styles.toolbarPopover}
              role="dialog"
              aria-label={t('portal.production.assignDesigner')}
            >
              <Select
                ref={assigneePicker}
                showSearch
                allowClear
                value={scaleAssigneeId}
                aria-label={t('portal.production.selectAssignee')}
                optionFilterProp="label"
                placeholder={t('portal.production.selectAssignee')}
                options={scaleAssigneeOptions}
                getPopupContainer={popupContainer}
                onInputKeyDown={onAssignmentEscape}
                onChange={onScaleAssigneeChange}
              />
              <Button
                className={styles.popoverAction}
                type="primary"
                disabled={!selectedTaskCount || !scaleAssigneeId}
                loading={reassignLoading}
                onKeyDown={onAssignmentEscape}
                onClick={() => {
                  setAssignmentOpen(false)
                  assignmentButton.current?.focus()
                  onBulkAssign()
                }}
              >
                {t('portal.production.bulkAssign', { count: selectedTaskCount })}
              </Button>
            </div>
          }
        >
          <Button
            ref={assignmentButton}
            icon={<UserAddOutlined aria-hidden="true" />}
            aria-label={
              selectedTaskCount > 0
                ? t('portal.production.assignSelectedDesigner', { count: selectedTaskCount })
                : undefined
            }
            aria-expanded={assignmentOpen}
            onKeyDown={(event) => {
              if (assignmentOpen) onAssignmentEscape(event)
            }}
            loading={reassignLoading}
          >
            {t('portal.production.assignDesigner')}
            {selectedTaskCount > 0 ? (
              <span className={styles.toolbarCount}>{selectedTaskCount}</span>
            ) : null}
          </Button>
        </Popover>
      ) : null}
      {canRecheckBlocked ? (
        <Tooltip title={t('portal.production.recheckBlocked')}>
          <Button
            icon={<SyncOutlined aria-hidden="true" />}
            aria-label={t('portal.production.recheckBlocked')}
            loading={recheckLoading}
            onClick={onRecheck}
          >
            {t('portal.production.recheckPsd')}
          </Button>
        </Tooltip>
      ) : null}
      {(viewMode === 'qc' || tab === 'qc') &&
      canAccessTogether(authAccount, ['PRODUCTION:EXPORT_QC', 'PRODUCTION:READ_QUEUE'], true) ? (
        <Button
          icon={<DownloadOutlined aria-hidden="true" />}
          loading={exportQcLoading}
          disabled={exportDisabled}
          onClick={onExportQc}
        >
          {t('portal.production.exportQc')}
        </Button>
      ) : null}
      {canAccessTogether(authAccount, ['PRODUCTION:LIST', 'PRODUCTION:EXPORT'], true) ? (
        <Button
          icon={<DownloadOutlined aria-hidden="true" />}
          loading={exportCsvLoading}
          disabled={exportDisabled}
          onClick={onExportCsv}
        >
          {t('portal.production.exportCsv')}
        </Button>
      ) : null}
    </Flex>
  )

  return (
    <div className={styles.queueControls}>
      <FilterBar
        className={styles.queueFilterBar}
        label={t('portal.production.filters')}
        contentClassName={styles.filterControls}
        actions={actions}
      >
        <SearchInput
          delay={0}
          batch={batch}
          batchMatched={batchMatched}
          aria-label={t('portal.production.search')}
          className={styles.search}
          allowClear
          value={search}
          placeholder={t('portal.production.search')}
          onSearchChange={onSearchChange}
          onPressEnter={(event) => onSearchSubmit(event.currentTarget.value)}
          prefix={
            <Button
              aria-label={t('portal.production.search')}
              className={styles.searchSubmit}
              icon={<SearchOutlined aria-hidden />}
              size="small"
              type="text"
              onClick={() => onSearchSubmit(search)}
            />
          }
        />
        <DateRangePicker
          timeZone={timeZone}
          aria-label={t('foundation.controls.dateRange')}
          className={styles.dateRange}
          allowClear
          value={dates}
          onChange={onDatesChange}
        />
        {fileFilters ? (
          <Select
            className={styles.filter}
            aria-label={t('portal.production.assigneeFilter')}
            placeholder={t(
              tab === 'unassigned'
                ? 'portal.production.unassigned'
                : 'portal.production.allAssignees',
            )}
            allowClear
            showSearch
            optionFilterProp="label"
            disabled={tab === 'unassigned'}
            loading={assigneesLoading}
            options={scaleAssigneeOptions}
            value={assigneeFilterId}
            onChange={onAssigneeFilterChange}
          />
        ) : (
          <Select
            className={styles.filter}
            allowClear
            value={scaleDifficultyLevel}
            aria-label={t('portal.production.allScaleDifficulty')}
            placeholder={t('portal.production.allScaleDifficulty')}
            options={difficultyOptions}
            onChange={onScaleDifficultyChange}
          />
        )}
        {!fileFilters &&
          Boolean(
            batch.params.batchSearch ||
            search ||
            scaleDifficultyLevel ||
            dates.dateFrom ||
            dates.dateTo,
          ) && (
            <Button
              type="text"
              onClick={() => {
                batch.clear()
                onSearchChange('')
                onDatesChange({})
                onScaleDifficultyChange(undefined)
              }}
            >
              {t('portal.design.clearFilters')}
            </Button>
          )}
        {fileFilters ? (
          <Popover
            trigger="click"
            placement="bottomLeft"
            destroyOnHidden
            open={fileFiltersOpen}
            onOpenChange={setFileFiltersOpen}
            afterOpenChange={(open) => {
              if (open && document.activeElement === fileFilterButton.current)
                difficultyPicker.current?.focus()
            }}
            title={t('portal.production.moreFilters')}
            content={
              <div
                className={styles.toolbarPopover}
                role="dialog"
                aria-label={t('portal.production.moreFilters')}
              >
                <div className={styles.popoverField}>
                  <label htmlFor={`${fieldId}-difficulty`}>
                    {t('portal.production.columns.scaleDifficulty')}
                  </label>
                  <Select
                    ref={difficultyPicker}
                    id={`${fieldId}-difficulty`}
                    allowClear
                    placeholder={t('portal.production.allScaleDifficulty')}
                    value={scaleDifficultyLevel}
                    options={difficultyOptions}
                    getPopupContainer={popupContainer}
                    onInputKeyDown={onFileFiltersEscape}
                    onChange={onScaleDifficultyChange}
                  />
                </div>
                <div className={styles.popoverField}>
                  <label htmlFor={`${fieldId}-output`}>
                    {t('portal.production.outputFileStatus')}
                  </label>
                  <Select
                    id={`${fieldId}-output`}
                    allowClear
                    aria-label={t('portal.production.outputFileStatus')}
                    placeholder={t('portal.production.allOutputFiles')}
                    value={fileFilters.fileOutput}
                    getPopupContainer={popupContainer}
                    onInputKeyDown={onFileFiltersEscape}
                    options={[
                      { value: 'PRESENT', label: t('portal.production.hasOutputFile') },
                      { value: 'MISSING', label: t('portal.production.noOutputFile') },
                    ]}
                    onChange={(fileOutput) =>
                      onFileFiltersChange(
                        fileOutput === 'MISSING' ? { fileOutput } : { ...fileFilters, fileOutput },
                      )
                    }
                  />
                </div>
                {fileFilters.fileOutput !== 'MISSING' ? (
                  <>
                    <div className={styles.popoverField}>
                      <label htmlFor={`${fieldId}-filename`}>
                        {t('portal.production.outputFilename')}
                      </label>
                      <Input
                        id={`${fieldId}-filename`}
                        allowClear
                        maxLength={80}
                        onKeyDown={onFileFiltersEscape}
                        value={fileFilters.outputFilename ?? ''}
                        onChange={(event) =>
                          onFileFiltersChange({
                            ...fileFilters,
                            outputFilename: event.target.value,
                          })
                        }
                      />
                    </div>
                    <div className={styles.popoverField}>
                      <label htmlFor={`${fieldId}-qc`}>{t('portal.production.outputFileQc')}</label>
                      <Select
                        id={`${fieldId}-qc`}
                        allowClear
                        aria-label={t('portal.production.outputFileQc')}
                        placeholder={t('portal.production.allStatuses')}
                        value={fileFilters.fileQcStatus}
                        getPopupContainer={popupContainer}
                        onInputKeyDown={onFileFiltersEscape}
                        options={(['NOT_READY', 'PENDING', 'PASSED', 'REJECTED'] as const).map(
                          (value) => ({
                            value,
                            label: t(`portal.production.statuses.${value}`),
                          }),
                        )}
                        onChange={(fileQcStatus) =>
                          onFileFiltersChange({ ...fileFilters, fileQcStatus })
                        }
                      />
                    </div>
                  </>
                ) : null}
                {advancedFilterCount > 0 ? (
                  <Button
                    className={styles.popoverAction}
                    type="link"
                    onKeyDown={onFileFiltersEscape}
                    onClick={() => {
                      onScaleDifficultyChange(undefined)
                      onFileFiltersChange({})
                      difficultyPicker.current?.focus()
                    }}
                  >
                    {t('portal.production.clearMoreFilters')}
                  </Button>
                ) : null}
              </div>
            }
          >
            <Button
              ref={fileFilterButton}
              className={advancedFilterCount > 0 ? styles.activeFilter : undefined}
              icon={<FilterOutlined aria-hidden="true" />}
              aria-label={
                advancedFilterCount > 0
                  ? t('portal.production.activeMoreFilters', { count: advancedFilterCount })
                  : undefined
              }
              aria-expanded={fileFiltersOpen}
              onKeyDown={(event) => {
                if (fileFiltersOpen) onFileFiltersEscape(event)
              }}
            >
              {t('portal.production.moreFilters')}
              {advancedFilterCount > 0 ? (
                <span className={styles.toolbarCount}>{advancedFilterCount}</span>
              ) : null}
            </Button>
          </Popover>
        ) : null}
      </FilterBar>
    </div>
  )
}

export default ProductionWorkbenchFilterBar
