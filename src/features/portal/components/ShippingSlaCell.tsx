import { useTranslation } from 'react-i18next'
import { Space } from 'antd'
import dayjs from 'dayjs'

import { FormattedDateTime, StatusTag } from '@/shared/ui'

export function ShippingSlaCell({
  value,
  active,
}: {
  readonly value?: string | null
  readonly active: boolean
}) {
  const { t } = useTranslation()
  const deadline = dayjs(value)
  if (!value || !deadline.isValid()) return t('common.shippingSla.noDate')

  return (
    <Space orientation="vertical" size={2}>
      <FormattedDateTime value={deadline} showRelative={false} />
      {active && deadline.isBefore(dayjs()) ? (
        <StatusTag status="critical">{t('common.shippingSla.overdue')}</StatusTag>
      ) : null}
    </Space>
  )
}
