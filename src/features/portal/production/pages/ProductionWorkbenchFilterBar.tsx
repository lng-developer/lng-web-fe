import { type FC } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadOutlined, SearchOutlined, SyncOutlined } from '@ant-design/icons'
import { Button, Input, Select, Space } from 'antd'

import { DateRangePicker, FilterBar, type DateRangeValue } from '@/shared/ui'

import type { ProductionFileFilters } from '../api/productionApi'
import styles from './ProductionWorkbenchPage.module.scss'

type AssigneeOption = {
  readonly value: string
  readonly label: string
}

type ScaleDifficultyLevel = 'NORMAL' | 'HARD' | 'SPECIAL'

export const ProductionWorkbenchFilterBar: FC<{
  readonly search: string
  readonly scaleDifficultyLevel?: ScaleDifficultyLevel
  readonly dates: DateRangeValue
  readonly fileFilters?: ProductionFileFilters
  readonly tab: 'scale' | 'blocked' | 'qc' | 'all' | 'ready' | 'sent' | 'cancelled' | string
  readonly viewMode?: 'scale' | 'qc' | 'general'
  readonly scaleAssigneeId?: string
  readonly canAssignScale: boolean
  readonly canAssignDesigner: boolean
  readonly canRecheckBlocked?: boolean
  readonly scaleAssigneeOptions: AssigneeOption[]
  readonly selectedRowCount: number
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
  readonly onBulkAssign: () => void
}> = ({
  search,
  scaleDifficultyLevel,
  dates,
  fileFilters,
  tab,
  viewMode = 'general',
  scaleAssigneeId,
  canAssignScale,
  canAssignDesigner,
  canRecheckBlocked,
  scaleAssigneeOptions,
  selectedRowCount,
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
  onBulkAssign,
}) => {
  const { t } = useTranslation()

  return (
    <div className={styles.queueControls}>
      <FilterBar
        className={styles.queueFilterBar}
        label={t('portal.production.filters')}
        contentClassName={styles.filters}
      >
        <Input
          className={styles.search}
          allowClear
          value={search}
          placeholder={t('portal.production.search')}
          onChange={(event) => onSearchChange(event.target.value)}
          onPressEnter={(event) => onSearchSubmit(event.currentTarget.value)}
          suffix={
            <Button
              aria-label={t('portal.production.search')}
              className={styles.searchSubmit}
              icon={<SearchOutlined />}
              size="small"
              type="text"
              onClick={() => onSearchSubmit(search)}
            />
          }
        />
        <Select
          className={styles.filter}
          allowClear
          value={scaleDifficultyLevel}
          placeholder={t('portal.production.allScaleDifficulty')}
          options={(['NORMAL', 'HARD', 'SPECIAL'] as const).map((value) => ({
            value,
            label: t(`portal.production.scaleDifficulties.${value}`),
          }))}
          onChange={onScaleDifficultyChange}
        />
        <DateRangePicker
          aria-label={t('foundation.controls.dateRange')}
          className={styles.dateRange}
          allowClear
          value={dates}
          onChange={onDatesChange}
        />
        {fileFilters ? (
          <>
            <Select
              className={styles.outputFileFilter}
              allowClear
              aria-label={t('portal.production.outputFileStatus')}
              placeholder={t('portal.production.outputFileStatus')}
              value={fileFilters.fileOutput}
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
            {fileFilters.fileOutput !== 'MISSING' ? (
              <>
                <Input
                  className={styles.outputFilenameFilter}
                  allowClear
                  maxLength={80}
                  aria-label={t('portal.production.outputFilename')}
                  placeholder={t('portal.production.outputFilename')}
                  value={fileFilters.outputFilename ?? ''}
                  onChange={(event) =>
                    onFileFiltersChange({ ...fileFilters, outputFilename: event.target.value })
                  }
                />
                <Select
                  className={styles.fileQcFilter}
                  allowClear
                  aria-label={t('portal.production.outputFileQc')}
                  placeholder={t('portal.production.outputFileQc')}
                  value={fileFilters.fileQcStatus}
                  options={(['NOT_READY', 'PENDING', 'PASSED', 'REJECTED'] as const).map(
                    (value) => ({
                      value,
                      label: t(`portal.production.statuses.${value}`),
                    }),
                  )}
                  onChange={(fileQcStatus) => onFileFiltersChange({ ...fileFilters, fileQcStatus })}
                />
              </>
            ) : null}
          </>
        ) : null}
        {viewMode === 'qc' || tab === 'qc' ? (
          <Button
            icon={<DownloadOutlined />}
            loading={exportQcLoading}
            disabled={exportDisabled}
            onClick={onExportQc}
          >
            {t('portal.production.exportQc')}
          </Button>
        ) : null}

        {/* Bulk Assign Designer */}
        {canAssignDesigner ? (
          <>
            <Select
              showSearch
              allowClear
              className={styles.filter}
              value={scaleAssigneeId}
              aria-label={t('portal.production.selectAssignee')}
              optionFilterProp="label"
              placeholder={t('portal.production.selectAssignee')}
              options={scaleAssigneeOptions}
              onChange={onScaleAssigneeChange}
            />
            <Button
              disabled={!selectedRowCount || !scaleAssigneeId}
              loading={reassignLoading}
              onClick={onBulkAssign}
            >
              {t('portal.production.bulkAssign', { count: selectedRowCount })}
            </Button>
          </>
        ) : null}

        <Space className={styles.filterActions}>
          <Button
            icon={<DownloadOutlined aria-hidden="true" />}
            loading={exportCsvLoading}
            disabled={exportDisabled}
            onClick={onExportCsv}
          >
            {t('portal.production.exportCsv')}
          </Button>
          {(canRecheckBlocked ?? canAssignScale) ? (
            <Button icon={<SyncOutlined />} loading={recheckLoading} onClick={onRecheck}>
              {t('portal.production.recheckBlocked')}
            </Button>
          ) : null}
        </Space>
      </FilterBar>
    </div>
  )
}

export default ProductionWorkbenchFilterBar
