import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExperimentOutlined, SlidersOutlined, ThunderboltOutlined } from '@ant-design/icons'
import {
  Alert,
  AutoComplete,
  Button,
  Checkbox,
  Col,
  Collapse,
  Flex,
  Form,
  Input,
  InputNumber,
  Radio,
  Row,
  Segmented,
  Select,
  Switch,
  Tag,
  Typography,
} from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { normalizeApiError } from '@/shared/api'
import { DateTimePicker } from '@/shared/ui'

import type {
  MappingRule,
  MappingRuleInput,
  MappingRuleType,
  RuleConflictResult,
  RulePreviewResult,
} from '../api/mappingApi'
import { isSellerMappingRule } from '../model/sellerMappingRule'
import { RuleImpactSamples } from './RuleImpactSamples'
import styles from './RuleEditorPanel.module.scss'

type Field = {
  name: string
  labelKey?: string
  required?: boolean
  kind?: 'segmentPosition' | 'select' | 'tags' | 'date' | 'sellerSources' | 'sellerTarget'
  options?: string[]
  advanced?: boolean
  sellerOnly?: boolean
  helpKey?: string
  visibleWhen?: { name: string; value: string }
}
type ReferenceOption = { id: string; code?: string; name: string }
const fields: Record<MappingRuleType, Field[]> = {
  skuNormalize: [
    {
      name: 'segmentIndex',
      required: true,
      kind: 'segmentPosition',
      helpKey: 'mapping.skuSegments.positionHelp',
    },
    {
      name: 'segmentRole',
      required: true,
      kind: 'select',
      options: ['EMPLOYEE', 'SIZE', 'COLOR', 'CONFIG', 'COUNTRY', 'OTHER'],
    },
    { name: 'appliesWhenValues', required: true },
    {
      name: 'outputAction',
      required: true,
      kind: 'select',
      options: ['REMOVE_SEGMENT', 'REPLACE_SEGMENT'],
    },
    { name: 'replacementValue', visibleWhen: { name: 'outputAction', value: 'REPLACE_SEGMENT' } },
    { name: 'asin', sellerOnly: true },
    {
      name: 'amazonAdsCampaignId',
      sellerOnly: true,
      advanced: true,
      helpKey: 'mapping.sellerMapping.campaignHelp',
    },
    {
      name: 'ordersEffectiveFrom',
      kind: 'date',
      sellerOnly: true,
      helpKey: 'mapping.sellerMapping.ordersDateHelp',
    },
    {
      name: 'amazonAdsEffectiveFrom',
      kind: 'date',
      sellerOnly: true,
      helpKey: 'mapping.sellerMapping.adsDateHelp',
    },
  ],
  skuConfig: [
    { name: 'configCode', required: true },
    { name: 'productTypeGroupId', required: true },
    { name: 'internalTemplateId' },
    { name: 'platformProductType' },
    { name: 'productTypeAliases', kind: 'tags' },
  ],
  semanticRules: [
    {
      name: 'semanticRole',
      required: true,
      kind: 'select',
      options: [
        'SIZE',
        'COLOR',
        'PRODUCT_TYPE',
        'PRODUCT_TYPE_COLOR',
        'PRODUCT_TYPE_SIZE',
        'STYLE',
        'MATERIAL',
        'CUSTOM_TEXT',
        'CUSTOMER_IMAGE',
        'OTHER',
      ],
    },
    {
      name: 'matchValues',
      labelKey: 'mapping.fields.optionLabelAliases',
      required: true,
      kind: 'tags',
    },
    { name: 'matchType', kind: 'select', options: ['EXACT', 'CONTAINS', 'REGEX'] },
  ],
  valueAliases: [
    {
      name: 'semanticRole',
      required: true,
      kind: 'select',
      options: ['SIZE', 'COLOR', 'PRODUCT_TYPE', 'STYLE', 'MATERIAL', 'OTHER'],
    },
    { name: 'matchValues', required: true, kind: 'tags' },
    { name: 'matchType', kind: 'select', options: ['EXACT', 'CONTAINS', 'REGEX'] },
    { name: 'normalizedValue', required: true },
  ],
  vendorRouting: [
    { name: 'productTypeGroupId', required: true },
    { name: 'vendorId', required: true },
    { name: 'asin', advanced: true },
    { name: 'configCode', advanced: true },
    { name: 'normalizedSize', advanced: true },
    { name: 'normalizedColor', advanced: true },
  ],
}
const fieldNamesByType = Object.fromEntries(
  Object.entries(fields).map(([type, items]) => [type, new Set(items.map((field) => field.name))]),
) as Record<MappingRuleType, Set<string>>
const sellerFields: Field[] = [
  {
    name: 'appliesWhenValues',
    labelKey: 'mapping.sellerMapping.fromEmployee',
    kind: 'sellerSources',
    required: true,
  },
  {
    name: 'replacementValue',
    labelKey: 'mapping.sellerMapping.toEmployee',
    kind: 'sellerTarget',
    required: true,
  },
  ...fields.skuNormalize.filter((field) => field.sellerOnly),
]
const sellerParameters = {
  patternType: 'SEGMENT',
  segmentIndex: 0,
  segmentRole: 'EMPLOYEE',
  outputAction: 'REPLACE_SEGMENT',
}
type EmployeeOption = { value: string; label: string }
const employeeSearchText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
const matchesEmployee = (query: string, option?: EmployeeOption) =>
  employeeSearchText(option?.label ?? '').includes(employeeSearchText(query))

