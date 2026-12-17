import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Descriptions, Modal, Space, Spin } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import { keepPollingActivity, syncPollingActivity, useActivityStore } from '@/shared/activity'
import { normalizeApiError } from '@/shared/api'
import { extractApiErrorMessage } from '@/shared/api/apiError'
import i18nInstance from '@/shared/i18n/i18n'

import {
  activateSellerMapping,
  getSellerMappingBackfill,
  type MappingRule,
  previewSellerMappingActivation,
  type SellerMappingBackfill,
} from '../api/mappingApi'
import { mappingKeys } from '../api/mappingKeys'

function syncSellerBackfillActivity(
  ruleId: string,
  toSeller: string,
  result: SellerMappingBackfill,
  fromBackgroundPoller = false,
) {
  const active = result.status === 'PENDING' || result.status === 'RUNNING'
  const failed = result.status === 'FAILED'
  const processed = result.ordersProcessed + result.financeProcessed + result.adsProcessed
  syncPollingActivity({
    id: `seller-mapping-backfill-${ruleId}`,
    kind: 'batch',
    title: toSeller
      ? `${i18nInstance.t('activity.batchSellerMappingBackfill')} · ${toSeller}`
      : i18nInstance.t('activity.batchSellerMappingBackfill'),
    status: active ? 'running' : failed ? 'error' : 'done',
    percent: null,
    detail:
      processed > 0
        ? `${i18nInstance.t('mapping.sellerMapping.orders')}: ${result.ordersProcessed} · ${i18nInstance.t('mapping.sellerMapping.finance')}: ${result.financeProcessed} · ${i18nInstance.t('mapping.sellerMapping.ads')}: ${result.adsProcessed}`
        : undefined,
    routeTo: '/portal/mapping',
    fromBackgroundPoller,
  })
}

export type SellerMappingAction = {
  rule: MappingRule
  mode: 'preview' | 'backfill'
}

