import { Select } from 'antd'

import { ExtensionFilterBar } from '@/features/portal/extensions/components/ExtensionFilterBar/ExtensionFilterBar'

import type { ExtensionLogFiltersProps } from './useExtensionLogFilters'
import { useExtensionLogFilters } from './useExtensionLogFilters'

export const ExtensionLogFilters = (props: ExtensionLogFiltersProps) => {
  const [values, handles] = useExtensionLogFilters(props)
  const {
    platformFilter,
    statusFilter,
    typeFilter,
    searchQuery,
    isRefreshing,
    searchPlaceholder,
    statusOptions,
    typeOptions,
  } = values
  const { onPlatformChange, onStatusChange, onTypeChange, onSearchChange, onRefresh } = handles

  return (
    <ExtensionFilterBar
      platformFilter={platformFilter}
      onPlatformChange={onPlatformChange}
      searchQuery={searchQuery}
      onSearchChange={onSearchChange}
      searchPlaceholder={searchPlaceholder}
      onRefresh={onRefresh}
      isRefreshing={isRefreshing}
      extraFilters={
        <>
          <Select
            value={statusFilter}
            onChange={onStatusChange}
            style={{ width: 140 }}
            options={statusOptions}
          />
          <Select
            value={typeFilter}
            onChange={onTypeChange}
            style={{ width: 180 }}
            options={typeOptions}
          />
        </>
      }
    />
  )
}
