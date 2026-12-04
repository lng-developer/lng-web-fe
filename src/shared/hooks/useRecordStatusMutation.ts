import { useTranslation } from 'react-i18next'
import { type QueryKey, useMutation, useMutationState } from '@tanstack/react-query'

import { useFeedbackToast } from '@/shared/ui'

export type RecordStatus = 'ACTIVE' | 'INACTIVE'

export function isRecordStatus(status: unknown): status is RecordStatus {
  return status === 'ACTIVE' || status === 'INACTIVE'
}

export function useRecordStatusMutation(
  resourceKey: QueryKey,
  updateStatus: (id: string, status: RecordStatus) => Promise<unknown>,
  refresh: (id: string) => Promise<unknown>,
) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const mutationKey = [...resourceKey, 'inline-status']
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ id, status }: { id: string; status: RecordStatus }) => updateStatus(id, status),
    onSuccess: async (_, { id }) => {
      await refresh(id)
      toast.success(t('actionFeedback.saved'))
    },
    onError: (error) => toast.apiError(error, t('actionFeedback.failed')),
  })
  const pendingStatusIds = useMutationState({
    filters: { mutationKey, exact: true, status: 'pending' },
    select: ({ state }) => (state.variables as { id: string }).id,
  })

  return { changeStatus: mutate, pendingStatusIds }
}
