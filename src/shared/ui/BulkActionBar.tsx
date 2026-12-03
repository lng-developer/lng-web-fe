import type { ReactNode } from 'react'
import { Button, Space, Typography } from 'antd'

import styles from './sharedUi.module.scss'

export interface BulkActionBarProps {
  readonly selectedCount: number
  readonly children: ReactNode
  readonly onClear: () => void
  readonly selectedLabel?: ReactNode
  readonly clearLabel?: ReactNode
}

export function BulkActionBar({
  selectedCount,
  children,
  onClear,
  selectedLabel,
  clearLabel,
}: BulkActionBarProps) {
  if (selectedCount === 0) {
    return null
  }

  return (
    <div className={styles.bulkActionBar}>
      <Typography.Text strong>{selectedLabel ?? `${selectedCount} selected`}</Typography.Text>
      <Space>
        {children}
        <Button type="link" onClick={onClear}>
          {clearLabel ?? 'Clear'}
        </Button>
      </Space>
    </div>
  )
}
