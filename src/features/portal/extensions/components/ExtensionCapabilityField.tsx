import { useTranslation } from 'react-i18next'
import { Form, type FormInstance, Select } from 'antd'

import type { ExtensionTokenInput } from '@/features/auth/extension-tokens/api/extensionTokensApi'
import { useActionAccess } from '@/shared/auth/permissions'
import { useCurrentAccount } from '@/shared/auth/useAuthStore'

const capabilityGrants = {
  ORDERS: 'EXTENSION_COMMANDS:IMPORT_NEW_ORDERS',
  ADS: 'EXTENSION_COMMANDS:IMPORT_ADS_SPEND',
  TRANSACTIONS: 'EXTENSION_COMMANDS:IMPORT_TRANSACTIONS',
  SETTLEMENTS: 'EXTENSION_COMMANDS:IMPORT_SETTLEMENTS',
  TRACKING: 'EXTENSION_COMMANDS:UPLOAD_TRACKING',
  LISTING_IMAGES: 'LISTING_IMAGE_SYNC:CREATE',
} as const

export function ExtensionCapabilityField({
  form,
}: {
  readonly form: FormInstance<ExtensionTokenInput>
}) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const account = useCurrentAccount()
  const shopId = Form.useWatch('shopId', form)
  if (!account?.actionRbac) return null
  const options = Object.entries(capabilityGrants)
    .filter(([, action]) => shopId && can(action, false, { scopeType: 'shop', scopeId: shopId }))
    .map(([value]) => ({ value, label: value }))
  return (
    <Form.Item
      name="capabilities"
      label={t('portal.extensions.tokens.capabilities')}
      rules={[{ required: true, type: 'array', min: 1 }]}
    >
      <Select mode="multiple" disabled={!shopId} options={options} />
    </Form.Item>
  )
}
