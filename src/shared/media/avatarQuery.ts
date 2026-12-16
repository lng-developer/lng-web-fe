import { ApiError } from '@/shared/api/apiError'

// A rejected query has no fresh data, so every new observer would request it again.
export function unavailableAvatar(error: unknown): null {
  if (error instanceof ApiError && error.status === 503) return null
  throw error
}

export function avatarStaleTime({ state }: { state: { data: unknown } }) {
  return state.data === null ? 30_000 : 60_000
}
