import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseOutlined, UnorderedListOutlined } from '@ant-design/icons'
import { useQuery } from '@tanstack/react-query'
import { Button, Flex, Input, Select, Space, Tooltip, Typography } from 'antd'

import { listShops } from '@/features/portal/shops/api/shopApi'
import { shopKeys } from '@/features/portal/shops/api/shopKeys'
import { dateRangeToCalendarDays, DEFAULT_REPORT_TIMEZONE } from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, FilterBar, PopupModal, SearchInput } from '@/shared/ui'

import type {
  FulfillmentOrder,
  FulfillmentOrdersParams,
  FulfillmentProgress,
} from '../api/fulfillmentApi'
import { trackingProviders } from '../fulfillmentShipments'
import styles from './FulfillmentFilters.module.scss'

const SHOP_LIST_PARAMS = { page: 1, limit: 100 }
export const FULFILLMENT_SEARCH_LIMIT = 160

function orderIds(text: string) {
  return [...new Set(text.split(/[\s,;]+/).filter(Boolean))]
}

function OrderIdFilter({
  params,
  onChange,
}: {
  params: FulfillmentOrdersParams
  onChange: (filters: Partial<FulfillmentOrdersParams>, replace?: boolean) => void
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const [draft, setDraft] = useState<string>()
  const ids = orderIds(draft ?? '')
  const invalid =
    ids.length > 100 ||
    ids.join(',').length > 4000 ||
    ids.some((id) => id.length > FULFILLMENT_SEARCH_LIMIT)
  const batch = params.externalOrderIds
  const edit = () => setDraft(batch?.replaceAll(',', '\n') ?? params.externalOrderId ?? '')
  return (
    <div className={styles.field}>
      <label htmlFor="fulfillment-order-search">{t('search')}</label>
      <Space.Compact block>
        {batch ? (
          <>
            <Button id="fulfillment-order-search" type="primary" ghost block onClick={edit}>
              {t('batch.count', { count: batch.split(',').length })}
            </Button>
            <Button
              aria-label={t('batch.clear')}
              icon={<CloseOutlined />}
              onClick={() => onChange({ externalOrderIds: undefined, externalOrderId: undefined })}
            />
          </>
        ) : (
          <>
            <SearchInput
              id="fulfillment-order-search"
              aria-label={t('search')}
              maxLength={FULFILLMENT_SEARCH_LIMIT}
              placeholder={t('orderIdPlaceholder')}
              value={params.externalOrderId ?? ''}
              onPaste={(event) => {
                const text = event.clipboardData.getData('text')
                if (/[\s,;]/.test(text.trim()) || text.trim().length > FULFILLMENT_SEARCH_LIMIT) {
                  event.preventDefault()
                  setDraft(text)
                }
              }}
              onSearchChange={(value) =>
                onChange({ externalOrderId: value.trim() || undefined }, true)
              }
            />
            <Tooltip title={t('batch.title')}>
              <Button
                aria-label={t('batch.title')}
                aria-haspopup="dialog"
                icon={<UnorderedListOutlined />}
                onClick={edit}
              />
            </Tooltip>
          </>
        )}
      </Space.Compact>
      {draft !== undefined && (
        <PopupModal
          open
          title={t('batch.title')}
          onCancel={() => setDraft(undefined)}
          okText={t('batch.apply')}
          okButtonProps={{ disabled: !ids.length || invalid }}
          onOk={() => {
            onChange({ externalOrderId: undefined, externalOrderIds: ids.join(',') })
            setDraft(undefined)
          }}
        >
          <Flex vertical gap={8}>
            <Typography.Text>{t('batch.hint')}</Typography.Text>
            <Input.TextArea
              rows={7}
              aria-label={t('batch.title')}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              status={invalid ? 'error' : undefined}
            />
            <Typography.Text aria-live="polite" type={invalid ? 'danger' : 'secondary'}>
              {invalid ? t('batch.limit') : t('batch.count', { count: ids.length })}
            </Typography.Text>
          </Flex>
        </PopupModal>
      )}
    </div>
  )
}

export function FulfillmentFilters({
  params,
  progressOptions,
  canListShops,
  canReadShipments,
  rows = [],
  onChange,
}: {
  readonly params: FulfillmentOrdersParams
  readonly progressOptions: readonly FulfillmentProgress[]
  readonly canListShops: boolean
  readonly canReadShipments: boolean
  readonly rows?: readonly FulfillmentOrder[]
  readonly onChange: (filters: Partial<FulfillmentOrdersParams>, replace?: boolean) => void
}) {
  const { t } = useTranslation(undefined, { keyPrefix: 'portal.fulfillment' })
  const timeZone = params.timeZone ?? DEFAULT_REPORT_TIMEZONE
  const shops = useQuery({
    queryKey: shopKeys.list(SHOP_LIST_PARAMS),
    queryFn: () => listShops(SHOP_LIST_PARAMS),
    enabled: canListShops,
    retry: false,
  })
  const shopNames = new Map(
    canListShops ? shops.data?.items?.map(({ id, name }) => [id, name]) : [],
  )
  const providers = new Map(trackingProviders.map(({ value, label }) => [value, label]))
  providers.set('MANUAL', t('manual.provider'))
  for (const row of rows) {
    if (row.shopId && row.shopName) shopNames.set(row.shopId, row.shopName)
    for (const { provider } of row.shipments) {
      if (provider && !providers.has(provider)) providers.set(provider, provider)
    }
    for (const { provider, vendorName } of row.submissions) {
      if (provider && !providers.has(provider)) providers.set(provider, vendorName || provider)
    }
  }
  if (params.shopId && !shopNames.has(params.shopId)) {
    shopNames.set(params.shopId, t('filtersLabels.selectedShop'))
  }
  if (params.provider && !providers.has(params.provider)) {
    providers.set(params.provider, params.provider)
  }

  return (
    <FilterBar label={t('filters')} className={styles.filters} contentClassName={styles.controls}>
      <OrderIdFilter params={params} onChange={onChange} />
      <label className={styles.field} htmlFor="fulfillment-progress">
        <span>{t('columns.progress')}</span>
        <Select<FulfillmentProgress | 'all'>
          id="fulfillment-progress"
          aria-label={t('columns.progress')}
          popupMatchSelectWidth={false}
          virtual={false}
          options={[
            { value: 'all', label: t('progress.all') },
            ...progressOptions.map((value) => ({
              value,
              label: t(`progress.${value}`),
            })),
          ]}
          value={params.progress ?? 'all'}
          onChange={(value) => onChange({ progress: value === 'all' ? undefined : value })}
        />
      </label>
      <label className={styles.field} htmlFor="fulfillment-shop">
        <span>{t('filtersLabels.shop')}</span>
        <Select
          id="fulfillment-shop"
          aria-label={t('filtersLabels.shop')}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          loading={shops.isLoading}
          placeholder={t('filtersLabels.allShops')}
          options={Array.from(shopNames, ([value, label]) => ({ value, label }))}
          value={params.shopId}
          onChange={(shopId) => onChange({ shopId })}
        />
      </label>
      <label className={styles.field} htmlFor="fulfillment-provider">
        <span>{t('filtersLabels.currentVendor')}</span>
        <Select
          id="fulfillment-provider"
          aria-label={t('filtersLabels.currentVendor')}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          placeholder={t('filtersLabels.allProviders')}
          options={Array.from(providers, ([value, label]) => ({ value, label }))}
          value={params.provider}
          onChange={(provider) => onChange({ provider })}
        />
      </label>
      {canReadShipments ? (
        <label className={styles.field} htmlFor="fulfillment-tracking-search">
          <span>{t('manual.tracking')}</span>
          <SearchInput
            id="fulfillment-tracking-search"
            aria-label={t('manual.tracking')}
            maxLength={FULFILLMENT_SEARCH_LIMIT}
            placeholder={t('filtersLabels.trackingPlaceholder')}
            value={params.trackingNumber ?? ''}
            onSearchChange={(value) =>
              onChange({ trackingNumber: value.trim() || undefined }, true)
            }
          />
        </label>
      ) : null}
      <div className={styles.dateField}>
        <span>{t('filtersLabels.updatedDate')}</span>
        <DateRangePicker
          aria-label={t('filtersLabels.updatedDate')}
          style={{ maxWidth: 'none' }}
          timeZone={timeZone}
          value={{ dateFrom: params.dateFrom, dateTo: params.dateTo }}
          onChange={(range) => onChange(dateRangeToCalendarDays(range, timeZone))}
        />
      </div>
    </FilterBar>
  )
}
