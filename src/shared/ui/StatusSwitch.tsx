import { useTranslation } from 'react-i18next'
import { Switch } from 'antd'

import type { RecordStatus } from '@/shared/hooks/useRecordStatusMutation'

export function StatusSwitch({
  name,
  status,
  loading,
  onChange,
}: {
  readonly name: string
  readonly status: RecordStatus
  readonly loading: boolean
  readonly onChange: (status: RecordStatus) => void
}) {
  const { t } = useTranslation()

  return (
    <Switch
      size="small"
      aria-label={t('common.statusSwitch.label', { name })}
      checked={status === 'ACTIVE'}
      checkedChildren={t('common.statusSwitch.on')}
      unCheckedChildren={t('common.statusSwitch.off')}
      disabled={loading}
      loading={loading}
      onChange={(checked) => onChange(checked ? 'ACTIVE' : 'INACTIVE')}
      onClick={(_, event) => event.stopPropagation()}
    />
  )
}
