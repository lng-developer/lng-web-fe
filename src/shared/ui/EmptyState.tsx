import type { ReactNode } from 'react'
import { Empty } from 'antd'
import { FeedbackImage } from './FeedbackState'

export interface EmptyStateProps {
  readonly title: string
  readonly description?: string
  readonly action?: ReactNode
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <Empty
      image={<FeedbackImage name="search" compact />}
      styles={{ image: { height: 'auto' } }}
      description={
        <>
          <strong>{title}</strong>
          {description && <div>{description}</div>}
        </>
      }
    >
      {action}
    </Empty>
  )
}