const metadataFieldNames = new Set([
  'shopId',
  'salesChannelCode',
  'marketplaceCode',
  'status',
  'priority',
])
const csvListFields = new Set([
  'appliesWhenValues',
  'productTypeAliases',
  'productTypeColorKeys',
  'productTypeSizeKeys',
  'sizeKeys',
])
const scopeFieldNames = ['shopId', 'salesChannelCode', 'marketplaceCode'] as const

function semanticSamplePlaceholder(semanticRole: unknown) {
  if (semanticRole === 'SIZE') return 'Example: Select Size'
  if (semanticRole === 'COLOR') return 'Example: Select Color'
  if (semanticRole === 'PRODUCT_TYPE') return 'Example: Select Product Type'
  if (semanticRole === 'PRODUCT_TYPE_COLOR') return 'Example: Select Product Type & Color'
  if (semanticRole === 'PRODUCT_TYPE_SIZE') return 'Example: Select Product Type & Size'
  return undefined
}

function scopeValues(rule?: MappingRule) {
  return Object.fromEntries(
    scopeFieldNames.flatMap((key) => (rule?.[key] ? [[key, rule[key]]] : [])),
  )
}

function pickRuleValues(type: MappingRuleType, values: MappingRuleInput) {
  const allowedFields = fieldNamesByType[type]
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => {
      if (metadataFieldNames.has(key)) return true
      if (type === 'skuNormalize' && key === 'patternType') return true
      return allowedFields.has(key)
    }),
  )
}

function normalizeValues(type: MappingRuleType, values: MappingRuleInput) {
  const filtered = pickRuleValues(type, values)
  return Object.fromEntries(
    Object.entries(filtered).flatMap(([key, value]) => {
      if (value === '' || value == null || key === 'id') return []
      if (csvListFields.has(key)) {
        return [
          [
            key,
            String(value)
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean),
          ],
        ]
      }
      return [[key, value]]
    }),
  )
}

function initialValues(type: MappingRuleType, rule?: MappingRule): MappingRuleInput {
  const baseDefaults =
    type === 'skuNormalize'
      ? { status: 'ACTIVE', priority: 100, patternType: 'SEGMENT' }
      : type === 'valueAliases'
        ? { status: 'ACTIVE', priority: 100, matchType: 'EXACT' }
        : type === 'semanticRules'
          ? { status: 'ACTIVE', priority: 100, matchType: 'CONTAINS' }
          : { status: 'ACTIVE', priority: 100 }
  const values: MappingRuleInput = rule ? { ...baseDefaults, ...rule } : baseDefaults
  if (
    ['semanticRules', 'valueAliases'].includes(type) &&
    !values.matchValues &&
    values.matchValue
  ) {
    values.matchValues = [values.matchValue]
  }
  return normalizeValues(type, values)
}

type RegexPreset = {
  key: string
  labelKey: string
  pattern: string
  normalizedValue: string
  sample?: string
  semanticRole?: string
}

