import { useTranslation } from 'react-i18next'

import { FeedbackAlert } from '@/shared/ui'

import type { VendorUnifiedImportSummary } from '../api/vendorApi'

export function CatalogSyncErrors({ result }: { result?: VendorUnifiedImportSummary }) {
  const { t } = useTranslation()
  if (!result?.failed?.length) return null
  return (
    <FeedbackAlert
      type="error"
      title={t('portal.vendors.catalogImport.syncErrors', {
        products: result.createdProducts + result.updatedProducts,
        variants: result.createdCostCenters + result.updatedCostCenters,
        failed: result.failed.length,
      })}
      description={result.failed.join('; ')}
    />
  )
}
