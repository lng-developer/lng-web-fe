import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useFeedbackToast } from '@/shared/ui'

import type { VendorUnifiedImportSummary } from '../api/vendorApi'
import { vendorKeys } from '../api/vendorKeys'

export function useCatalogSync<T = void>(
  importProducts: (products: T) => Promise<VendorUnifiedImportSummary>,
  clearSelection: () => void,
  onClose: () => void,
) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const toast = useFeedbackToast()
  return useMutation({
    mutationFn: importProducts,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: vendorKeys.all })
      const products = result.createdProducts + result.updatedProducts
      const variants = result.createdCostCenters + result.updatedCostCenters
      if (result.failed?.length) {
        // Failure messages don't identify a retry-safe subset of the selection.
        if (products || variants) clearSelection()
        return
      }
      toast('success', t('portal.vendors.catalogImport.synced', { products, variants }))
      clearSelection()
      onClose()
    },
    onError: (error: Error) =>
      toast('error', t('portal.vendors.catalogImport.failed'), error.message),
  })
}
