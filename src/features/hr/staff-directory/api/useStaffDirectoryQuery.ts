import { useQuery } from '@tanstack/react-query'

import { loadEmployeeProfiles } from '../../api/hrApi'
import { hrKeys } from '../../api/hrKeys'

export function useStaffDirectoryQuery(includeDeleted: boolean) {
  return useQuery({
    queryKey: [...hrKeys.profilesRoot, 'directory', { includeDeleted }],
    queryFn: async ({ signal }) => {
      const first = await loadEmployeeProfiles(includeDeleted, signal)
      const remaining = await Promise.all(
        Array.from({ length: Math.max(0, first.pagination.totalPages - 1) }, (_, index) =>
          loadEmployeeProfiles(includeDeleted, signal, index + 2),
        ),
      )

      return {
        items: [first, ...remaining].flatMap(({ items }) => items),
        total: first.pagination.total,
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  })
}
