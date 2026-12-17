import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type QueryFilters, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Descriptions, Flex, Pagination, Select, Typography } from 'antd'

import { financeKeys } from '@/features/portal/finance/api/financeKeys'
import {
  getMappingVendorProductOptions,
  type MappingCostCenterOption,
  type MappingVendorProduct,
  searchMappingProducts,
  selectFulfillmentCandidate,
} from '@/features/portal/mapping/api/mappingApi'
import { mappingKeys } from '@/features/portal/mapping/api/mappingKeys'
import { normalizeApiError } from '@/shared/api'
import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { modalQueryOptions } from '@/shared/query/modalQuery'
import { useDebouncedValue, useFeedbackToast } from '@/shared/ui'

import type { OrderWorkbenchItem, OrderWorkbenchParams, OrderWorkbenchRow } from '../api/orderApi'
import { orderKeys, orderWorkbenchDetailParams } from '../api/orderKeys'
import { formatMinorMoney } from './orderPresentation'
import styles from './OrderWorkbenchPage.module.scss'

const fulfillmentDescriptionClasses = {
  label: styles.fulfillmentLabel,
  content: styles.fulfillmentValue,
}

const unique = (rows: Array<{ value: string; label: string }>) => [
  ...new Map(rows.map((row) => [row.value, row])).values(),
]

const variantLabel = (
  candidate: Pick<MappingCostCenterOption, 'sku' | 'code' | 'productionLine'>,
) => [candidate.sku || candidate.code || '—', candidate.productionLine].filter(Boolean).join(' · ')

