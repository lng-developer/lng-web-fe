import { useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ReloadOutlined } from '@ant-design/icons'
import { useQueryClient, type QueryKey, type UseQueryResult } from '@tanstack/react-query'
import { Button, Tooltip } from 'antd'

import { useFeedbackToast } from './useFeedbackToast'
import { WorkspaceRefreshContext } from './workspaceRefreshContext'

type WorkspaceRefreshProps = { disabled?: boolean } & (
  | { queries: readonly Pick<UseQueryResult, 'isEnabled' | 'refetch'>[] }
  | { queryKey: QueryKey }
)

export function WorkspaceRefresh(props: WorkspaceRefreshProps) {
  const slot = useContext(WorkspaceRefreshContext)
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const label = t('shell.refresh')

  if (!slot) return null
  const disabled =
    refreshing ||
    props.disabled ||
    ('queries' in props && !props.queries.some((query) => query.isEnabled))

  async function refresh() {
    if (disabled) return
    setRefreshing(true)

    try {
      if ('queries' in props) {
        const results = await Promise.allSettled(
          props.queries
            .filter((query) => query.isEnabled)
            .map((query) => query.refetch({ cancelRefetch: false })),
        )
        if (results.some((result) => result.status === 'rejected' || result.value.isError)) {
          toast.error(t('shell.refreshError'))
        }
      } else {
        const filters = { queryKey: props.queryKey, type: 'active' } as const
        const queries = queryClient.getQueryCache().findAll(filters)
        await queryClient.refetchQueries(filters, { cancelRefetch: false })
        if (queries.some((query) => query.state.status === 'error')) {
          toast.error(t('shell.refreshError'))
        }
      }
    } catch {
      toast.error(t('shell.refreshError'))
    } finally {
      setRefreshing(false)
    }
  }

  return createPortal(
    <Tooltip title={label} placement="bottom">
      <Button
        type="text"
        aria-label={label}
        aria-busy={refreshing}
        disabled={disabled}
        icon={<ReloadOutlined spin={refreshing} aria-hidden />}
        onClick={() => void refresh()}
      />
    </Tooltip>,
    slot,
  )
}