export function SellerMappingActivationModal({
  action: { rule, mode },
  onActivated,
  onClose,
  onEdit,
}: {
  readonly action: SellerMappingAction
  readonly onActivated: (rule: MappingRule) => void
  readonly onClose: () => void
  readonly onEdit: (rule: MappingRule) => void
}) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const can = useActionAccess()
  const scope = rule.shopId ? { scopeType: 'shop', scopeId: rule.shopId } : { scopeType: 'global' }
  const canActivate = can('SKU_NORMALIZE_RULES:ACTIVATE', true, scope)
  const showingPreview = mode === 'preview'
  const missingDate = showingPreview && !rule.ordersEffectiveFrom
  const preview = useQuery({
    queryKey: mappingKeys.sellerActivationPreview(rule.id),
    queryFn: () => previewSellerMappingActivation(rule.id),
    enabled: showingPreview && !missingDate,
    retry: false,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  })
  const backfillKey = mappingKeys.sellerBackfill(rule.id)
  const backfill = useQuery({
    queryKey: backfillKey,
    queryFn: ({ signal }) => getSellerMappingBackfill(rule.id, signal),
    enabled: !showingPreview,
    refetchInterval: ({ state }) => {
      const status = state.data?.status
      return status === 'PENDING' || status === 'RUNNING' ? 2_000 : false
    },
  })
  const activate = useMutation({
    mutationFn: (previewId: string) => activateSellerMapping(rule.id, previewId),
    onSuccess: (updatedRule) => {
      queryClient.removeQueries({ queryKey: backfillKey, exact: true })
      onActivated(updatedRule)
    },
  })
  const handleClose = () => {
    if (!activate.isPending) onClose()
  }
  const confirm = () => {
    if (canActivate && preview.data && !preview.isFetching && !activate.isPending) {
      activate.mutate(preview.data.previewId)
    }
  }
  const error = showingPreview ? (activate.error ?? preview.error) : backfill.error
  const refresh = () => {
    if (showingPreview) {
      activate.reset()
      void preview.refetch()
    } else {
      void backfill.refetch()
    }
  }
  const fromSellers = Array.isArray(rule.appliesWhenValues)
    ? rule.appliesWhenValues.join(', ')
    : String(rule.appliesWhenValues ?? '')
  const toSeller = String(rule.replacementValue ?? '')
  const data = preview.data
  const result = backfill.data

  useEffect(() => {
    if (showingPreview || !result) return
    syncSellerBackfillActivity(rule.id, toSeller, result)
  }, [result, rule.id, showingPreview, toSeller])

  useEffect(() => {
    if (showingPreview || !backfill.isError) return
    const { title, description } = extractApiErrorMessage(
      backfill.error,
      i18nInstance.t('activity.failed'),
    )
    syncPollingActivity({
      id: `seller-mapping-backfill-${rule.id}`,
      kind: 'batch',
      title: toSeller
        ? `${i18nInstance.t('activity.batchSellerMappingBackfill')} · ${toSeller}`
        : i18nInstance.t('activity.batchSellerMappingBackfill'),
      status: 'error',
      percent: null,
      detail: description || title,
      routeTo: '/portal/mapping',
    })
  }, [backfill.error, backfill.isError, rule.id, showingPreview, toSeller])

  useEffect(() => {
    if (showingPreview) return
    return () => {
      keepPollingActivity(
        `seller-mapping-backfill-${rule.id}`,
        async () => {
          const latest = await getSellerMappingBackfill(rule.id)
          if (latest) syncSellerBackfillActivity(rule.id, toSeller, latest, true)
          else useActivityStore.getState().dismissTask(`seller-mapping-backfill-${rule.id}`)
        },
        3_000,
      )
    }
  }, [rule.id, showingPreview, toSeller])

  return (
    <Modal
      open
      title={t(
        showingPreview
          ? 'mapping.sellerMapping.previewTitle'
          : 'mapping.sellerMapping.backfillTitle',
      )}
      onCancel={handleClose}
      closable={!activate.isPending}
      keyboard={!activate.isPending}
      mask={{ closable: !activate.isPending }}
      footer={[
        <Button key="close" disabled={activate.isPending} onClick={handleClose}>
          {t(showingPreview ? 'common.cancel' : 'common.close')}
        </Button>,
        missingDate ? (
          <Button key="edit" type="primary" onClick={() => onEdit(rule)}>
            {t('mapping.actions.edit')}
          </Button>
        ) : showingPreview ? (
          <Button
            key="activate"
            type="primary"
            disabled={!canActivate || !data || preview.isFetching || Boolean(error)}
            loading={activate.isPending}
            onClick={confirm}
          >
            {t('mapping.sellerMapping.enableAndBackfill')}
          </Button>
        ) : null,
      ]}
    >
      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
        {fromSellers && toSeller ? (
          <strong>
            {fromSellers} → {toSeller}
          </strong>
        ) : null}
        {missingDate ? (
          <Alert type="warning" showIcon title={t('mapping.sellerMapping.ordersDateRequired')} />
        ) : null}
        {error ? (
          <Alert
            type="error"
            showIcon
            title={normalizeApiError(error).message}
            action={
              <Button size="small" onClick={refresh}>
                {t(
                  showingPreview ? 'mapping.sellerMapping.refreshPreview' : 'mapping.actions.retry',
                )}
              </Button>
            }
          />
        ) : null}
        {(showingPreview ? preview.isLoading : backfill.isLoading) && <Spin size="small" />}
        {showingPreview && data ? (
          <>
            <Descriptions
              size="small"
              column={1}
              items={[
                ...(rule.asin
                  ? [{ key: 'asin', label: t('mapping.fields.asin'), children: rule.asin }]
                  : []),
                ...(rule.amazonAdsCampaignId && data.amazonAdsEffectiveFrom
                  ? [
                      {
                        key: 'campaignId',
                        label: t('mapping.fields.amazonAdsCampaignId'),
                        children: rule.amazonAdsCampaignId,
                      },
                    ]
                  : []),
                {
                  key: 'ordersEffectiveFrom',
                  label: t('mapping.fields.ordersEffectiveFrom'),
                  children: data.ordersEffectiveFrom,
                },
                {
                  key: 'amazonAdsEffectiveFrom',
                  label: t('mapping.fields.amazonAdsEffectiveFrom'),
                  children: data.amazonAdsEffectiveFrom ?? t('mapping.sellerMapping.adsDisabled'),
                },
                { key: 'orders', label: t('mapping.sellerMapping.orders'), children: data.orders },
                {
                  key: 'finance',
                  label: t('mapping.sellerMapping.finance'),
                  children: data.finance,
                },
                { key: 'ads', label: t('mapping.sellerMapping.ads'), children: data.ads },
                ...(data.adsSpendByCurrency.length
                  ? [
                      {
                        key: 'adsSpend',
                        label: t('mapping.sellerMapping.adsSpend'),
                        children: data.adsSpendByCurrency
                          .map(({ currency, spend }) =>
                            new Intl.NumberFormat(i18n.language, {
                              style: 'currency',
                              currency,
                            }).format(spend),
                          )
                          .join(' · '),
                      },
                    ]
                  : []),
              ]}
            />
            <Alert type="info" showIcon title={t('mapping.sellerMapping.cutoffProtection')} />
          </>
        ) : null}
        {!showingPreview && result ? (
          <Descriptions
            size="small"
            column={1}
            items={[
              {
                key: 'status',
                label: t('mapping.fields.status'),
                children: (
                  <span role="status">{t(`mapping.sellerMapping.status.${result.status}`)}</span>
                ),
              },
              {
                key: 'orders',
                label: t('mapping.sellerMapping.orders'),
                children: result.ordersProcessed,
              },
              {
                key: 'finance',
                label: t('mapping.sellerMapping.finance'),
                children: result.financeProcessed,
              },
              { key: 'ads', label: t('mapping.sellerMapping.ads'), children: result.adsProcessed },
            ]}
          />
        ) : null}
        {!showingPreview && result === null ? (
          <span>{t('mapping.sellerMapping.noBackfill')}</span>
        ) : null}
      </Space>
    </Modal>
  )
}