export function FulfillmentInlineEditor({
  canWrite,
  item,
  order,
}: {
  readonly canWrite: boolean
  readonly item: OrderWorkbenchItem
  readonly order?: OrderWorkbenchRow['order']
}) {
  const { t } = useTranslation()
  const toast = useFeedbackToast()
  const queryClient = useQueryClient()
  const canEditMapping =
    canWrite &&
    !['SENT_TO_VENDOR', 'TRACKING_PENDING', 'SHIPPED', 'DELIVERED'].includes(
      item.item?.status ?? '',
    )
  const [active, setActive] = useState(false)
  const [productOpen, setProductOpen] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<MappingVendorProduct | undefined>(
    item.mapping?.vendorProduct?.id
      ? {
          id: item.mapping.vendorProduct.id,
          name: item.mapping.vendorProduct.name,
          vendor: item.mapping.vendor?.id
            ? {
                id: item.mapping.vendor.id,
                name: item.mapping.vendor.name,
                code: item.mapping.vendor.code,
              }
            : undefined,
        }
      : undefined,
  )
  const productId = selectedProduct?.id
  const [selectedSize, setSize] = useState(item.mapping?.vendorCostCenter?.size ?? undefined)
  const [selectedColor, setColor] = useState(item.mapping?.vendorCostCenter?.color ?? undefined)
  const [costCenterId, setCostCenterId] = useState(item.mapping?.vendorCostCenter?.id ?? undefined)
  const [productSearchDraft, setProductSearchDraft] = useState('')
  const productSearch = useDebouncedValue(productSearchDraft, 200)
  const [page, setPage] = useState(1)
  const products = useQuery({
    queryKey: mappingKeys.productSearch(productSearch, page),
    queryFn: () => searchMappingProducts({ q: productSearch, page, limit: DEFAULT_PAGE_SIZE }),
    enabled: productOpen && canEditMapping,
    ...modalQueryOptions,
    staleTime: 5 * 60_000,
    retry: false,
  })
  const shippingContext = order?.orderedAt
    ? {
        orderedAt: order.orderedAt,
        countryCode: /^[a-z]{2}$/i.test(order.shippingAddress?.countryCode ?? '')
          ? (order.shippingAddress.countryCode ?? undefined)
          : undefined,
        shippingService:
          [order.shippingService?.level, order.shippingService?.name]
            .filter(Boolean)
            .join(' ')
            .slice(0, 160) || undefined,
      }
    : undefined
  const productOptionsKey = mappingKeys.vendorProductOptions(productId ?? '')
  const scopedOptions = selectedProduct?.vendor?.code === 'BURGERPRINTS'
  const productOptions = useQuery({
    queryKey: scopedOptions
      ? [...productOptionsKey, 'dimensions']
      : shippingContext
        ? [...productOptionsKey, shippingContext]
        : productOptionsKey,
    queryFn: () =>
      scopedOptions
        ? getMappingVendorProductOptions(productId!, { scope: 'dimensions' })
        : shippingContext
          ? getMappingVendorProductOptions(productId!, shippingContext)
          : getMappingVendorProductOptions(productId!),
    enabled: active && canEditMapping && Boolean(productId),
    ...modalQueryOptions,
    staleTime: 5 * 60_000,
    retry: false,
  })

  const dimensions = productOptions.data?.dimensions
  const allCandidates = productOptions.data?.allCandidates ?? productOptions.data?.candidates ?? []
  const size =
    selectedSize ??
    (productOptions.data?.options.sizes.length === 1
      ? productOptions.data.options.sizes[0]
      : undefined)
  const color =
    selectedColor ??
    (productOptions.data?.options.colors.length === 1
      ? productOptions.data.options.colors[0]
      : undefined)
  const selectionComplete =
    Boolean(productId && dimensions) &&
    (!dimensions?.hasSize || Boolean(size)) &&
    (!dimensions?.hasColor || Boolean(color))
  const selectionOptions = useQuery({
    queryKey: [...productOptionsKey, 'selection', size, color, shippingContext],
    queryFn: () =>
      getMappingVendorProductOptions(productId!, {
        ...shippingContext,
        scope: 'selection',
        size,
        color,
      }),
    enabled: active && canEditMapping && scopedOptions && selectionComplete,
    ...modalQueryOptions,
    refetchInterval: (query) => (query.state.data?.stockRefreshing ? 2500 : false),
    staleTime: 5 * 60_000,
    retry: false,
  })
  const candidates = scopedOptions
    ? (selectionOptions.data?.candidates ?? [])
    : allCandidates.filter(
        (candidate) => (!size || candidate.size === size) && (!color || candidate.color === color),
      )
  const quotesLoading = scopedOptions && selectionOptions.isLoading
  const optionDimensions = productOptions.data?.combinations ?? allCandidates
  const sizeOptions = optionDimensions.filter((candidate) => !color || candidate.color === color)
  const sizeLines = new Map<string, Set<string | null>>()
  for (const candidate of sizeOptions) {
    if (!candidate.size) continue
    const lines = sizeLines.get(candidate.size) ?? new Set<string | null>()
    lines.add(candidate.productionLine ?? null)
    sizeLines.set(candidate.size, lines)
  }
  const colorOptions = optionDimensions.filter((candidate) => !size || candidate.size === size)
  const selectedCandidate = selectionComplete
    ? (candidates.find((candidate) => candidate.id === costCenterId) ??
      (candidates.length === 1 ? candidates[0] : undefined))
    : undefined
  const quantity = Math.max(1, item.item?.quantity ?? 1)
  const priceFor = (candidate: MappingCostCenterOption) => {
    if (!candidate.standardShipping || candidate.baseCostAmount == null) return null
    const base = candidate.baseCostAmount * quantity
    const ship =
      candidate.standardShipping.economyAmount +
      candidate.standardShipping.additionalAmount * (quantity - 1)
    return { base, ship, total: base + ship }
  }
  const vendorPriceLabel = (
    candidate: MappingCostCenterOption,
    price: ReturnType<typeof priceFor>,
  ) => {
    const money = (amount: number) => formatMinorMoney(amount, candidate.currency || 'USD')
    if (price) {
      return t('orders.fields.vendorCostComparison', {
        base: money(price.base),
        ship: money(price.ship),
        total: money(price.total),
      })
    }
    const unknown = t('orders.fields.vendorShippingUnknown')
    return candidate.baseCostAmount == null
      ? unknown
      : [
          t('orders.fields.vendorItemEstimate', {
            base: money(candidate.baseCostAmount * quantity),
          }),
          unknown,
        ].join(' · ')
  }
  const costOptions = (selectionComplete ? candidates : [])
    .map((candidate) => {
      const sku = variantLabel(candidate)
      const price = priceFor(candidate)
      const hasShippingQuote = candidate.standardShipping !== undefined
      const label = hasShippingQuote
        ? [
            candidate.facilityName,
            candidate.printMethod || t('orders.fields.vendorPrintMethodUnknown'),
            vendorPriceLabel(candidate, price),
            sku,
          ]
            .filter(Boolean)
            .join(' · ')
        : sku
      return {
        value: candidate.id,
        label,
        hasTotal: price !== null,
        amount:
          price?.total ??
          (hasShippingQuote && candidate.baseCostAmount != null
            ? candidate.baseCostAmount * quantity
            : Number.MAX_SAFE_INTEGER),
      }
    })
    .sort(
      (left, right) => Number(right.hasTotal) - Number(left.hasTotal) || left.amount - right.amount,
    )
  const hasFulfillmentChange =
    productId !== item.mapping?.vendorProduct?.id ||
    selectedCandidate?.id !== item.mapping?.vendorCostCenter?.id

  const save = useMutation({
    mutationFn: (candidate: MappingCostCenterOption) =>
      selectFulfillmentCandidate(item.item?.id ?? '', {
        vendorProductId: productId!,
        vendorCostCenterId: candidate.id,
      }),
    onSuccess: async (plan) => {
      toast(
        'success',
        t(
          plan?.backgroundSyncPending
            ? 'mapping.feedback.candidateSyncPending'
            : 'orders.messages.fulfillmentUpdated',
        ),
      )
      if (order?.id) {
        // Refresh the detail before a list update can unmount it.
        await queryClient.invalidateQueries({
          queryKey: orderKeys.workbench(orderWorkbenchDetailParams(order.id)),
          exact: true,
        })
      }
      const appliedShopId = order?.shopId ?? order?.shop?.id
      const affectedOrders: QueryFilters = {
        queryKey: orderKeys.all,
        predicate: ({ queryKey: [, group, params] }) => {
          if (group !== 'workbench' && group !== 'summary') return false
          const { recordId, shopId } = (params ?? {}) as OrderWorkbenchParams
          return !recordId && (!appliedShopId || !shopId || shopId === appliedShopId)
        },
      }
      // A tab opened while Apply was pending may still be fetching pre-save data.
      await queryClient.cancelQueries(affectedOrders)
      await Promise.all([
        queryClient.invalidateQueries(affectedOrders),
        queryClient.invalidateQueries({ queryKey: financeKeys.all }),
      ])
    },
    onError: (error) => toast('error', normalizeApiError(error).message),
  })
  const activate = () => setActive(true)
  const filterByLabel = (input: string, option?: { label?: unknown }) =>
    String(option?.label ?? '')
      .toLowerCase()
      .includes(input.trim().toLowerCase())

  const common = {
    style: { minWidth: 0, width: '100%' },
    size: 'small' as const,
    variant: 'borderless' as const,
    popupMatchSelectWidth: 320,
    onOpenChange: (open: boolean) => open && setActive(true),
    onFocus: activate,
  }
  const notSet = t('orders.fields.notSet')
  const error = products.error || productOptions.error || selectionOptions.error
  const searchLower = productSearchDraft.trim().toLowerCase()
  const matchingSelected =
    selectedProduct &&
    (!searchLower ||
      (selectedProduct.name && selectedProduct.name.toLowerCase().includes(searchLower)) ||
      (selectedProduct.code && selectedProduct.code.toLowerCase().includes(searchLower)) ||
      (selectedProduct.vendor?.name &&
        selectedProduct.vendor.name.toLowerCase().includes(searchLower)))
      ? [selectedProduct]
      : []

  const productSelectOptions = unique(
    [...matchingSelected, ...(products.data?.items ?? [])].map((product) => ({
      value: product.id,
      label: `${product.name || product.code || '—'} · ${product.vendor?.name || product.vendor?.code || '—'}`,
    })),
  )

  const savedCenter = item.mapping?.vendorCostCenter
  const shipping = item.pricing?.vendorShipping

  if (!canEditMapping) {
    return (
      <Descriptions
        size="small"
        column={1}
        colon={false}
        classNames={fulfillmentDescriptionClasses}
        items={[
          ...Object.entries({
            vendor: item.mapping?.vendor?.name,
            product: item.mapping?.vendorProduct?.name,
            size: savedCenter?.size,
            color: savedCenter?.color,
          }).map(([key, value]) => ({
            key,
            label: t(`orders.fields.${key}`),
            children: value || '—',
          })),
          ...(savedCenter && (shipping || item.mapping?.vendor?.code === 'BURGERPRINTS')
            ? [
                {
                  key: 'costCenter',
                  label: t('orders.fields.costCenter'),
                  children: savedCenter.sku || savedCenter.code,
                },
              ]
            : []),
        ]}
      />
    )
  }

  const dimensionFields = [
    {
      key: 'size',
      label: t('orders.fields.size'),
      applicable: dimensions?.hasSize,
      value: size,
      setValue: setSize,
      options: [...sizeLines].map(([value, lines]) => ({
        value,
        label: [value, lines.size === 1 ? [...lines][0] : null].filter(Boolean).join(' · '),
      })),
    },
    {
      key: 'color',
      label: t('orders.fields.color'),
      applicable: dimensions?.hasColor,
      value: color,
      setValue: setColor,
      options: unique(
        colorOptions.map(({ color }) => ({ value: color ?? '', label: color ?? '' })),
      ).filter(({ value }) => value),
    },
  ]

  return (
    <Flex vertical gap={6}>
      <Descriptions
        size="small"
        column={1}
        colon={false}
        classNames={fulfillmentDescriptionClasses}
        items={[
          {
            key: 'vendor',
            label: t('orders.fields.vendor'),
            children: selectedProduct?.vendor?.name || notSet,
          },
          {
            key: 'product',
            label: t('orders.fields.product'),
            children: (
              <Select
                {...common}
                popupMatchSelectWidth={false}
                popupAlign={{
                  overflow: { adjustX: true, adjustY: true, shiftX: true, shiftY: true },
                }}
                classNames={{ popup: { root: styles.fulfillmentProductPopup } }}
                showSearch
                filterOption={false}
                onSearch={(value) => {
                  setProductSearchDraft(value)
                  setPage(1)
                }}
                onOpenChange={(open) => {
                  setProductOpen(open)
                  if (open) activate()
                  if (!open) {
                    setProductSearchDraft('')
                    setPage(1)
                  }
                }}
                aria-label={t('orders.fields.product')}
                disabled={save.isPending}
                placeholder={item.mapping?.vendorProduct?.name || notSet}
                options={productSelectOptions}
                value={productId}
                loading={products.isFetching}
                popupRender={(menu) => (
                  <>
                    {menu}
                    <Pagination
                      size="small"
                      simple
                      current={page}
                      pageSize={DEFAULT_PAGE_SIZE}
                      total={products.data?.pagination.total ?? 0}
                      hideOnSinglePage
                      showSizeChanger={false}
                      onChange={setPage}
                    />
                  </>
                )}
                onChange={(nextProductId) => {
                  setSelectedProduct(
                    products.data?.items.find((product) => product.id === nextProductId) ??
                      selectedProduct,
                  )
                  setSize(undefined)
                  setColor(undefined)
                  setCostCenterId(undefined)
                }}
              />
            ),
          },
          ...dimensionFields.map(({ key, label, applicable, value, setValue, options }) => ({
            key,
            label,
            children: (
              <Select
                {...common}
                showSearch
                optionFilterProp="label"
                filterOption={filterByLabel}
                aria-label={label}
                allowClear
                disabled={save.isPending || !productId || applicable === false}
                placeholder={applicable === false ? t('orders.fields.notApplicable') : notSet}
                options={options}
                value={value}
                loading={productOptions.isFetching}
                onChange={(value) => {
                  setValue(value)
                  setCostCenterId(undefined)
                }}
              />
            ),
          })),
          ...(costCenterId ||
          (selectionComplete &&
            (quotesLoading || candidates.length > 1 || selectedCandidate?.productionLine))
            ? [
                {
                  key: 'costCenter',
                  label: t('orders.fields.costCenter'),
                  children: (
                    <Select
                      {...common}
                      showSearch
                      optionFilterProp="label"
                      filterOption={filterByLabel}
                      aria-label={t('orders.fields.costCenter')}
                      placeholder={notSet}
                      loading={quotesLoading}
                      disabled={save.isPending || quotesLoading}
                      value={selectedCandidate?.id ?? costCenterId}
                      popupMatchSelectWidth={520}
                      labelRender={({ label, value }) => {
                        const candidate = candidates.find(({ id }) => id === value)
                        if (candidate) return variantLabel(candidate)
                        if (savedCenter && savedCenter.id === value) {
                          return variantLabel(savedCenter)
                        }
                        return label
                      }}
                      options={costOptions}
                      onChange={setCostCenterId}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
      {error ? (
        <Typography.Text type="danger">{normalizeApiError(error).message}</Typography.Text>
      ) : null}
      {selectedCandidate &&
      hasFulfillmentChange &&
      !productOptions.isFetching &&
      !productOptions.isError &&
      !selectionOptions.isError ? (
        <Button
          type="primary"
          size="small"
          disabled={save.isPending}
          loading={save.isPending}
          onClick={() => save.mutate(selectedCandidate)}
        >
          {t(save.isPending ? 'mapping.feedback.candidateApplying' : 'orders.actions.apply')}
        </Button>
      ) : null}
    </Flex>
  )
}
