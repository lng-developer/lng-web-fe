import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Form, Typography } from 'antd'

import { CoreDataTable } from '@/app/common/CoreDataTable'
import type { AdsUnassignedRow } from '@/features/portal/finance/api/financeApi'
import type { Shop } from '@/features/portal/shops/api/shopApi'
import { SectionCard } from '@/shared/ui'

import { useAdsUnassignedRows, useSaveAdsMappingMutation } from '../hooks/useFinanceImports'
import { AdsMappingModal } from '../pages/AdsMappingModal'

export interface AdsMappingSectionProps {
  readonly canRead: boolean
  readonly canManage: boolean
  readonly shops: Shop[]
  readonly isActiveTab: boolean
}

export function AdsMappingSection({
  canRead,
  canManage,
  shops,
  isActiveTab,
}: AdsMappingSectionProps) {
  const { t } = useTranslation()
  const [selectedAdsUnassignedRow, setSelectedAdsUnassignedRow] = useState<AdsUnassignedRow>()
  const [adsMappingForm] = Form.useForm<{ shopId: string; matchType: 'CAMPAIGN' | 'PORTFOLIO' }>()

  const adsUnassignedRows = useAdsUnassignedRows(isActiveTab && canRead)
  const saveAdsMapping = useSaveAdsMappingMutation(() => {
    setSelectedAdsUnassignedRow(undefined)
    adsMappingForm.resetFields()
  })

  return (
    <SectionCard title={t('portal.integrations.adsMapping.title')}>
      <Typography.Paragraph type="secondary">
        {t('portal.integrations.adsMapping.description')}
      </Typography.Paragraph>
      {canRead ? (
        <CoreDataTable<AdsUnassignedRow>
          rowKey="id"
          loading={adsUnassignedRows.isLoading}
          dataSource={adsUnassignedRows.data?.items ?? []}
          pagination={false}
          columns={[
            {
              title: t('portal.integrations.adsMapping.reportDate'),
              dataIndex: 'reportDate',
              render: (value: string) => value.slice(0, 10),
            },
            {
              title: t('portal.integrations.adsMapping.advertiserAccount'),
              dataIndex: 'advertiserAccountId',
            },
            {
              title: t('portal.integrations.adsMapping.campaignPortfolio'),
              render: (_, row) =>
                row.campaignName || row.campaignId || row.portfolioName || row.portfolioId || '—',
            },
            { title: t('portal.integrations.adsMapping.reason'), dataIndex: 'reason' },
            {
              title: t('portal.integrations.adsMapping.action'),
              render: (_, row) => (
                <Button
                  disabled={!canManage || row.canMap === false}
                  onClick={() => {
                    setSelectedAdsUnassignedRow(row)
                    adsMappingForm.setFieldsValue({
                      matchType: row.campaignId ? 'CAMPAIGN' : 'PORTFOLIO',
                      shopId: undefined,
                    })
                  }}
                >
                  {t('portal.integrations.adsMapping.mapShop')}
                </Button>
              ),
            },
          ]}
        />
      ) : (
        <Alert type="info" showIcon message={t('portal.integrations.adsMapping.readPermission')} />
      )}
      {canRead && !canManage ? (
        <Alert type="info" showIcon message={t('portal.integrations.adsMapping.writePermission')} />
      ) : null}
      <AdsMappingModal
        form={adsMappingForm}
        row={selectedAdsUnassignedRow}
        saving={saveAdsMapping.isPending}
        shops={shops}
        onCancel={() => setSelectedAdsUnassignedRow(undefined)}
        onSave={(input) => saveAdsMapping.mutate(input)}
      />
    </SectionCard>
  )
}
