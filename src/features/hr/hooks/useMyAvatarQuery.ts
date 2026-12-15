import { useQuery } from '@tanstack/react-query'

import { avatarStaleTime, unavailableAvatar } from '@/shared/media/avatarQuery'

import { type EmployeeProfile, loadEmployeeAvatar } from '../api/hrApi'
import { hrKeys } from '../api/hrKeys'

export function useMyAvatarQuery(profile?: EmployeeProfile, enabled = true) {
  const { avatarAssetId, avatarUrl } = profile ?? {}
  return useQuery({
    queryKey: hrKeys.myAvatar(avatarAssetId),
    queryFn: () => loadEmployeeAvatar(avatarUrl!).catch(unavailableAvatar),
    enabled: enabled && Boolean(avatarAssetId && avatarUrl),
    retry: false,
    staleTime: avatarStaleTime,
  })
}
