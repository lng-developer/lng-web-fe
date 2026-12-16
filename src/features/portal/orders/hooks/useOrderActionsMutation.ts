import { normalizeApiError } from '@/shared/api'
import { invalidateOrderCases } from './invalidateOrderCases'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  addOrderCaseComment,
  cancelOrderCase,
  cancelOrderItem,
  recoverOrderItemForVendorRematch,
  createOrderCase,
  createOrderItemReplacement,
  createOrderReplacement,
  markOrderItemFulfillmentReady,
  overrideShippingAddress,
  recheckMapping,
  recheckProduction,
  resolveOrderCase,
  retryCustomizationAssets,
  updateOrderBuyer,
  updateOrderCase,
  updateOrderItemCsNote,
  updateOrderItemQuantity,
  updateShippingAddress,
  updateShippingService,
  validateShippingAddress,
  type OrderWorkbenchResult,
} from '../api/orderApi'
import { orderKeys } from '../api/orderKeys'
import type { OrderAction } from '../components/orderTypes'

type UseOrderActionsMutationOptions = {
  readonly orderId: string
  readonly caseId?: string
  readonly onSuccess?: (result: unknown, action: OrderAction) => void
  readonly onError?: (error: unknown) => void
}

export function useOrderActionsMutation({
  orderId,
  caseId,
  onSuccess,
  onError,
}: UseOrderActionsMutationOptions) {
  const queryClient = useQueryClient()

  return useMutation({
    retry: false,
    mutationFn: (action: OrderAction) => {
      if (action.kind === 'address') return updateShippingAddress(orderId, action.address)
      if (action.kind === 'customer') return updateOrderBuyer(orderId, action.buyer)
      if (action.kind === 'shipping') return updateShippingService(orderId, action.shipping)
      if (action.kind === 'validate-address') return validateShippingAddress(orderId)
      if (action.kind === 'override-address') return overrideShippingAddress(orderId, action.reason)
      if (action.kind === 'quantity')
        return updateOrderItemQuantity(action.itemId, {
          quantity: action.quantity,
          expectedQuantity: action.expectedQuantity,
          reason: action.reason,
        })
      if (action.kind === 'note') return updateOrderItemCsNote(action.itemId, action.note)
      if (action.kind === 'recheck-mapping') return recheckMapping(action.itemId)
      if (action.kind === 'recheck-production') return recheckProduction(action.itemId)
      if (action.kind === 'retry-customization-assets')
        return retryCustomizationAssets(action.itemId)
      if (action.kind === 'ready') return markOrderItemFulfillmentReady(action.itemId)
      if (action.kind === 'cancel') return cancelOrderItem(action.itemId, action.reason)
      if (action.kind === 'vendor-rematch-recovery')
        return recoverOrderItemForVendorRematch(action.itemId, action.reason, {
          requireRework: action.requireRework,
        })
      if (action.kind === 'replacement') {
        return createOrderItemReplacement(action.itemId, {
          reason: action.reason,
          quantity: action.quantity,
        })
      }
      if (action.kind === 'order-replacement') {
        return createOrderReplacement(orderId, { reason: action.reason, items: action.items })
      }
      if (action.kind === 'case-save') {
        if (!action.orderCase) return createOrderCase(action.input)
        return updateOrderCase(action.orderCase.id, action.input)
      }
      if (action.kind === 'case-resolve') return resolveOrderCase(action.orderCase.id, action.note)
      if (action.kind === 'case-cancel') return cancelOrderCase(action.orderCase.id, action.note)
      if (action.kind === 'case-comment')
        return addOrderCaseComment(action.orderCase.id, action.body)
      return Promise.reject(new Error('Unsupported order action'))
    },
    onSuccess: async (result, action) => {
      if (action.kind === 'case-comment') {
        await queryClient.invalidateQueries({
          queryKey: orderKeys.caseDetail(action.orderCase.id),
        })
        onSuccess?.(result, action)
        return
      }

      // Update the cached workbench rows containing this order after saving the note.
      if (action.kind === 'note') {
        queryClient.setQueriesData<OrderWorkbenchResult>(
          { queryKey: [...orderKeys.all, 'workbench'] },
          (old) => {
            if (!old?.items.some((row) => row.order.id === orderId)) return old
            return {
              ...old,
              items: old.items.map((row) => {
                if (row.order.id !== orderId) return row
                return {
                  ...row,
                  items: row.items.map((item) =>
                    item.item.id === action.itemId
                      ? { ...item, item: { ...item.item, csNote: action.note } }
                      : item,
                  ),
                }
              }),
            }
          },
        )
        await queryClient.invalidateQueries({
          queryKey: orderKeys.timeline(orderId, action.itemId),
        })
        await queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) })
        onSuccess?.(result, action)
        return
      }

      if (
        action.kind.startsWith('case-') ||
        [
          'address',
          'validate-address',
          'override-address',
          'recheck-mapping',
          'vendor-rematch-recovery',
          'cancel',
        ].includes(action.kind)
      ) {
        if (['address', 'validate-address', 'override-address'].includes(action.kind))
          await queryClient.invalidateQueries({ queryKey: orderKeys.addressValidation(orderId) })
        await invalidateOrderCases(queryClient, {
          orderId,
          caseId: 'orderCase' in action ? action.orderCase?.id : caseId,
        })
        onSuccess?.(result, action)
        return
      }
      if (action.kind === 'quantity' || action.kind === 'ready' || action.kind === 'replacement') {
        await queryClient.invalidateQueries({
          queryKey: orderKeys.timeline(orderId, action.itemId),
        })
        await queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) })
      } else {
        await queryClient.invalidateQueries({ queryKey: orderKeys.timeline(orderId) })
      }

      await queryClient.invalidateQueries({ queryKey: [...orderKeys.all, 'workbench'] })
      await queryClient.invalidateQueries({ queryKey: [...orderKeys.all, 'summary'] })

      onSuccess?.(result, action)
    },
    onError: async (error, action) => {
      if ((caseId || 'orderCase' in action) && normalizeApiError(error).status === 409)
        await invalidateOrderCases(queryClient, {
          orderId,
          caseId: 'orderCase' in action ? action.orderCase?.id : caseId,
        })
      onError?.(error)
    },
  })
}

export default useOrderActionsMutation
