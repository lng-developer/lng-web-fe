import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Form, Input, Select } from 'antd'

import { listListingRows } from '@/features/portal/catalog/api/catalogApi'
import { useActionAccess, useHasAnyPermission } from '@/shared/auth/permissions'
import { FormSection, PopupModal, useDebouncedValue } from '@/shared/ui'

import type { CreateDesignTaskInput, DesignTask } from '../api/designApi'

const { TextArea } = Input

export type IdeaTaskFormValues = {
  listingId?: string
  title: string
  productType: string
  referenceLink?: string
  image?: string
  description?: string
}

const DEFAULT_PRODUCT_TYPES = [
  'T-Shirt',
  'Hoodie',
  'Sweatshirt',
  'Tank Top',
  'Long Sleeve',
  'Mug',
  'Hat / Cap',
  'Poster / Canvas',
  'Other',
]

export function CreateIdeaTaskModal({
  open,
  initialData,
  saving,
  onClose,
  onSubmit,
}: {
  open: boolean
  initialData?: DesignTask | null
  saving: boolean
  onClose: () => void
  onSubmit: (values: CreateDesignTaskInput) => void
}) {
  const { t } = useTranslation()
  const [form] = Form.useForm<IdeaTaskFormValues>()
  const isEditing = Boolean(initialData)
  const can = useActionAccess()
  const legacyCatalog = useHasAnyPermission(['CATALOG:READ', 'CATALOG:WRITE'])
  const canList = can('LISTINGS:LIST', legacyCatalog)
  const [search, setSearch] = useState('')
  const query = useDebouncedValue(search, 300)
  const listings = useQuery({
    queryKey: ['design', 'idea-listings', query],
    queryFn: ({ signal }) => listListingRows({ page: 1, limit: 50, search: query }, signal),
    enabled: open && !isEditing && canList,
  })

  useEffect(() => {
    if (open && initialData) {
      form.setFieldsValue({
        title: initialData.title || initialData.brief || '',
        productType: initialData.productType || initialData.listing?.productTypeName || '',
        referenceLink: initialData.referenceLink || '',
        image:
          initialData.image || initialData.imageUrl || initialData.listing?.productImageUrl || '',
        description: initialData.description || initialData.brief || '',
      })
    } else if (open) {
      form.resetFields()
    }
  }, [open, initialData, form])

  const handleFinish = (values: IdeaTaskFormValues) => {
    if (!isEditing) {
      onSubmit({
        taskType: 'IDEA',
        listingId: values.listingId?.trim(),
        brief: values.title.trim(),
        note: values.description?.trim() || undefined,
      })
      return
    }
    const payload: CreateDesignTaskInput = {
      taskType: 'IDEA',
      title: values.title.trim(),
      brief: values.title.trim(),
      productType: values.productType,
      referenceLink: values.referenceLink?.trim() || undefined,
      image: values.image?.trim() || undefined,
      description: values.description?.trim() || undefined,
      note: values.description?.trim() || undefined,
    }
    onSubmit(payload)
  }

  return (
    <PopupModal
      open={open}
      title={isEditing ? t('portal.design.updateIdeaTask') : t('portal.design.createIdeaTask')}
      okText={
        isEditing
          ? t('common.save', { defaultValue: 'Save' })
          : t('common.create', { defaultValue: 'Create' })
      }
      confirmLoading={saving}
      width="min(540px, calc(100vw - 32px))"
      afterClose={() => {
        form.resetFields()
        setSearch('')
      }}
      onCancel={onClose}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={handleFinish}>
        <FormSection title={t('portal.design.taskSetup', { defaultValue: 'Task Information' })}>
          {!isEditing && (
            <Form.Item
              name="listingId"
              label={t(canList ? 'portal.design.listing' : 'portal.design.listingId')}
              rules={[
                {
                  required: true,
                  pattern: /^[a-f0-9]{24}$/i,
                  message: t('portal.design.listingRequired'),
                },
              ]}
            >
              {canList ? (
                <Select
                  showSearch={{ filterOption: false, onSearch: setSearch }}
                  loading={listings.isFetching}
                  placeholder={t('portal.design.listingRequired')}
                  options={listings.data?.items
                    .filter((row) =>
                      can('DESIGN:CREATE', true, { scopeType: 'shop', scopeId: row.shopId }),
                    )
                    .map((row) => ({
                      label:
                        [row.sku, row.shop?.name, row.asin || row.etsyListingId]
                          .filter(Boolean)
                          .join(' · ') || row.id,
                      value: row.id,
                    }))}
                />
              ) : (
                <Input maxLength={24} />
              )}
            </Form.Item>
          )}
          <Form.Item
            name="title"
            label={t('common.title', { defaultValue: 'Title' })}
            rules={[
              {
                required: true,
                whitespace: true,
                message: t('common.required', { defaultValue: 'Title is required' }),
              },
            ]}
          >
            <Input
              maxLength={2000}
              placeholder={t('portal.design.enterTitle', { defaultValue: 'Enter idea title' })}
            />
          </Form.Item>

          {isEditing && (
            <>
              <Form.Item
                name="productType"
                label={t('portal.design.productType', { defaultValue: 'Product Type' })}
                rules={[
                  {
                    required: true,
                    message: t('common.required', { defaultValue: 'Product type is required' }),
                  },
                ]}
              >
                <Select
                  showSearch
                  placeholder={t('portal.design.selectProductType', {
                    defaultValue: 'Select product type',
                  })}
                  options={DEFAULT_PRODUCT_TYPES.map((pt) => ({ label: pt, value: pt }))}
                />
              </Form.Item>

              <Form.Item
                name="referenceLink"
                label={t('portal.design.referenceLink', { defaultValue: 'Reference Link' })}
              >
                <Input placeholder="https://..." />
              </Form.Item>

              <Form.Item
                name="image"
                label={t('portal.design.image', { defaultValue: 'Image URL' })}
              >
                <Input placeholder="https://..." />
              </Form.Item>
            </>
          )}

          <Form.Item
            name="description"
            label={t('portal.design.description', { defaultValue: 'Description / Brief' })}
          >
            <TextArea
              maxLength={1000}
              rows={4}
              placeholder={t('portal.design.enterDescription', {
                defaultValue: 'Provide requirements, ideas or references...',
              })}
            />
          </Form.Item>
        </FormSection>
      </Form>
    </PopupModal>
  )
}
