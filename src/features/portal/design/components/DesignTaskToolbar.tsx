import type { ReactNode } from 'react'
import { CloseCircleOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useTranslation } from 'react-i18next'

import {
  DateRangePicker,
  type DateRangeValue,
  FilterBar,
  SearchInput,
  type BatchSearchControl,
  UiTabLabel,
  UiTabs,
} from '@/shared/ui'
import type { DesignSummary } from '../api/designApi'
import styles from './DesignTaskToolbar.module.scss'

export interface TaskFilterProps {
  activeTabKey: string
  onTabChange: (key: string) => void
  summary?: Pick<DesignSummary, 'total' | 'unassigned' | 'byStatus'>
  batch?: BatchSearchControl
  batchMatched?: string[]
  search: string
  onSearchChange: (value: string) => void
  timeZone: string
  dateRange: DateRangeValue
  onDateRangeChange: (range: DateRangeValue) => void
  onClear: () => void
}

interface ToolbarProps extends TaskFilterProps {
  tabs: readonly { key: string; titleKey: string; status?: string }[]
  label: string
  placeholder: string
  hasExtraFilters?: boolean
  children?: ReactNode
  action?: ReactNode
}

export function DesignTaskToolbar({
  tabs,
  activeTabKey,
  onTabChange,
  summary,
  label,
  placeholder,
  batch,
  batchMatched,
  search,
  onSearchChange,
  timeZone,
  dateRange,
  onDateRangeChange,
  hasExtraFilters,
  onClear,
  children,
  action,
}: ToolbarProps) {
  const { t } = useTranslation()
  return (
    <>
      <UiTabs
        className={styles.tabs}
        activeKey={activeTabKey}
        onChange={onTabChange}
        items={tabs.map(({ key, status, titleKey }) => {
          const count = status
            ? summary?.byStatus?.[status]
            : key === 'all'
              ? summary?.total
              : summary?.unassigned
          return {
            key,
            label: (
              <UiTabLabel count={summary ? (count ?? 0) : undefined} active={activeTabKey === key}>
                {t(titleKey)}
              </UiTabLabel>
            ),
          }
        })}
      />
      <FilterBar
        label={label}
        contentClassName={styles.filters}
        actions={
          <>
            {(search ||
              batch?.params.batchSearch ||
              dateRange.dateFrom ||
              dateRange.dateTo ||
              hasExtraFilters) && (
              <Button type="text" icon={<CloseCircleOutlined aria-hidden />} onClick={onClear}>
                {t('portal.design.clearFilters')}
              </Button>
            )}
            {action}
          </>
        }
      >
        <SearchInput
          batch={batch}
          batchMatched={batchMatched}
          placeholder={placeholder}
          aria-label={placeholder}
          value={search}
          delay={0}
          onSearchChange={onSearchChange}
          className={styles.search}
        />
        {children}
        <DateRangePicker
          timeZone={timeZone}
          aria-label={t('foundation.controls.dateRange')}
          value={batch?.allTime ? {} : dateRange}
          onChange={onDateRangeChange}
          className={styles.dates}
        />
      </FilterBar>
    </>
  )
}
