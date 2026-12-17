import { useQuery } from '@tanstack/react-query'

import { type EmployeeProfile, loadEmployeeAvatar } from '@/features/hr/api/hrApi'
import { hrKeys } from '@/features/hr/api/hrKeys'

export function useStaffAvatar(profile?: EmployeeProfile) {
  const { id, avatarAssetId, avatarUrl } = profile ?? {}
  const avatar = useQuery({
    queryKey: [...hrKeys.profilesRoot, id, 'avatar', avatarAssetId],
    queryFn: () => loadEmployeeAvatar(avatarUrl!),
    enabled: Boolean(avatarAssetId && avatarUrl),
    staleTime: Infinity,
  })

  return avatar.data ?? (!avatarAssetId ? avatarUrl : undefined)
}
