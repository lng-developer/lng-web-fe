import { useTranslation } from 'react-i18next'

import type { ExtensionPlatformFilter } from '@/features/portal/extensions/components/ExtensionFilterBar/useExtensionFilterBar'

export interface ExtensionLogFiltersProps {
  platformFilter: ExtensionPlatformFilter
  statusFilter: string
  typeFilter: string
  searchQuery: string
  isRefreshing: boolean
  onPlatformChange: (value: ExtensionPlatformFilter) => void
  onStatusChange: (value: string) => void
  onTypeChange: (value: string) => void
  onSearchChange: (value: string) => void
  onRefresh: () => void
}

const statuses = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED'] as const
const commandTypes = [
  'IMPORT_NEW_ORDERS',
  'IMPORT_ADS_SPEND',
  'IMPORT_TRANSACTIONS',
  'IMPORT_SETTLEMENTS',
  'TEST_CONNECTION',
] as const

export const useExtensionLogFilters = ({
  platformFilter,
  statusFilter,
  typeFilter,
  searchQuery,
  isRefreshing,
  onPlatformChange,
  onStatusChange,
  onTypeChange,
  onSearchChange,
  onRefresh,
}: ExtensionLogFiltersProps) => {
  const { t } = useTranslation()

  const statusOptions = [
    {
      value: 'ALL',
      label: t('portal.extensions.filters.allStatus', { defaultValue: 'All Status' }),
    },
    ...statuses.map((value) => ({
      value,
      label: t(`extensionCommand.statuses.${value}`),
    })),
  ]
  const typeOptions = [
    { value: 'ALL', label: t('portal.extensions.filters.allTypes', { defaultValue: 'All Types' }) },
    ...commandTypes.map((value) => ({
      value,
      label: t(`extensionCommand.types.${value}`),
    })),
  ]

  return [
    {
      platformFilter,
      statusFilter,
      typeFilter,
      searchQuery,
      isRefreshing,
      searchPlaceholder: t('portal.extensions.filters.searchPlaceholder', {
        defaultValue: 'Search command, shop, client...',
      }),
      statusOptions,
      typeOptions,
    },
    { onPlatformChange, onStatusChange, onTypeChange, onSearchChange, onRefresh },
  ] as const
}
