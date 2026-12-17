import { CheckOutlined, CopyOutlined, KeyOutlined } from '@ant-design/icons'
import type { FormInstance } from 'antd'
import { Alert, Button, Form, Input, Modal, Select, Space } from 'antd'

import { ExtensionCapabilityField } from '@/features/portal/extensions/components/ExtensionCapabilityField'
import type { ExtensionTokenInput } from '@/features/auth/extension-tokens/api/extensionTokensApi'

import { useExtensionTokenModal } from './useExtensionTokenModal'

interface ExtensionTokenModalProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly form: FormInstance<ExtensionTokenInput>
  readonly shopOptions: Array<{ label: string; value: string }>
  readonly onCreateToken: (values: ExtensionTokenInput) => void
  readonly isCreatingToken: boolean
  readonly createdToken?: string
  readonly onClearCreatedToken: () => void
}

export const ExtensionTokenModal = ({
  open,
  onClose,
  form,
  shopOptions,
  onCreateToken,
  isCreatingToken,
  createdToken,
  onClearCreatedToken,
}: ExtensionTokenModalProps) => {
  const [values, handles] = useExtensionTokenModal({
    form,
    createdToken,
    onClose,
    onClearCreatedToken,
    onCreateToken,
  })
  const {
    copied,
    initialValues,
    defaultExpiresInDays,
    environmentOptions,
    expiryOptions,
    validationRules,
  } = values
  const { t, handleClose, handleCopy, handleSubmit, handleFinish, filterShops } = handles

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      title={
        <Space>
          <KeyOutlined />
          <span>
            {t('portal.extensions.tokens.modalTitle', {
              defaultValue: 'Generate Extension Bot Token',
            })}
          </span>
        </Space>
      }
      footer={
        createdToken ? (
          <Button type="primary" onClick={handleClose}>
            {t('common.done', { defaultValue: 'Done' })}
          </Button>
        ) : (
          <Space>
            <Button onClick={handleClose}>{t('common.cancel', { defaultValue: 'Cancel' })}</Button>
            <Button type="primary" loading={isCreatingToken} onClick={handleSubmit}>
              {t('portal.extensions.tokens.generate', { defaultValue: 'Generate Token' })}
            </Button>
          </Space>
        )
      }
      destroyOnHidden
    >
      {createdToken ? (
        <Space orientation="vertical" size="middle" style={{ width: '100%', marginTop: 12 }}>
          <Alert
            type="success"
            showIcon
            title={t('portal.extensions.tokens.createdSuccess', {
              defaultValue: 'Token created successfully!',
            })}
            description={t('portal.extensions.tokens.copyNotice', {
              defaultValue:
                'Copy this token now. It will not be shown again for security reasons. Paste it into the Ecomatrix Extension settings on the bot client machine.',
            })}
          />
          <Input.Password
            value={createdToken}
            readOnly
            addonAfter={
              <Button
                type="text"
                size="small"
                icon={copied ? <CheckOutlined /> : <CopyOutlined />}
                onClick={handleCopy}
              >
                {copied
                  ? t('common.copied', { defaultValue: 'Copied' })
                  : t('common.copy', { defaultValue: 'Copy' })}
              </Button>
            }
          />
        </Space>
      ) : (
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 16 }}
          initialValues={initialValues}
          onFinish={handleFinish}
        >
          <Form.Item
            name="shopId"
            label={t('portal.extensions.tokens.shop', { defaultValue: 'Target Shop' })}
            rules={validationRules.shopId}
          >
            <Select
              options={shopOptions}
              onChange={() => {
                form.resetFields(['capabilities'])
              }}
              placeholder={t('portal.extensions.tokens.shopPlaceholder', {
                defaultValue: 'Select shop to bind extension to',
              })}
              showSearch
              filterOption={filterShops}
            />
          </Form.Item>
          <ExtensionCapabilityField form={form} />
          <Form.Item
            name="name"
            label={t('portal.extensions.tokens.clientLabel', {
              defaultValue: 'Client PC / VM Name',
            })}
            rules={validationRules.name}
          >
            <Input placeholder="e.g. Bot-PC-Amazon-01, VM-Etsy-Worker-02" />
          </Form.Item>
          <Form.Item
            name="environment"
            label={t('portal.extensions.tokens.environment', { defaultValue: 'Environment' })}
          >
            <Select options={environmentOptions} />
          </Form.Item>
          <Form.Item
            name="expiresInDays"
            label={t('portal.extensions.tokens.validity', { defaultValue: 'Validity (Days)' })}
            initialValue={defaultExpiresInDays}
          >
            <Select options={expiryOptions} />
          </Form.Item>
        </Form>
      )}
    </Modal>
  )
}
