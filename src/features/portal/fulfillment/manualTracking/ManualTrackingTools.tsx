import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons'
import { useMutation } from '@tanstack/react-query'
import { Button, Flex, Select, Tooltip, Typography } from 'antd'

import type { CurrentAccount } from '@/features/auth/api/authApi'
import { FeedbackAlert, PopupModal } from '@/shared/ui'

import type { FulfillmentOrdersParams } from '../api/fulfillmentApi'
import { TrackingImportDialog } from './TrackingImportDialog'
import { pendingByVendor } from './manualTrackingApi'
import { exportPendingTracking } from './spreadsheet'

export function ManualTrackingTools({
  params,
  account,
  canExport,
}: {
  params: FulfillmentOrdersParams
  account: CurrentAccount
  canExport: boolean
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment.manual' })
  const [importing, setImporting] = useState(false)
  const [vendor, setVendor] = useState<string>()
  const pending = useMutation({
    mutationFn: () => pendingByVendor(params, account),
    onSuccess: (groups) => setVendor(groups.size === 1 ? [...groups.keys()][0] : undefined),
  })
  const group = vendor ? pending.data?.get(vendor) : undefined
  return (
    <>
      <Tooltip title={t('import')}>
        <Button
          aria-label={t('import')}
          aria-haspopup="dialog"
          type="primary"
          icon={<UploadOutlined aria-hidden />}
          onClick={() => setImporting(true)}
        />
      </Tooltip>
      {canExport && (
        <Tooltip title={t('export')}>
          <Button
            aria-label={t('export')}
            icon={<DownloadOutlined aria-hidden />}
            loading={pending.isPending}
            onClick={() => pending.mutate()}
          />
        </Tooltip>
      )}
      {importing && (
        <TrackingImportDialog shopId={params.shopId} onClose={() => setImporting(false)} />
      )}
      {pending.data && (
        <PopupModal
          open
          title={t('export')}
          onCancel={() => pending.reset()}
          okText={t('download')}
          okButtonProps={{ disabled: !group }}
          onOk={() => {
            if (group) exportPendingTracking(group.rows)
            pending.reset()
          }}
        >
          {pending.data.size ? (
            <Flex vertical gap={12}>
              <Typography.Text>{t('exportHint')}</Typography.Text>
              <Select
                aria-label={t('vendor')}
                placeholder={t('vendor')}
                value={vendor}
                onChange={setVendor}
                options={Array.from(pending.data, ([value, item]) => ({
                  value,
                  label: item.name + ' · ' + value + ' · ' + t('rows', { count: item.rows.length }),
                }))}
              />
            </Flex>
          ) : (
            <FeedbackAlert type="info" title={t('empty')} />
          )}
        </PopupModal>
      )}
    </>
  )
}
