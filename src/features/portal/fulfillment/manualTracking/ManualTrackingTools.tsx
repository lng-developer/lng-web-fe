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
  const [vendor, setVendor] = useState('')
  const pending = useMutation({
    mutationFn: () => pendingByVendor(params, account),
    onSuccess: () => setVendor(''),
  })
  const groups = Array.from(pending.data ?? [])
  const allRows = groups.flatMap(([, group]) => group.rows)
  const rows = vendor ? (pending.data?.get(vendor)?.rows ?? []) : allRows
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
      {(pending.data || pending.isError) && (
        <PopupModal
          open
          title={t('export')}
          onCancel={() => pending.reset()}
          okText={t('download')}
          okButtonProps={{ disabled: !rows.length }}
          onOk={() => {
            if (rows.length) exportPendingTracking(rows)
            pending.reset()
          }}
        >
          {pending.isError ? (
            <FeedbackAlert type="error" title={t('exportError')} />
          ) : groups.length ? (
            <Flex vertical gap={12}>
              <Typography.Text>{t('exportHint')}</Typography.Text>
              <Select
                aria-label={t('vendor')}
                placeholder={t('vendor')}
                value={vendor}
                onChange={setVendor}
                showSearch={{ optionFilterProp: 'label' }}
                options={[
                  {
                    value: '',
                    label: t('allVendors') + ' · ' + t('rows', { count: allRows.length }),
                  },
                  ...groups.map(([value, item]) => ({
                    value,
                    label: item.name + ' · ' + t('rows', { count: item.rows.length }),
                  })),
                ]}
              />
              {rows.length > 100 && (
                <Typography.Text type="secondary">{t('exportLimit')}</Typography.Text>
              )}
            </Flex>
          ) : (
            <FeedbackAlert type="info" title={t('empty')} />
          )}
        </PopupModal>
      )}
    </>
  )
}
