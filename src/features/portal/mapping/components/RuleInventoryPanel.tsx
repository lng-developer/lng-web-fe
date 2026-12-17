import { type ReactNode, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { EditOutlined, HistoryOutlined, PlusOutlined, SyncOutlined } from '@ant-design/icons'
import type { TablePaginationConfig } from 'antd'
import { Button, Flex, Select, Space, Switch, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'

import { useActionAccess } from '@/shared/auth/permissions'
import { CoreDataTable } from '@/app/common/CoreDataTable'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { FormattedDateTime, SearchInput } from '@/shared/ui'

import type { MappingRule, MappingRuleType } from '../api/mappingApi'
import { isSellerMappingRule } from '../model/sellerMappingRule'

dayjs.extend(relativeTime)

export type RuleReferenceLabels = {
  productGroups?: Record<string, string>
  templates?: Record<string, string>
  vendors?: Record<string, string>
}

function ruleScope(rule: MappingRule) {
  return rule.shopId ? { scopeType: 'shop', scopeId: rule.shopId } : { scopeType: 'global' }
}

const emptyReferences: RuleReferenceLabels = {}

const ruleFields: Record<MappingRuleType, string[]> = {
  skuNormalize: [
    'appliesWhenValues',
    'replacementValue',
    'asin',
    'amazonAdsCampaignId',
    'segmentIndex',
    'segmentRole',
    'outputAction',
  ],
  skuConfig: ['configCode', 'platformProductType', 'productTypeGroupId', 'internalTemplateId'],
  semanticRules: ['semanticRole', 'matchValues', 'matchType', 'productTypeGroupId'],
  valueAliases: ['semanticRole', 'matchValues', 'normalizedValue', 'matchType'],
  vendorRouting: ['productTypeGroupId', 'vendorId', 'normalizedSize', 'normalizedColor'],
}

function displayValue(
  rule: MappingRule,
  field: string,
  refs: RuleReferenceLabels,
  fallback: string,
) {
  const value = rule[field]
  if (field === 'productTypeGroupId') return refs.productGroups?.[String(value)] ?? fallback
  if (field === 'internalTemplateId') return refs.templates?.[String(value)] ?? fallback
  if (field === 'vendorId') return refs.vendors?.[String(value)] ?? fallback
  if (field === 'segmentIndex' && typeof value === 'number') return String(value + 1)
  if (Array.isArray(value)) return value.join(', ') || fallback
  return value == null || value === '' ? fallback : String(value)
}

export function RuleInventoryPanel({
  resource,
  canReadGlobalBackfill,
  canWrite,
  shopFilter,
  loading,
  references,
  rules,
  savingStatusIds,
  pagination,
  search,
  status,
  type,
  onBackfill,
  onCreate,
  onHistory,
  onSearchChange,
  onSelect,
  onStatusChange,
  onToggleStatus,
}: {
  readonly resource?: string
  readonly canReadGlobalBackfill?: boolean
  readonly canWrite: boolean
  readonly shopFilter?: ReactNode
  readonly loading?: boolean
  readonly references?: RuleReferenceLabels
  readonly rules: MappingRule[]
  readonly savingStatusIds?: readonly string[]
  readonly pagination?: TablePaginationConfig
  readonly search: string
  readonly status?: 'ACTIVE' | 'INACTIVE'
  readonly type: MappingRuleType
  readonly onBackfill?: (rule: MappingRule) => void
  readonly onCreate: () => void
  readonly onHistory: (rule: MappingRule) => void
  readonly onSearchChange: (value: string) => void
  readonly onSelect: (rule: MappingRule) => void
  readonly onStatusChange: (value?: 'ACTIVE' | 'INACTIVE') => void
  readonly onToggleStatus: (rule: MappingRule) => void
}) {
  const { t } = useTranslation()
  const can = useActionAccess()
  const refs = references ?? emptyReferences
  const fallback = t('mapping.states.unavailable')
  const columns = useMemo<ColumnsType<MappingRule>>(
    () => [
      // Priority column
      {
        key: 'priority',
        title: '#',
        width: 56,
        align: 'center' as const,
        render: (_: unknown, rule) => (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {rule.priority ?? '—'}
          </Typography.Text>
        ),
      },
      // Dynamic fields
      ...ruleFields[type].map((field) => ({
        key: field,
        title: t(`mapping.fields.${field}`),
        ellipsis: true,
        render: (_: unknown, rule: MappingRule) => {
          const value = displayValue(rule, field, refs, fallback)
          const val =
            field === 'segmentRole' && rule.segmentRole
              ? t(`mapping.semanticRoles.${value}`, { defaultValue: value })
              : field === 'outputAction' && rule.outputAction
                ? t(`mapping.skuSegments.actions.${value}`, { defaultValue: value })
                : value
          return (
            <Tooltip title={val !== fallback ? val : undefined} placement="topLeft">
              <span style={{ fontSize: 13 }}>{val}</span>
            </Tooltip>
          )
        },
      })),
      // Status — inline Switch
      {
        key: 'status',
        title: t('mapping.fields.status'),
        width: 90,
        render: (_: unknown, rule) => {
          const activation =
            type === 'skuNormalize' && rule.status !== 'ACTIVE' && isSellerMappingRule(rule)
          const action = activation
            ? 'SKU_NORMALIZE_RULES:PREVIEW_ACTIVATION'
            : resource + ':UPDATE'
          if (!can(action, canWrite, ruleScope(rule))) return t(`mapping.states.${rule.status}`)
          return (
            <Switch
              size="small"
              checked={rule.status === 'ACTIVE'}
              loading={savingStatusIds?.includes(rule.id)}
              onChange={() => onToggleStatus(rule)}
              onClick={(_, e) => e.stopPropagation()}
              checkedChildren="ON"
              unCheckedChildren="OFF"
            />
          )
        },
      },
      // Updated At
      {
        key: 'updatedAt',
        title: t('mapping.fields.updatedAt'),
        width: 140,
        render: (_: unknown, rule) => <FormattedDateTime value={rule.updatedAt} />,
      },
      // Actions
      {
        key: 'actions',
        title: '',
        width: type === 'skuNormalize' ? 106 : 80,
        render: (_: unknown, rule) => (
          <Space size={0} onClick={(event) => event.stopPropagation()}>
            {onBackfill &&
            type === 'skuNormalize' &&
            can(
              'SKU_NORMALIZE_RULES:READ_BACKFILL',
              Boolean(rule.shopId || canReadGlobalBackfill),
              rule.shopId ? { scopeType: 'shop', scopeId: rule.shopId } : { scopeType: 'global' },
            ) &&
            rule.ordersEffectiveFrom &&
            isSellerMappingRule(rule) ? (
              <Tooltip title={t('mapping.sellerMapping.backfillTitle')}>
                <Button
                  type="text"
                  size="small"
                  icon={<SyncOutlined />}
                  aria-label={t('mapping.sellerMapping.backfillTitle')}
                  onClick={() => onBackfill(rule)}
                />
              </Tooltip>
            ) : null}
            {can(resource + ':UPDATE', canWrite, ruleScope(rule)) ? (
              <Tooltip title={t('mapping.actions.edit')}>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  aria-label={t('mapping.actions.edit')}
                  onClick={() => onSelect(rule)}
                />
              </Tooltip>
            ) : null}
            {can('MAPPING:READ_HISTORY', true, ruleScope(rule)) ? (
              <Tooltip title={t('mapping.actions.history')}>
                <Button
                  type="text"
                  size="small"
                  icon={<HistoryOutlined />}
                  aria-label={t('mapping.actions.history')}
                  onClick={() => onHistory(rule)}
                />
              </Tooltip>
            ) : null}
          </Space>
        ),
      },
    ],
    [
      can,
      resource,
      canReadGlobalBackfill,
      canWrite,
      fallback,
      onBackfill,
      onHistory,
      onSelect,
      onToggleStatus,
      refs,
      savingStatusIds,
      t,
      type,
    ],
  )

  return (
    <Flex
      vertical
      gap={12}
      style={{
        display: 'grid',
        gridTemplateRows: 'auto minmax(0, 1fr)',
        height: '100%',
        minHeight: 0,
      }}
    >
      {/* Filter bar */}
      <Flex gap={10} wrap="wrap" align="center">
        {shopFilter ? <div style={{ flex: '0 0 200px' }}>{shopFilter}</div> : null}
        <div style={{ flex: '1 1 280px', minWidth: 0 }}>
          <SearchInput
            aria-label={t('mapping.filters.searchRules')}
            placeholder={t('mapping.filters.searchRules')}
            value={search}
            onSearchChange={onSearchChange}
          />
        </div>
        <Select
          allowClear
          size="middle"
          aria-label={t('mapping.filters.status')}
          style={{ width: 140 }}
          placeholder={t('mapping.filters.status')}
          value={status}
          options={[
            { value: 'ACTIVE', label: t('mapping.states.active') },
            { value: 'INACTIVE', label: t('mapping.states.inactive') },
          ]}
          onChange={onStatusChange}
        />
        {can(resource + ':CREATE', canWrite) ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={onCreate}>
            {t('mapping.actions.createRule')}
          </Button>
        ) : null}
      </Flex>

      {/* Rule table */}
      <CoreDataTable
        fillViewport
        rowKey="id"
        size="small"
        loading={loading}
        columns={columns}
        dataSource={rules}
        emptyText={t('mapping.states.noRules')}
        pagination={pagination ?? { pageSize: DEFAULT_PAGE_SIZE, showSizeChanger: false }}
        scroll={{ x: 960 }}
        rowClassName={(rule) => (rule.status === 'INACTIVE' ? 'opacity-50' : 'cursor-pointer')}
        onRow={(rule) => ({ onClick: () => onSelect(rule) })}
      />
    </Flex>
  )
}
