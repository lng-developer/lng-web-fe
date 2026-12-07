import { Form, Modal, Select } from 'antd'
import { useTranslation } from 'react-i18next'

import type {
  AdsShopMappingInput,
  AdsUnassignedRow,
} from '@/features/portal/finance/api/financeApi'
import type { Shop } from '@/features/portal/shops/api/shopApi'

interface AdsMappingModalProps {
  readonly form: ReturnType<
    typeof Form.useForm<{ shopId: string; matchType: 'CAMPAIGN' | 'PORTFOLIO' }>
  >[0]
  readonly onCancel: () => void
  readonly onSave: (input: AdsShopMappingInput) => void
  readonly row?: AdsUnassignedRow
  readonly saving: boolean
  readonly shops: Shop[]
}

export function AdsMappingModal({
  form,
  onCancel,
  onSave,
  row,
  saving,
  shops,
}: AdsMappingModalProps) {
  const { t } = useTranslation()

  return (
    <Modal
      title={t('portal.integrations.adsMapping.modalTitle')}
      open={Boolean(row)}
      confirmLoading={saving}
      okText={t('portal.integrations.adsMapping.save')}
      cancelText={t('portal.integrations.cancel')}
      onCancel={onCancel}
      onOk={() => {
        if (!row) return
        form.validateFields().then(({ matchType, shopId }) => {
          const externalId = matchType === 'CAMPAIGN' ? row.campaignId : row.portfolioId
          if (!externalId || !row.advertiserAccountId) return
          onSave({
            advertiserAccountId: row.advertiserAccountId,
            matchType,
            externalId,
            shopId,
            salesChannelCode: row.salesChannelCode ?? undefined,
            marketplaceCode: row.marketplaceCode ?? undefined,
          })
        })
      }}
    >
      <Form form={form} layout="vertical">
        <Form.Item
          label={t('portal.integrations.adsMapping.matchBy')}
          name="matchType"
          rules={[{ required: true, message: t('portal.integrations.adsMapping.matchRequired') }]}
        >
          <Select
            options={[
              ...(row?.campaignId
                ? [
                    {
                      value: 'CAMPAIGN',
                      label: t('portal.integrations.financeImports.details.campaign'),
                    },
                  ]
                : []),
              ...(row?.portfolioId
                ? [{ value: 'PORTFOLIO', label: t('portal.integrations.adsMapping.portfolio') }]
                : []),
            ]}
          />
        </Form.Item>
        <Form.Item
          label={t('portal.integrations.shop')}
          name="shopId"
          rules={[{ required: true, message: t('portal.integrations.upload.shopRequired') }]}
        >
          <Select
            options={shops.map((shop) => ({ value: shop.id, label: shop.name }))}
            showSearch
            optionFilterProp="label"
          />
        </Form.Item>
      </Form>
    </Modal>
  )
}
