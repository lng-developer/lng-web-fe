import type { ReactNode } from 'react'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { Button, Input, Segmented, Space } from 'antd'

import styles from './ExtensionFilterBar.module.scss'
import type { ExtensionFilterBarOptions, ExtensionPlatformFilter } from './useExtensionFilterBar'
import { useExtensionFilterBar } from './useExtensionFilterBar'

interface ExtensionFilterBarProps extends ExtensionFilterBarOptions {
  readonly extraFilters?: ReactNode
}

export const ExtensionFilterBar = ({ extraFilters, ...options }: ExtensionFilterBarProps) => {
  const [values, handles] = useExtensionFilterBar(options)
  const {
    platformFilter,
    platformOptions,
    searchQuery,
    searchPlaceholder,
    isRefreshing,
    refreshAriaLabel,
  } = values
  const { onPlatformChange, onSearchChange, onRefresh } = handles

  return (
    <div className={styles.filtersBar}>
      <div className={styles.filterGroup}>
        <Segmented<ExtensionPlatformFilter>
          value={platformFilter}
          onChange={onPlatformChange}
          options={platformOptions}
        />
        {extraFilters}
      </div>

      {onSearchChange || onRefresh ? (
        <Space>
          {onSearchChange ? (
            <Input
              prefix={<SearchOutlined />}
              placeholder={searchPlaceholder}
              value={searchQuery}
              onChange={onSearchChange}
              allowClear
              className={styles.searchInput}
            />
          ) : null}
          {onRefresh ? (
            <Button
              icon={<ReloadOutlined />}
              aria-label={refreshAriaLabel}
              onClick={onRefresh}
              loading={isRefreshing}
            />
          ) : null}
        </Space>
      ) : null}
    </div>
  )
}
