import { type FC, memo, useState } from 'react'
import { AppstoreOutlined, CloseCircleOutlined, ShopOutlined, TagOutlined } from '@ant-design/icons'
import { Button, Select } from 'antd'

import { type BatchSearchControl, DateRangePicker, FilterBar, SearchInput } from '@/shared/ui'
import type { DateRangeValue } from '@/shared/ui/DateRangePicker'

import styles from './OrderWorkbenchPage.module.scss'

type SelectOption = {
  readonly value: string
  readonly label: string
}

const filterSelectOption = (input: string, option?: SelectOption) =>
  (option?.label ?? '').toLowerCase().includes(input.trim().toLowerCase())

type OrderWorkbenchFilterBarProps = {
  readonly batch: BatchSearchControl
  readonly batchMatched?: string[]
  readonly search: string
  readonly shopId?: string
  readonly vendorId?: string
  readonly stage?: string
  readonly dates: DateRangeValue
  readonly timeZone: string
  readonly shopOptions: SelectOption[]
  readonly vendorOptions: SelectOption[]
  readonly stageOptions: SelectOption[]
  readonly filtersLabel: string
  readonly searchPlaceholder: string
  readonly shopPlaceholder: string
  readonly vendorPlaceholder: string
  readonly stagePlaceholder: string
  readonly clearLabel: string
  readonly loadingShops: boolean
  readonly loadingVendors: boolean
  readonly onSearchChange: (value: string) => void
  readonly onShopChange: (value?: string) => void
  readonly onVendorChange: (value?: string) => void
  readonly onStageChange: (value?: string) => void
  readonly onDatesChange: (value: { dateFrom?: string; dateTo?: string }) => void
  readonly onClearFilters: () => void
}

export const OrderWorkbenchFilterBar: FC<OrderWorkbenchFilterBarProps> = memo(
  function OrderWorkbenchFilterBar({
    search,
    batch,
    batchMatched,
    shopId,
    vendorId,
    stage,
    dates,
    timeZone,
    shopOptions,
    vendorOptions,
    stageOptions,
    filtersLabel,
    searchPlaceholder,
    shopPlaceholder,
    vendorPlaceholder,
    stagePlaceholder,
    clearLabel,
    loadingShops,
    loadingVendors,
    onSearchChange,
    onShopChange,
    onVendorChange,
    onStageChange,
    onDatesChange,
    onClearFilters,
  }) {
    const isDatesActive = Boolean(dates.dateFrom || dates.dateTo)
    const [searchReset, setSearchReset] = useState(0)

    return (
      <FilterBar
        label={filtersLabel}
        className={styles.orderFilterBar}
        contentClassName={styles.filters}
      >
        <div className={styles.searchSection}>
          <SearchInput
            batch={batch}
            batchMatched={batchMatched}
            key={searchReset}
            className={styles.orderSearch}
            delay={300}
            value={search}
            onSearchChange={onSearchChange}
            placeholder={searchPlaceholder}
          />
        </div>

        <div className={styles.filterDivider} aria-hidden="true" />

        <div className={styles.filterPills}>
          <Select
            className={[styles.filterSelect, shopId ? styles.filterSelectActive : '']
              .filter(Boolean)
              .join(' ')}
            prefix={<ShopOutlined className={styles.filterPrefixIcon} />}
            allowClear
            showSearch
            optionFilterProp="label"
            filterOption={filterSelectOption}
            value={shopId}
            loading={loadingShops}
            aria-label={shopPlaceholder}
            placeholder={shopPlaceholder}
            options={shopOptions}
            onChange={onShopChange}
          />

          <Select
            className={[styles.filterSelect, vendorId ? styles.filterSelectActive : '']
              .filter(Boolean)
              .join(' ')}
            prefix={<AppstoreOutlined className={styles.filterPrefixIcon} />}
            allowClear
            showSearch
            optionFilterProp="label"
            filterOption={filterSelectOption}
            value={vendorId}
            loading={loadingVendors}
            aria-label={vendorPlaceholder}
            placeholder={vendorPlaceholder}
            options={vendorOptions}
            onChange={onVendorChange}
          />

          <Select
            className={[styles.filterSelect, stage ? styles.filterSelectActive : '']
              .filter(Boolean)
              .join(' ')}
            prefix={<TagOutlined className={styles.filterPrefixIcon} />}
            allowClear
            showSearch
            optionFilterProp="label"
            filterOption={filterSelectOption}
            value={stage}
            placeholder={stagePlaceholder}
            options={stageOptions}
            onChange={onStageChange}
          />

          <DateRangePicker
            timeZone={timeZone}
            className={[styles.filterDateRange, isDatesActive ? styles.filterDateRangeActive : '']
              .filter(Boolean)
              .join(' ')}
            value={dates}
            onChange={onDatesChange}
          />
        </div>

        <Button
          className={styles.clearFilterButton}
          type="text"
          icon={<CloseCircleOutlined />}
          onClick={() => {
            // Drop even an uncommitted draft and its pending debounce timer.
            setSearchReset((version) => version + 1)
            onClearFilters()
          }}
        >
          {clearLabel}
        </Button>
      </FilterBar>
    )
  },
)

export default OrderWorkbenchFilterBar
