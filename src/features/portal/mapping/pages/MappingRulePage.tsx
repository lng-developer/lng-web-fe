import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useRouteLoaderData, useSearchParams } from 'react-router-dom'
import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Card, Flex, Select, Space, Typography } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import { loadEmployeeProfiles } from '@/features/hr/api/hrApi'
import { getListingOptions } from '@/features/portal/catalog/api/catalogApi'
import { listVendors } from '@/features/portal/vendors/api/vendorApi'
import { normalizeApiError } from '@/shared/api'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { DetailModal, FeedbackAlert, humanizeCode, StatusTag, useFeedbackToast } from '@/shared/ui'

import {
  createMappingRule,
  findMappingRuleConflicts,
  type MappingRule,
  type MappingRuleInput,
  previewMappingRule,
  recheckOrderItem,
  updateMappingRule,
} from '../api/mappingApi'
import { mappingKeys } from '../api/mappingKeys'
import { RuleEditorPanel } from '../components/RuleEditorPanel'
import { RuleHistoryModal } from '../components/RuleHistoryModal'
import { RuleInventoryPanel } from '../components/RuleInventoryPanel'
import {
  type SellerMappingAction,
  SellerMappingActivationModal,
} from '../components/SellerMappingActivationModal'
import { useAuthorableShopsQuery, useMappingRulesQuery, useOrderItemPreviewQuery } from '../hooks'
import {
  getMappingRulePage,
  type MappingRulePageKey,
  safeMappingReturnTo,
} from '../model/mappingPageConfig'
import { isSellerMappingRule } from '../model/sellerMappingRule'
import styles from './MappingWorkspacePage.module.scss'

