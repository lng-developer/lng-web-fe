import type { ReactNode } from 'react'
import { SearchOutlined } from '@ant-design/icons'
import { Input, Segmented } from 'antd'

import styles from './ExtensionFilterBar.module.scss'
import type { ExtensionFilterBarOptions, ExtensionPlatformFilter } from './useExtensionFilterBar'
import { useExtensionFilterBar } from './useExtensionFilterBar'

interface ExtensionFilterBarProps extends ExtensionFilterBarOptions {
  readonly extraFilters?: ReactNode
}

export const ExtensionFilterBar = ({ extraFilters, ...options }: ExtensionFilterBarProps) => {
  const [values, handles] = useExtensionFilterBar(options)
  const { platformFilter, platformOptions, searchQuery, searchPlaceholder } = values
  const { onPlatformChange, onSearchChange } = handles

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
    </div>
  )
}
