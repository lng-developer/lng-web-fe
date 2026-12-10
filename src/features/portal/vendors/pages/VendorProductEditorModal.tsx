import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { AppstoreOutlined, LinkOutlined, SettingOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Card, Flex, Form, Input, InputNumber, Select, Switch, Tabs } from 'antd'

import { DetailModal, FormActions, useFeedbackToast, ZoomableImage } from '@/shared/ui'

import { listProductTypeGroups } from '../../catalog/api/catalogApi'
import { getVendorProductionLines } from '../../vendor-submissions/api/vendorSubmissionApi'
import {
  createVendorProduct,
  getVendor,
  listVendors,
  updateVendorProduct,
  type VendorProduct,
  type VendorProductInput,
} from '../api/vendorApi'
import { vendorKeys } from '../api/vendorKeys'
import { conflictField, isConflictError, parseJsonObject } from './vendorEditorHelpers'
import styles from './VendorWorkspacePage.module.scss'

type EditorValues = VendorProductInput & { metadataText?: string }

export interface VendorProductEditorModalProps {
  readonly item?: VendorProduct
  readonly initialProductTypeGroupId?: string
  readonly open: boolean
  readonly vendorId?: string
  readonly onCancel: () => void
  readonly onSaved: (product: VendorProduct) => void
}

