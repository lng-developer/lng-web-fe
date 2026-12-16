import { useContext, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ReloadOutlined } from '@ant-design/icons'
import {
  useQueryClient,
  type Query,
  type QueryKey,
  type UseQueryResult,
} from '@tanstack/react-query'
import { Button, Tooltip } from 'antd'

import { useFeedbackToast } from './useFeedbackToast'
import { WorkspaceRefreshContext, WorkspaceRefreshRegistryContext } from './workspaceRefreshContext'

type WorkspaceRefreshProps = { disabled?: boolean; portal?: boolean } & (
  | { queries: readonly Pick<UseQueryResult, 'isEnabled' | 'refetch'>[] }
  | { queryKey: QueryKey }
  | { predicate: (query: Query) => boolean }
)

export function WorkspaceRefresh(props: WorkspaceRefreshProps) {
  const slot = useContext(WorkspaceRefreshContext)
  const register = useContext(WorkspaceRefreshRegistryContext)
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const label = t('shell.refresh')
  const usePortal = props.portal !== false

  useLayoutEffect(() => {
    if (!usePortal || !register) return
    return register()
  }, [register, usePortal])

  if (usePortal && !slot) return null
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
        const filters =
          'predicate' in props
            ? { type: 'active' as const, predicate: props.predicate }
            : { queryKey: props.queryKey, type: 'active' as const }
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

  const button = (
    <Tooltip title={label} placement="bottom">
      <Button
        type="text"
        aria-label={label}
        aria-busy={refreshing}
        disabled={disabled}
        icon={<ReloadOutlined spin={refreshing} aria-hidden />}
        onClick={() => void refresh()}
      />
    </Tooltip>
  )

  return usePortal ? createPortal(button, slot!) : button
}