const REGEX_PRESETS: RegexPreset[] = [
  {
    key: 'removeSize',
    labelKey: 'presetRemoveSize',
    pattern: '^size\\s+(.+)$',
    normalizedValue: '$1',
    sample: 'size XL',
    semanticRole: 'SIZE',
  },
  {
    key: 'removePack',
    labelKey: 'presetRemovePack',
    pattern: '^(.+)\\s*-\\s*\\d+\\s*(?:pack|packs|pcs)$',
    normalizedValue: '$1',
    sample: 'White - 2 Packs',
  },
  {
    key: 'extractInch',
    labelKey: 'presetExtractInch',
    pattern: '^(\\d+(?:\\.\\d+)?)\\s*(?:in|inch|")?$',
    normalizedValue: '$1 IN',
    sample: '8inch',
    semanticRole: 'SIZE',
  },
  {
    key: 'extractColor',
    labelKey: 'presetExtractColor',
    pattern: '.*(Black|White|Navy).*',
    normalizedValue: '$1',
    sample: 'Heather Black',
    semanticRole: 'COLOR',
  },
]

export function RuleEditorPanel({
  canWrite,
  rule,
  type,
  saving,
  productTypeGroups = [],
  internalTemplates = [],
  vendors = [],
  employeeOptions = [],
  initialSkuMode = 'seller',
  initialSampleSku = '',
  onDirtyChange,
  onPreview,
  onConflicts,
  onSave,
}: {
  readonly canWrite: boolean
  readonly rule?: MappingRule
  readonly type: MappingRuleType
  readonly saving?: boolean
  readonly productTypeGroups?: ReferenceOption[]
  readonly internalTemplates?: Array<ReferenceOption & { productTypeGroup?: { id: string } | null }>
  readonly vendors?: ReferenceOption[]
  readonly employeeOptions?: EmployeeOption[]
  readonly initialSkuMode?: 'seller' | 'segments'
  readonly initialSampleSku?: string
  readonly onDirtyChange: (dirty: boolean) => void
  readonly onPreview: (rule: MappingRuleInput, samples: string[]) => Promise<RulePreviewResult>
  readonly onConflicts: (rule: MappingRuleInput) => Promise<RuleConflictResult>
  readonly onSave: (rule: MappingRuleInput) => Promise<void>
}) {
  const { t } = useTranslation()
  const [form] = Form.useForm<MappingRuleInput>()
  const [preview, setPreview] = useState<RulePreviewResult>()
  const [conflicts, setConflicts] = useState<RuleConflictResult>()
  const [acknowledged, setAcknowledged] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [sampleSku, setSampleSku] = useState<string>()
  const [previewError, setPreviewError] = useState<string>()
  const [skuMode, setSkuMode] = useState<'seller' | 'segments'>(() =>
    rule?.segmentRole === undefined
      ? initialSkuMode
      : isSellerMappingRule(rule)
        ? 'seller'
        : 'segments',
  )
  const [sellerScope, setSellerScope] = useState<'asin' | 'all'>(() =>
    isSellerMappingRule(rule) && !rule?.asin ? 'all' : 'asin',
  )
  const [adsEnabled, setAdsEnabled] = useState(Boolean(rule?.amazonAdsEffectiveFrom))
  const sellerMode = type === 'skuNormalize' && skuMode === 'seller'
  const showSegmentGuide = type === 'skuNormalize' && !sellerMode
  const sampleValue = sampleSku ?? initialSampleSku
  const sampleSegments = showSegmentGuide
    ? sampleValue.trim().toUpperCase().split('-').filter(Boolean)
    : []
  const productTypeGroupId = Form.useWatch('productTypeGroupId', form)
  const outputAction = Form.useWatch('outputAction', form)
  const segmentIndex = Form.useWatch('segmentIndex', form)
  const segmentRole = Form.useWatch('segmentRole', form)
  const semanticRole = Form.useWatch('semanticRole', form)
  const matchType = Form.useWatch('matchType', form)
  const isRegex = matchType === 'REGEX'
  const sellerMapping =
    sellerMode ||
    (type === 'skuNormalize' && isSellerMappingRule({ outputAction, segmentIndex, segmentRole }))
  const activeRule = Boolean(rule?.id && rule.status === 'ACTIVE')
  const activeSellerRule = type === 'skuNormalize' && activeRule && isSellerMappingRule(rule)
  const sellerSaveLocked = activeSellerRule || (activeRule && sellerMapping)

  const markChanged = () => {
    setDirty(true)
    setPreview(undefined)
    setConflicts(undefined)
    setAcknowledged(false)
    setPreviewError(undefined)
    onDirtyChange(true)
  }

  const applyRegexPreset = (preset: RegexPreset) => {
    form.setFieldsValue({
      matchType: 'REGEX',
      matchValues: [preset.pattern],
      normalizedValue: preset.normalizedValue,
      ...(preset.semanticRole ? { semanticRole: preset.semanticRole } : {}),
    })
    if (preset.sample) {
      setSampleSku(preset.sample)
    }
    setDirty(true)
    onDirtyChange(true)
  }
  const supportsSamplePreview = [
    'skuNormalize',
    'skuConfig',
    'semanticRules',
    'valueAliases',
  ].includes(type)

  const exactConflict = Boolean(
    conflicts?.hasExactConflict ||
    conflicts?.errors?.length ||
    conflicts?.conflicts?.some((item) => item.severity === 'ERROR'),
  )
  const hasWarning = Boolean(
    conflicts?.warnings?.length ||
    conflicts?.conflicts?.some((item) => item.severity === 'WARNING'),
  )
  const displayedFields = (sellerMode ? sellerFields : fields[type]).filter((field) => {
    if (field.visibleWhen && outputAction !== field.visibleWhen.value) return false
    if (!field.sellerOnly) return true
    if (!sellerMapping) return false
    if (field.name === 'asin') return sellerScope === 'asin'
    if (field.name === 'ordersEffectiveFrom') return true
    return adsEnabled
  })
  const referenceOptions = (name: string) => {
    const items =
      name === 'vendorId'
        ? vendors
        : name === 'internalTemplateId'
          ? internalTemplates.filter(
              (item) => !productTypeGroupId || item.productTypeGroup?.id === productTypeGroupId,
            )
          : name === 'productTypeGroupId'
            ? productTypeGroups
            : undefined
    return items?.map(({ id, code, name: label }) => ({
      value: id,
      label: code ? `${label} · ${code}` : label,
    }))
  }

  const rulePayload = async () => {
    const formValues = await form.validateFields()
    const values: MappingRuleInput = {
      ...initialValues(type, rule),
      ...scopeValues(rule),
      ...normalizeValues(type, formValues),
      ...(sellerMode ? sellerParameters : {}),
    }
    if (type !== 'skuNormalize') return values
    if (isSellerMappingRule(values)) {
      values.asin =
        sellerScope === 'asin'
          ? String(formValues.asin ?? '')
              .trim()
              .toUpperCase() || null
          : null
      values.amazonAdsCampaignId = adsEnabled
        ? String(form.getFieldValue('amazonAdsCampaignId') ?? '').trim() || null
        : null
      values.ordersEffectiveFrom = formValues.ordersEffectiveFrom || null
      values.amazonAdsEffectiveFrom = adsEnabled ? formValues.amazonAdsEffectiveFrom || null : null
      values.appliesWhenValues = (values.appliesWhenValues as string[] | undefined)?.map((code) =>
        code.toUpperCase(),
      )
      values.replacementValue = String(values.replacementValue ?? '')
        .trim()
        .toUpperCase()
      if (!rule?.id) values.status = 'INACTIVE'
    } else if (isSellerMappingRule(rule)) {
      values.asin = null
      values.amazonAdsCampaignId = null
      values.ordersEffectiveFrom = null
      values.amazonAdsEffectiveFrom = null
    }
    return values
  }

  const can = useActionAccess()
  const canPreview = can('MAPPING:PREVIEW_RULE', true) && can('MAPPING:CHECK_CONFLICTS', true)
  const save = async () => {
    setPreviewError(undefined)
    const values = await rulePayload()
    const [nextPreview, nextConflicts] = await Promise.all([
      onPreview(values, []),
      onConflicts(values),
    ])
    setPreview(nextPreview)
    setConflicts(nextConflicts)
    const hasExactConflict = Boolean(
      nextConflicts.hasExactConflict ||
      nextConflicts.errors?.length ||
      nextConflicts.conflicts?.some((item) => item.severity === 'ERROR'),
    )
    const hasWarning = Boolean(
      nextConflicts.warnings?.length ||
      nextConflicts.conflicts?.some((item) => item.severity === 'WARNING'),
    )
    if (hasExactConflict || (hasWarning && !acknowledged)) return
    await onSave(values)
    setPreview(undefined)
    setConflicts(undefined)
    setAcknowledged(false)
    setDirty(false)
    onDirtyChange(false)
  }

  const inspectSkuCleanup = async () => {
    setPreviewError(undefined)
    const values = await rulePayload()
    const sample = sampleValue.trim()
    const [nextPreview, nextConflicts] = await Promise.all([
      onPreview(values, sample ? [sample] : []),
      onConflicts(values),
    ])
    setPreview(nextPreview)
    setConflicts(nextConflicts)
    setAcknowledged(false)
  }

  const renderField = (field: Field) => {
    const isRegexField =
      isRegex && (field.name === 'matchValues' || field.name === 'normalizedValue')
    const extraHelp = isRegexField
      ? field.name === 'matchValues'
        ? t('mapping.help.regexValuesHelp')
        : t('mapping.help.regexNormalizedHelp')
      : field.helpKey
        ? t(field.helpKey)
        : undefined
    const placeholder = isRegexField
      ? field.name === 'matchValues'
        ? '^size\\s+(.+)$'
        : '$1'
      : undefined

    const required =
      field.required ||
      (field.sellerOnly && (field.name === 'asin' || field.name === 'amazonAdsEffectiveFrom'))
    return (
      <Col key={field.name} xs={24} md={12}>
        <Form.Item
          name={field.name}
          label={t(field.labelKey ?? `mapping.fields.${field.name}`)}
          {...(field.kind === 'segmentPosition'
            ? {
                getValueProps: (index: number | undefined) => ({
                  value: typeof index === 'number' ? index + 1 : undefined,
                }),
                getValueFromEvent: (position: number | null) =>
                  position == null ? undefined : position - 1,
              }
            : {})}
          rules={[
            ...(required ? [{ required: true }] : []),
            ...(field.name === 'asin' && field.sellerOnly
              ? [
                  {
                    transform: (value: unknown) => String(value ?? '').trim(),
                    pattern: /^[A-Z0-9]{10}$/i,
                    message: t('mapping.sellerMapping.invalidAsin'),
                  },
                ]
              : []),
          ]}
          extra={extraHelp}
        >
          {field.kind === 'sellerSources' && employeeOptions.length ? (
            <Select
              mode="tags"
              tokenSeparators={[',']}
              showSearch={{ filterOption: matchesEmployee }}
              options={employeeOptions}
            />
          ) : field.kind === 'sellerTarget' && employeeOptions.length ? (
            <AutoComplete options={employeeOptions} filterOption={matchesEmployee} allowClear />
          ) : referenceOptions(field.name) ? (
            <Select
              allowClear={!field.required}
              showSearch
              optionFilterProp="label"
              options={referenceOptions(field.name)}
            />
          ) : field.kind === 'select' ? (
            <Select
              options={field.options?.map((value) => ({
                value,
                label:
                  field.name === 'segmentRole'
                    ? t(`mapping.semanticRoles.${value}`, { defaultValue: value })
                    : field.name === 'outputAction'
                      ? t(`mapping.skuSegments.actions.${value}`, { defaultValue: value })
                      : value,
              }))}
            />
          ) : field.kind === 'segmentPosition' ? (
            <InputNumber min={1} precision={0} style={{ width: '100%' }} />
          ) : field.kind === 'tags' ? (
            <Select mode="tags" tokenSeparators={[',']} placeholder={placeholder} />
          ) : field.kind === 'date' ? (
            <DateTimePicker allowClear disabled={!canWrite || activeSellerRule} mode="date" />
          ) : (
            <Input placeholder={placeholder} />
          )}
        </Form.Item>
      </Col>
    )
  }

  const sampleControls = (
    <div className={styles.sampleSkuRow}>
      <Form.Item
        className={styles.sampleSkuField}
        label={t(
          type === 'semanticRules'
            ? 'mapping.fields.sampleLabel'
            : `mapping.fields.${type === 'skuNormalize' ? 'sampleSku' : 'sampleValue'}`,
        )}
        htmlFor="mapping-rule-sample-sku"
        extra={type === 'semanticRules' ? t('mapping.help.semanticSampleLabel') : undefined}
      >
        <Input
          id="mapping-rule-sample-sku"
          value={sampleValue}
          placeholder={
            type === 'semanticRules'
              ? semanticSamplePlaceholder(semanticRole)
              : showSegmentGuide
                ? 'J2605-ACO-13132'
                : undefined
          }
          onChange={(event) => {
            setSampleSku(event.target.value)
            setPreview(undefined)
          }}
        />
      </Form.Item>
      {canWrite && canPreview ? (
        <Button
          className={styles.previewBtn}
          onClick={() =>
            void inspectSkuCleanup().catch((error) =>
              setPreviewError(normalizeApiError(error).message),
            )
          }
        >
          {t('mapping.actions.previewChanges')}
        </Button>
      ) : null}
    </div>
  )

  return (
    <div className={styles.container}>
      {!canWrite ? (
        <Alert
          type="info"
          showIcon
          title={t('mapping.states.selectContext')}
          style={{ marginBottom: 16 }}
        />
      ) : null}
      {sellerSaveLocked ? (
        <Alert type="info" showIcon title={t('mapping.sellerMapping.disableBeforeEditing')} />
      ) : null}

      {/* Rule-type specific fields card */}
      <div className={styles.formCard}>
        <div className={styles.cardHeader}>
          <span className={styles.cardTitle}>
            <SlidersOutlined />
            {t('mapping.sections.ruleFields', { defaultValue: 'Rule Definition' })}
          </span>
        </div>

        <Form
          form={form}
          disabled={!canWrite || activeSellerRule}
          layout="vertical"
          initialValues={initialValues(type, rule)}
          onValuesChange={markChanged}
        >
          {type === 'skuNormalize' && !rule?.id ? (
            <Form.Item>
              <Segmented
                aria-label={t('mapping.sellerMapping.ruleMode')}
                value={skuMode}
                options={[
                  { label: t('mapping.sellerMapping.transferMode'), value: 'seller' },
                  { label: t('mapping.sellerMapping.segmentMode'), value: 'segments' },
                ]}
                onChange={(value: 'seller' | 'segments') => {
                  setSkuMode(value)
                  markChanged()
                }}
              />
            </Form.Item>
          ) : null}
          {showSegmentGuide ? (
            <div className={styles.segmentGuide}>
              {sampleControls}
              <Typography.Text type="secondary">
                {t('mapping.skuSegments.sampleHelp')}
              </Typography.Text>
              {sampleSegments.length ? (
                <Flex gap={8} wrap>
                  {sampleSegments.map((value, index) => {
                    const position = index + 1
                    return (
                      <Button
                        key={position}
                        size="small"
                        type={segmentIndex === index ? 'primary' : 'default'}
                        aria-pressed={segmentIndex === index}
                        onClick={() => {
                          form.setFieldValue('segmentIndex', index)
                          markChanged()
                        }}
                      >
                        {t('mapping.skuSegments.part', { position, value })}
                      </Button>
                    )
                  })}
                </Flex>
              ) : null}
            </div>
          ) : null}
          {isRegex && (
            <div className={styles.regexPresetsCard}>
              <div className={styles.presetsTitle}>
                <ThunderboltOutlined />
                <span>{t('mapping.help.regexPresetsTitle')}</span>
              </div>
              <div className={styles.presetsTags}>
                {REGEX_PRESETS.map((preset) => (
                  <Tag
                    key={preset.key}
                    data-tone="accent"
                    className={styles.presetTag}
                    onClick={() => applyRegexPreset(preset)}
                  >
                    ⚡ {t(`mapping.help.${preset.labelKey}`)}
                  </Tag>
                ))}
              </div>
              <Alert
                type="info"
                showIcon
                className={styles.regexTipAlert}
                title={t('mapping.help.regexHelpTip')}
              />
            </div>
          )}
          <Row gutter={[16, 0]}>
            {displayedFields
              .filter((field) => !field.advanced && !field.sellerOnly)
              .map(renderField)}
          </Row>
          {sellerMapping ? (
            <>
              <Form.Item label={t('mapping.sellerMapping.scope')} htmlFor="seller-sku-scope">
                <Radio.Group
                  id="seller-sku-scope"
                  value={sellerScope}
                  onChange={(event) => {
                    setSellerScope(event.target.value)
                    markChanged()
                  }}
                  options={[
                    { value: 'asin', label: t('mapping.sellerMapping.singleAsin') },
                    { value: 'all', label: t('mapping.sellerMapping.allSkus') },
                  ]}
                />
              </Form.Item>
              <Row gutter={[16, 0]}>
                {displayedFields
                  .filter((field) => field.name === 'asin' || field.name === 'ordersEffectiveFrom')
                  .map(renderField)}
              </Row>
              <Form.Item label={t('mapping.sellerMapping.applyAds')} htmlFor="seller-apply-ads">
                <Switch
                  id="seller-apply-ads"
                  checked={adsEnabled}
                  onChange={(checked) => {
                    setAdsEnabled(checked)
                    markChanged()
                  }}
                />
              </Form.Item>
              {adsEnabled ? (
                <Row gutter={[16, 0]}>
                  {displayedFields
                    .filter((field) => field.name === 'amazonAdsEffectiveFrom')
                    .map(renderField)}
                </Row>
              ) : null}
            </>
          ) : null}
          {displayedFields.some((field) => field.advanced) ? (
            <Collapse
              ghost
              defaultActiveKey={sellerMapping && rule?.amazonAdsCampaignId ? ['conditions'] : []}
              style={{ marginTop: 8 }}
              items={[
                {
                  key: 'conditions',
                  label: t(
                    sellerMapping
                      ? 'mapping.sellerMapping.oneCampaign'
                      : 'mapping.sections.additionalConditions',
                  ),
                  forceRender: sellerMapping,
                  children: (
                    <Row gutter={[16, 0]}>
                      {displayedFields.filter((field) => field.advanced).map(renderField)}
                    </Row>
                  ),
                },
              ]}
            />
          ) : null}
        </Form>
      </div>

      {supportsSamplePreview && (!showSegmentGuide || preview || conflicts || previewError) ? (
        <div className={styles.formCard}>
          {!sellerMode && !showSegmentGuide ? (
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>
                <ExperimentOutlined />
                {t('mapping.sections.testSample', { defaultValue: 'Test Rule with Sample SKU' })}
              </span>
            </div>
          ) : null}
          {sellerMode ? (
            <Collapse
              ghost
              items={[
                {
                  key: 'sample',
                  label: t('mapping.sections.testSample'),
                  children: <Form layout="vertical">{sampleControls}</Form>,
                },
              ]}
            />
          ) : !showSegmentGuide ? (
            <Form layout="vertical">{sampleControls}</Form>
          ) : null}
          {previewError ? (
            <Alert type="error" showIcon title={previewError} style={{ marginTop: 12 }} />
          ) : null}
          {preview || conflicts ? (
            <div style={{ marginTop: 14 }}>
              <RuleImpactSamples conflicts={conflicts} preview={preview} />
            </div>
          ) : null}
        </div>
      ) : null}

      {!supportsSamplePreview && previewError ? (
        <Alert type="error" showIcon title={previewError} style={{ marginBottom: 12 }} />
      ) : null}
      {!supportsSamplePreview && (preview || conflicts) ? (
        <RuleImpactSamples conflicts={conflicts} preview={preview} />
      ) : null}

      {/* Conflict ack */}
      {hasWarning && !exactConflict ? (
        <Checkbox
          checked={acknowledged}
          onChange={(event) => setAcknowledged(event.target.checked)}
          style={{ marginTop: 8 }}
        >
          {t('mapping.actions.acknowledge')}
        </Checkbox>
      ) : null}

      {/* Actions */}
      <div className={styles.actionBar}>
        <div>
          {dirty ? (
            <Typography.Text type="warning" style={{ fontSize: 12 }}>
              ● {t('mapping.feedback.unsaved')}
            </Typography.Text>
          ) : null}
        </div>
        {canWrite && canPreview ? (
          <Button
            disabled={sellerSaveLocked}
            type="primary"
            loading={saving}
            className={styles.saveBtn}
            onClick={() =>
              void save().catch((error) => setPreviewError(normalizeApiError(error).message))
            }
          >
            {t('mapping.actions.saveRule')}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