export function VendorProductEditorModal({
  item,
  initialProductTypeGroupId,
  open,
  vendorId,
  onCancel,
  onSaved,
}: VendorProductEditorModalProps) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal' })
  const [form] = Form.useForm<EditorValues>()
  const queryClient = useQueryClient()
  const showFeedbackToast = useFeedbackToast()
  const productTypeGroups = useQuery({
    queryKey: ['portal', 'catalog', 'product-type-groups', 'vendor-product-editor'],
    queryFn: () => listProductTypeGroups({ page: 1, limit: 100, status: 'ACTIVE' }),
    enabled: open,
  })
  const vendors = useQuery({
    queryKey: ['portal', 'vendors', 'vendor-product-editor'],
    queryFn: () => listVendors({ page: 1, limit: 100, status: 'ACTIVE' }),
    enabled: open && !vendorId,
  })

  useEffect(() => {
    if (!open) return
    form.setFieldsValue(
      item
        ? {
            ...item,
            metadataText: JSON.stringify(item.metadata ?? {}, null, 2),
            productTypeGroupId: item.productTypeGroup?.id ?? '',
            vendorId: vendorId ?? item.vendor?.id ?? '',
          }
        : {
            status: 'ACTIVE',
            vendorId: vendorId ?? '',
            productTypeGroupId: initialProductTypeGroupId,
          },
    )
  }, [form, initialProductTypeGroupId, item, open, vendorId])

  const selectedVendorId = Form.useWatch('vendorId', form) || vendorId || item?.vendor?.id
  const vendorDetail = useQuery({
    queryKey: ['portal', 'vendors', selectedVendorId],
    queryFn: () => getVendor(selectedVendorId!),
    enabled: open && Boolean(selectedVendorId),
  })
  const selectedVendor = vendorDetail.data || vendors.data?.items.find((vendor) => vendor.id === selectedVendorId) || item?.vendor
  const isMangoTee = selectedVendor?.providerKey?.toUpperCase() === 'MANGOTEE' || selectedVendor?.code?.toUpperCase() === 'MANGOTEE'
  const productionLines = useQuery({
    queryKey: ['vendors', selectedVendorId, 'mangotee-production-lines'],
    queryFn: () => getVendorProductionLines(selectedVendorId!, 'MANGOTEE'),
    enabled: open && Boolean(selectedVendorId) && isMangoTee,
  })

  const save = useMutation({
    mutationFn: (values: EditorValues) => {
      const { code, metadataText, vendorId: selectedVendorId, ...rest } = values
      const input = { ...rest, metadata: parseJsonObject(metadataText) }
      if (!item) return createVendorProduct({ ...input, code, vendorId: selectedVendorId })
      return updateVendorProduct(item.id, input)
    },
    onSuccess: (product) => {
      const savedVendorId = product.vendor?.id ?? vendorId
      if (savedVendorId) {
        void queryClient.invalidateQueries({ queryKey: vendorKeys.productsRoot(savedVendorId) })
      }
      showFeedbackToast('success', t('actionFeedback.saved'))
      onSaved(product)
    },
    onError: (error) => {
      const field = conflictField(error)
      if (field) form.setFields([{ name: field as keyof EditorValues, errors: [error.message] }])
      else if (isConflictError(error)) {
        showFeedbackToast(
          'error',
          t('vendors.duplicateConflict', {
            defaultValue:
              'A record with this code already exists. Review the form and choose another code.',
          }),
        )
      } else showFeedbackToast('error', t('actionFeedback.failed'))
    },
  })

  const close = onCancel

  const maxDays = Form.useWatch('maxProductionDays', form)
  const minDays = Form.useWatch('minProductionDays', form)
  const imageUrl = Form.useWatch('imageUrl', form)
  const numberRule = { type: 'integer' as const, min: 0 }
  const urlRules = [{ type: 'url' as const }, { max: 1000 }]

  const tabItems = [
    {
      key: 'identity',
      label: (
        <span>
          <AppstoreOutlined style={{ marginRight: 6 }} />
          {t('vendors.editor.productIdentity')}
        </span>
      ),
      children: (
        <Flex flex={1} vertical gap={16}>
          <Card className={styles.editorCard} size="small" title={t('vendors.editor.basicInfo')}>
            <div className={styles.formGrid}>
              {!vendorId ? (
                <Form.Item label={t('vendors.vendor')} name="vendorId" rules={[{ required: true }]}>
                  <Select
                    showSearch={{ optionFilterProp: 'label' }}
                    loading={vendors.isLoading}
                    options={(vendors.data?.items ?? []).map((vendor) => ({
                      value: vendor.id,
                      label: `${vendor.code} — ${vendor.name}`,
                    }))}
                  />
                </Form.Item>
              ) : null}
              <Form.Item
                label={t('vendors.name')}
                name="name"
                rules={[{ required: true }, { max: 200 }]}
              >
                <Input placeholder={t('vendors.editor.productExample')} />
              </Form.Item>
              <Form.Item
                label={t('vendors.code')}
                name="code"
                rules={[{ required: !item }, { max: 80 }]}
              >
                <Input disabled={Boolean(item)} placeholder="TSHIRT_5000" />
              </Form.Item>
              <Form.Item
                label={t('vendors.externalProductId')}
                name="externalProductId"
                rules={[{ max: 120 }]}
              >
                <Input placeholder={t('vendors.editor.externalProductExample')} />
              </Form.Item>
              <Form.Item
                label={t('vendors.productTypeGroup')}
                name="productTypeGroupId"
                rules={[{ required: true }]}
              >
                <Select
                  disabled={Boolean(initialProductTypeGroupId)}
                  showSearch={{ optionFilterProp: 'label' }}
                  loading={productTypeGroups.isLoading}
                  placeholder={t('vendors.selectProductTypeGroup')}
                  options={(productTypeGroups.data?.items ?? []).map((group) => ({
                    value: group.id,
                    label: `${group.code} · ${group.name}`,
                  }))}
                />
              </Form.Item>
            </div>
          </Card>

          <Card className={styles.editorCard} size="small" title={t('vendors.production')}>
            <div className={styles.formGrid}>
              {isMangoTee ? (
                <Form.Item
                  label={t('vendors.mangotee.productionLine')}
                  name="mangoteeProductionLineId"
                  normalize={(value) => value ?? null}
                  extra={t(productionLines.isError ? 'vendors.mangotee.linesLoadFailed' : 'vendors.mangotee.lineHelp')}
                >
                  <Select
                    allowClear
                    loading={productionLines.isLoading}
                    placeholder={t('vendors.mangotee.lineDefault')}
                    options={(productionLines.data?.items ?? [])
                      .filter((line) => line.isActive)
                      .map((line) => ({ value: line.id, label: line.name }))}
                  />
                </Form.Item>
              ) : null}
              <Form.Item
                label={t('vendors.minProductionDays')}
                name="minProductionDays"
                rules={[
                  numberRule,
                  {
                    validator: (_, value) =>
                      value != null && maxDays != null && value > maxDays
                        ? Promise.reject(new Error(t('vendors.productionRangeInvalid')))
                        : Promise.resolve(),
                  },
                ]}
              >
                <InputNumber min={0} precision={0} style={{ width: '100%' }} placeholder="2" />
              </Form.Item>
              <Form.Item
                label={t('vendors.maxProductionDays')}
                name="maxProductionDays"
                rules={[
                  numberRule,
                  {
                    validator: (_, value) =>
                      value != null && minDays != null && value < minDays
                        ? Promise.reject(new Error(t('vendors.productionRangeInvalid')))
                        : Promise.resolve(),
                  },
                ]}
              >
                <InputNumber min={0} precision={0} style={{ width: '100%' }} placeholder="5" />
              </Form.Item>
              <Form.Item
                label={t('vendors.baseCostAmount')}
                name="baseCostAmount"
                rules={[numberRule]}
              >
                <InputNumber
                  min={0}
                  precision={0}
                  style={{ width: '100%' }}
                  placeholder={t('vendors.baseCostAmount')}
                />
              </Form.Item>
              <Form.Item
                label={t('vendors.unitSurchargeAmount')}
                name="unitSurchargeAmount"
                rules={[numberRule]}
              >
                <InputNumber
                  min={0}
                  precision={0}
                  style={{ width: '100%' }}
                  placeholder={t('vendors.unitSurchargeAmount')}
                />
              </Form.Item>
              <Form.Item
                label={t('vendors.currency')}
                name="currency"
                normalize={(value) => String(value ?? '').toUpperCase()}
                rules={[{ len: 3 }]}
              >
                <Input maxLength={3} placeholder="USD" />
              </Form.Item>
            </div>
          </Card>
        </Flex>
      ),
    },
    {
      key: 'media',
      label: (
        <span>
          <LinkOutlined style={{ marginRight: 6 }} />
          {t('vendors.links')}
        </span>
      ),
      children: (
        <Flex flex={1} vertical gap={16}>
          {imageUrl ? (
            <Card
              className={styles.editorPreviewCard}
              size="small"
              title={t('vendors.editor.preview')}
            >
              <ZoomableImage
                src={imageUrl}
                alt={t('vendors.editor.preview')}
                style={{ maxHeight: 180, borderRadius: 8, objectFit: 'contain' }}
                fallback="https://placehold.co/200x200?text=Invalid+Image+URL"
              />
            </Card>
          ) : null}

          <Card className={styles.editorCard} size="small" title={t('vendors.links')}>
            <Form.Item label={t('vendors.imageUrl')} name="imageUrl" rules={urlRules}>
              <Input placeholder="https://..." />
            </Form.Item>
            <Form.Item label={t('vendors.productUrl')} name="productUrl" rules={urlRules}>
              <Input placeholder="https://..." />
            </Form.Item>
            <Form.Item
              label={t('vendors.designTemplateUrl')}
              name="designTemplateUrl"
              rules={urlRules}
            >
              <Input placeholder="https://..." />
            </Form.Item>
          </Card>
        </Flex>
      ),
    },
    {
      key: 'settings',
      label: (
        <span>
          <SettingOutlined style={{ marginRight: 6 }} />
          {t('vendors.editor.statusMetadata')}
        </span>
      ),
      children: (
        <Flex flex={1} vertical gap={16}>
          <Card className={styles.editorCard} size="small" title={t('vendors.statusLabel')}>
            <Form.Item
              label={t('vendors.statusLabel')}
              name="status"
              valuePropName="checked"
              getValueFromEvent={(checked: boolean) => (checked ? 'ACTIVE' : 'INACTIVE')}
              getValueProps={(v) => ({ checked: v === 'ACTIVE' })}
            >
              <Switch
                checkedChildren={t('vendors.status.ACTIVE')}
                unCheckedChildren={t('vendors.status.INACTIVE')}
              />
            </Form.Item>
          </Card>

          <Card className={styles.editorCard} size="small" title={t('vendors.metadata')}>
            <Form.Item
              label={t('vendors.metadata')}
              name="metadataText"
              rules={[
                {
                  validator: (_, value) => {
                    try {
                      parseJsonObject(value)
                      return Promise.resolve()
                    } catch {
                      return Promise.reject(new Error(t('vendors.invalidJson')))
                    }
                  },
                },
              ]}
            >
              <Input.TextArea
                autoSize={{ minRows: 4, maxRows: 10 }}
                placeholder="{}"
                style={{ fontFamily: 'monospace', fontSize: 12 }}
              />
            </Form.Item>
          </Card>
        </Flex>
      ),
    },
  ]

  return (
    <DetailModal
      className={styles.editorDrawer}
      destroyOnClose
      open={open}
      allowMaximize
      title={t(item ? 'vendors.editProductTitle' : 'vendors.createProductTitle')}
      width="min(1200px, 88vw)"
      style={{ top: 40 }}
      onCancel={close}
      footer={
        <FormActions
          cancelLabel={t('vendors.cancel')}
          dirty
          form="vendor-product-form"
          onSubmit={() => form.submit()}
          onCancel={close}
          saving={save.isPending}
          submitLabel={t('vendors.save')}
        />
      }
    >
      <Form
        id="vendor-product-form"
        form={form}
        layout="vertical"
        onFinish={(values) => save.mutate(values)}
      >
        <Tabs items={tabItems} defaultActiveKey="identity" />
      </Form>
    </DetailModal>
  )
}