export function MappingRulePage({ pageKey }: { readonly pageKey: MappingRulePageKey }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const page = getMappingRulePage(pageKey)
  const loadedAccount = useRouteLoaderData('workspace') as CurrentAccount | undefined
  const permissions = useMemo(
    () =>
      loadedAccount
        ? [
            ...loadedAccount.permissions,
            ...loadedAccount.scopes.flatMap((scope) => scope.permissions),
          ]
        : [],
    [loadedAccount],
  )
  const can = useActionAccess()
  const legacyWrite = permissions.includes('MAPPING:WRITE')
  const resource = {
    skuNormalize: 'SKU_NORMALIZE_RULES',
    skuConfig: 'SKU_CONFIG_RULES',
    semanticRules: 'SEMANTIC_RULES',
    valueAliases: 'VALUE_ALIASES',
    vendorRouting: 'VENDOR_ROUTING_RULES',
  }[page.ruleType]
  const canCreate = can(resource + ':CREATE', legacyWrite)
  const canWrite = canCreate || can(resource + ':UPDATE', legacyWrite)
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  const orderItemId = searchParams.get('orderItemId') || undefined
  const returnTo = safeMappingReturnTo(searchParams.get('returnTo'))
  const contextConfigCode = searchParams.get('configCode') || undefined
  const [shopId, setShopId] = useState<string>()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>()
  const [rulePage, setRulePage] = useState(1)
  const [rulePageSize, setRulePageSize] = useState(DEFAULT_PAGE_SIZE)
  const [selectedRule, setSelectedRule] = useState<MappingRule>()
  const [creating, setCreating] = useState(Boolean(orderItemId))
  const [historyRule, setHistoryRule] = useState<MappingRule>()
  const [sellerAction, setSellerAction] = useState<SellerMappingAction>()
  const editorOpen = creating || Boolean(selectedRule)

  const deferredSearch = useDeferredValue(search)
  const ruleParams = useMemo(
    () => ({ shopId, q: deferredSearch, status, page: rulePage, limit: rulePageSize }),
    [deferredSearch, rulePage, rulePageSize, shopId, status],
  )
  const rules = useMappingRulesQuery(page.ruleType, ruleParams, {
    enabled: can(resource + ':LIST', true),
  })
  const shops = useAuthorableShopsQuery({ enabled: can('MAPPING:LOOKUP_SHOPS', canWrite) })
  const catalogOptions = useQuery({
    queryKey: ['portal', 'catalog', 'listing-options'],
    queryFn: getListingOptions,
    enabled:
      can('LISTINGS:LOOKUP', true) &&
      ['skuConfig', 'semanticRules', 'vendorRouting'].includes(page.ruleType),
    retry: false,
  })
  const vendors = useQuery({
    queryKey: ['portal', 'vendors', { status: 'ACTIVE', limit: 100 }],
    queryFn: () => listVendors({ status: 'ACTIVE', limit: 100 }),
    enabled: can('VENDORS:LIST', true) && page.ruleType === 'vendorRouting',
    retry: false,
  })
  const employeeOptions = useQuery({
    queryKey: ['portal', 'mapping', 'employee-options'],
    queryFn: async ({ signal }) => {
      const first = await loadEmployeeProfiles(false, signal)
      const remaining = await Promise.all(
        Array.from({ length: Math.max(0, first.pagination.totalPages - 1) }, (_, index) =>
          loadEmployeeProfiles(false, signal, index + 2),
        ),
      )
      return [first, ...remaining].flatMap(({ items }) =>
        items.flatMap(({ employeeCode, fullName }) =>
          employeeCode
            ? [
                {
                  value: employeeCode,
                  label: fullName ? fullName + ' · ' + employeeCode : employeeCode,
                },
              ]
            : [],
        ),
      )
    },
    enabled:
      page.ruleType === 'skuNormalize' &&
      editorOpen &&
      canWrite &&
      Boolean(
        loadedAccount?.permissions.some((permission) =>
          [
            'HR_EMPLOYEES:READ',
            'HR_EMPLOYEES:WRITE',
            'HR_CALENDAR:READ',
            'HR_CALENDAR:WRITE',
            'HR_SCHEDULE:READ',
            'HR_SCHEDULE:WRITE',
            'HR_ATTENDANCE:READ',
            'HR_ATTENDANCE:MANAGE',
          ].includes(permission),
        ),
      ),
    staleTime: 60_000,
    retry: false,
  })
  const originPreview = useOrderItemPreviewQuery(orderItemId)
  const notifyError = useCallback(
    (error: unknown) =>
      toast('error', t('mapping.feedback.actionFailed'), normalizeApiError(error).message),
    [t, toast],
  )
  const saveRule = useMutation({
    mutationFn: (input: MappingRuleInput) =>
      selectedRule
        ? updateMappingRule(page.ruleType, selectedRule.id, input)
        : createMappingRule(page.ruleType, input),
    onSuccess: async (savedRule) => {
      setSelectedRule(undefined)
      setCreating(false)
      await queryClient.invalidateQueries({ queryKey: mappingKeys.rulesRoot(page.ruleType) })
      toast('success', t('mapping.feedback.ruleSaved'))
      if (!orderItemId || (isSellerMappingRule(savedRule) && savedRule.status === 'INACTIVE')) {
        return
      }
      const result = await recheckOrderItem(orderItemId)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: mappingKeys.preview(orderItemId) }),
        queryClient.invalidateQueries({ queryKey: mappingKeys.unmatchedRoot() }),
        queryClient.invalidateQueries({ queryKey: mappingKeys.summaryRoot() }),
      ])
      const status = result.plan?.status
      if (result.ready || status === 'READY' || status === 'CONFIRMED') navigate(returnTo)
      else toast('success', t('mapping.feedback.itemRechecked'))
    },
    onError: notifyError,
  })
  const contextRule = useMemo<MappingRule | undefined>(() => {
    if (!creating) return undefined
    const configCode = contextConfigCode ?? originPreview.data?.skuMapping?.configCode
    const productTypeGroupId = originPreview.data?.productTypeGroup?.id
    return {
      id: '',
      ...(shopId ? { shopId } : {}),
      ...(configCode && page.ruleType === 'skuConfig' ? { configCode } : {}),
      ...(productTypeGroupId && page.ruleType === 'skuConfig' ? { productTypeGroupId } : {}),
    }
  }, [
    contextConfigCode,
    creating,
    originPreview.data?.productTypeGroup?.id,
    originPreview.data?.skuMapping?.configCode,
    page.ruleType,
    shopId,
  ])
  const referenceLabels = useMemo(
    () => ({
      productGroups: Object.fromEntries(
        (catalogOptions.data?.productTypeGroups ?? []).map(({ id, code, name }) => [
          id,
          code ? `${name} · ${code}` : name,
        ]),
      ),
      templates: Object.fromEntries(
        (catalogOptions.data?.internalTemplates ?? []).map(({ id, code, name }) => [
          id,
          code ? `${name} · ${code}` : name,
        ]),
      ),
      vendors: Object.fromEntries(
        (vendors.data?.items ?? []).map(({ id, code, name }) => [
          id,
          code ? `${name} · ${code}` : name,
        ]),
      ),
    }),
    [catalogOptions.data, vendors.data],
  )

  const shopOptions = useMemo(
    () =>
      (shops.data?.items ?? []).map((shop) => ({
        value: shop.id,
        label: shop.name || shop.code || t('mapping.states.unavailable'),
      })),
    [shops.data?.items, t],
  )

  const handleCreateRule = useCallback(() => {
    setSelectedRule(undefined)
    setCreating(true)
  }, [setCreating, setSelectedRule])

  const handleSelectRule = useCallback(
    (rule: MappingRule) => {
      setSelectedRule(rule)
      setCreating(false)
    },
    [setCreating, setSelectedRule],
  )

  const handleCloseDrawer = useCallback(() => {
    setCreating(false)
    setSelectedRule(undefined)
  }, [setCreating, setSelectedRule])

  const statusMutationKey = [...mappingKeys.rulesRoot(page.ruleType), 'toggle-status']
  const { mutate: toggleRuleStatus } = useMutation({
    mutationKey: statusMutationKey,
    mutationFn: (rule: MappingRule) =>
      updateMappingRule(page.ruleType, rule.id, {
        status: rule.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
      }),
    onSuccess: async (_, rule) => {
      await queryClient.invalidateQueries({ queryKey: mappingKeys.rulesRoot(page.ruleType) })
      toast(
        'success',
        rule.status === 'ACTIVE'
          ? t('mapping.feedback.ruleDisabled')
          : t('mapping.feedback.ruleEnabled'),
      )
    },
    onError: notifyError,
  })
  const savingStatusIds = useMutationState({
    filters: { mutationKey: statusMutationKey, status: 'pending', exact: true },
    select: ({ state }) => (state.variables as MappingRule).id,
  })
  const handleRuleToggle = useCallback(
    (rule: MappingRule) => {
      if (
        page.ruleType === 'skuNormalize' &&
        rule.status !== 'ACTIVE' &&
        isSellerMappingRule(rule)
      ) {
        setSellerAction({ rule, mode: 'preview' })
      } else {
        toggleRuleStatus(rule)
      }
    },
    [page.ruleType, toggleRuleStatus, setSellerAction],
  )
  const handleBackfill = useCallback(
    (rule: MappingRule) => {
      setSellerAction({ rule, mode: 'backfill' })
    },
    [setSellerAction],
  )
  const handleSellerActivated = (rule: MappingRule) => {
    setSellerAction({ rule, mode: 'backfill' })
    void queryClient.invalidateQueries({ queryKey: mappingKeys.rulesRoot('skuNormalize') })
    toast('success', t('mapping.feedback.ruleEnabled'))
  }

  return (
    <Flex vertical gap={16} className={styles.rulePage}>
      {rules.error || originPreview.error ? (
        <FeedbackAlert type="error" title={t('mapping.feedback.loadFailed')} />
      ) : null}
      <Card
        size="small"
        className={styles.ruleCard}
        title={
          <Space size={8}>
            <span>{t('mapping.sections.rules')}</span>
            {rules.data ? (
              <Badge
                count={rules.data.pagination.total}
                showZero
                data-tone="accent"
                style={{ fontSize: 11 }}
              />
            ) : null}
          </Space>
        }
      >
        <RuleInventoryPanel
          canReadGlobalBackfill={can(
            'SKU_NORMALIZE_RULES:READ_BACKFILL',
            Boolean(loadedAccount?.permissions.includes('MAPPING:READ')),
            { scopeType: 'global' },
          )}
          canWrite={legacyWrite}
          resource={resource}
          shopFilter={
            <Select
              allowClear
              style={{ width: '100%' }}
              placeholder={t('mapping.context.allShops')}
              loading={shops.isLoading}
              value={shopId}
              options={shopOptions}
              onChange={(value) => {
                setRulePage(1)
                setShopId(value)
              }}
            />
          }
          loading={rules.isLoading}
          references={referenceLabels}
          rules={rules.data?.items ?? []}
          savingStatusIds={savingStatusIds}
          pagination={{
            current: rulePage,
            pageSize: rulePageSize,
            total: rules.data?.pagination.total ?? 0,
            onChange: (nextPage, nextPageSize) => {
              setRulePage(nextPage)
              setRulePageSize(nextPageSize)
            },
          }}
          search={search}
          status={status}
          type={page.ruleType}
          onCreate={handleCreateRule}
          onBackfill={handleBackfill}
          onHistory={setHistoryRule}
          onSearchChange={(value) => {
            setRulePage(1)
            setSearch(value)
          }}
          onSelect={handleSelectRule}
          onStatusChange={(value) => {
            setRulePage(1)
            setStatus(value)
          }}
          onToggleStatus={handleRuleToggle}
        />
      </Card>
      {/* Rule Editor — Modal */}
      <DetailModal
        destroyOnClose
        open={editorOpen}
        width="min(860px, 92vw)"
        drawerWidth="min(840px, 65vw)"
        onClose={handleCloseDrawer}
        title={
          <Space size={8}>
            <span>
              {creating ? t('mapping.actions.createRule') : t('mapping.sections.ruleEditor')}
            </span>
            {selectedRule?.status ? (
              <StatusTag status={selectedRule.status === 'ACTIVE' ? 'operational' : 'draft'}>
                {humanizeCode(selectedRule.status)}
              </StatusTag>
            ) : null}
          </Space>
        }
        footer={null}
      >
        {orderItemId ? (
          <div
            style={{
              marginBottom: 12,
              padding: '8px 12px',
              background: 'var(--ant-color-info-bg)',
              borderRadius: 8,
              border: '1px solid var(--ant-color-info-border)',
            }}
          >
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t('mapping.context.contextOrderItem')}
            </Typography.Text>
            <br />
            <Typography.Text strong>
              {originPreview.data?.skuMapping?.configCode || orderItemId}
            </Typography.Text>
          </div>
        ) : null}
        <RuleEditorPanel
          key={`${page.ruleType}:${selectedRule?.id ?? contextConfigCode ?? 'new'}:${contextRule?.productTypeGroupId ?? ''}`}
          canWrite={
            selectedRule
              ? can(
                  resource + ':UPDATE',
                  legacyWrite,
                  selectedRule.shopId
                    ? { scopeType: 'shop', scopeId: selectedRule.shopId }
                    : { scopeType: 'global' },
                )
              : canCreate
          }
          rule={selectedRule ?? contextRule}
          type={page.ruleType}
          saving={saveRule.isPending}
          employeeOptions={employeeOptions.data}
          initialSkuMode={orderItemId ? 'segments' : 'seller'}
          productTypeGroups={catalogOptions.data?.productTypeGroups}
          internalTemplates={catalogOptions.data?.internalTemplates}
          vendors={vendors.data?.items}
          initialSampleSku={originPreview.data?.skuNormalization?.originalSku ?? undefined}
          onDirtyChange={() => undefined}
          onPreview={(rule, samples) =>
            previewMappingRule({
              ruleType: page.ruleType,
              rule,
              samples,
            })
          }
          onConflicts={(rule) =>
            findMappingRuleConflicts({ ruleId: selectedRule?.id, ruleType: page.ruleType, rule })
          }
          onSave={(rule) => saveRule.mutateAsync(rule).then(() => undefined)}
        />
      </DetailModal>
      <RuleHistoryModal
        id={historyRule?.id}
        open={Boolean(historyRule)}
        type={page.ruleType}
        onClose={() => setHistoryRule(undefined)}
      />
      {sellerAction ? (
        <SellerMappingActivationModal
          key={sellerAction.rule.id}
          action={sellerAction}
          onActivated={handleSellerActivated}
          onClose={() => setSellerAction(undefined)}
          onEdit={(rule) => {
            setSellerAction(undefined)
            handleSelectRule(rule)
          }}
        />
      ) : null}
    </Flex>
  )
}

export default MappingRulePage
