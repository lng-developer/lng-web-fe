import type { ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'

export type ExtensionPlatformFilter = 'ALL' | 'AMAZON' | 'ETSY'

export interface ExtensionFilterBarOptions {
  readonly platformFilter: ExtensionPlatformFilter
  readonly onPlatformChange: (value: ExtensionPlatformFilter) => void
  readonly searchQuery?: string
  readonly onSearchChange?: (value: string) => void
  readonly searchPlaceholder?: string
}

export const useExtensionFilterBar = ({
  platformFilter,
  onPlatformChange,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder,
}: ExtensionFilterBarOptions) => {
  const { t } = useTranslation()

  const platformOptions: Array<{ value: ExtensionPlatformFilter; label: string }> = [
    { value: 'ALL', label: t('common.all', { defaultValue: 'All Platforms' }) },
    { value: 'AMAZON', label: 'Amazon' },
    { value: 'ETSY', label: 'Etsy' },
  ]
  const handleSearchChange = onSearchChange
    ? (event: ChangeEvent<HTMLInputElement>) => onSearchChange(event.target.value)
    : undefined

  return [
    {
      platformFilter,
      platformOptions,
      searchQuery,
      searchPlaceholder:
        searchPlaceholder ??
        t('portal.extensions.filters.searchPlaceholder', {
          defaultValue: 'Search client, shop...',
        }),
    },
    { onPlatformChange, onSearchChange: handleSearchChange },
  ] as const
}
