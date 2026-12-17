import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseOutlined, EditOutlined, FilterOutlined } from '@ant-design/icons'
import { Button, Tag } from 'antd'

import { ApiError } from '@/shared/api/apiError'
import { AccessDeniedResult } from '@/shared/auth/AccessDeniedResult'
import type { BatchSearchControl } from './useBatchSearch'
import { CopyAction, FeedbackState, ServerFailure } from './FeedbackState'
import styles from './FeedbackState.module.scss'

export type TableFeedbackProps = {
  control: BatchSearchControl
  query: {
    error?: unknown
    isFetching?: boolean
    isPlaceholderData?: boolean
    refetch: () => unknown
    data?: { batchMatched?: readonly string[] }
  }
  orders?: boolean
  filters?: readonly { label: string; remove: () => void }[]
  removeFilters?: () => void
}

export function TableFeedback({
  control,
  query,
  orders,
  filters = [],
  removeFilters,
  children,
}: TableFeedbackProps & { children: ReactNode }) {
  const { t } = useTranslation()
  const search = control.search.trim()
  const batch = control.params.batchSearch
  const error = query.error
  if (error instanceof ApiError && error.status === 403) return <AccessDeniedResult />
  if (error instanceof ApiError && (error.status ?? 0) >= 500)
    return (
      <ServerFailure
        inline
        retry={() => void query.refetch()}
        requestId={error.requestId}
        loading={query.isFetching}
      />
    )
  if (error || query.isFetching || query.isPlaceholderData) return null
  const edit = (
    <Button type="primary" icon={<EditOutlined />} onClick={control.editSearch}>
      {t(batch ? 'batchSearch.edit' : 'feedbackStates.edit')}
    </Button>
  )
  if (batch) {
    if (query.data?.batchMatched?.length) return <>{children}</>
    const values = batch.values
    return (
      <FeedbackState
        image="batch"
        inline
        title={t('feedbackStates.batch', { count: values.length })}
        description={t('feedbackStates.batchHint')}
        actions={
          <>
            {edit}
            <CopyAction label={t('batchSearch.copy')} value={values.join('\n')} />
          </>
        }
      >
        <div className={styles.list}>
          {values.slice(0, 3).map((value) => (
            <div key={value} title={value}>
              {value}
            </div>
          ))}
          {values.length > 3 && <div>{t('feedbackStates.more', { count: values.length - 3 })}</div>}
        </div>
      </FeedbackState>
    )
  }
  if (filters.length && removeFilters)
    return (
      <FeedbackState
        image="filters"
        inline
        title={t('feedbackStates.filtered')}
        description={t(search ? 'feedbackStates.keep' : 'feedbackStates.filterHint')}
        actions={
          <>
            <Button type="primary" icon={<FilterOutlined />} onClick={removeFilters}>
              {t('feedbackStates.remove')}
            </Button>
            {search && <Button onClick={control.editSearch}>{t('feedbackStates.edit')}</Button>}
          </>
        }
      >
        <div className={styles.meta}>
          {filters.map(({ label, remove }, index) => (
            <Tag key={index} color="blue">
              <Button
                type="text"
                size="small"
                aria-label={t('feedbackStates.drop', { label })}
                onClick={remove}
              >
                {label}
                <CloseOutlined />
              </Button>
            </Tag>
          ))}
        </div>
      </FeedbackState>
    )
  if (!search) return <>{children}</>
  return (
    <FeedbackState
      image="search"
      inline
      title={t(orders ? 'feedbackStates.orders' : 'feedbackStates.noMatches', { value: search })}
      description={t(control.allTime ? 'feedbackStates.allTime' : 'feedbackStates.check')}
      actions={
        <>
          {edit}
          <Button icon={<CloseOutlined />} onClick={control.clearSearch}>
            {t('feedbackStates.clear')}
          </Button>
        </>
      }
    />
  )
}
