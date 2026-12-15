import { useTranslation } from 'react-i18next'

import type { ProductionTask } from '../api/productionApi'
import styles from './ProductionWorkbenchPage.module.scss'

export function ProductionProductInfo({ task }: { readonly task: ProductionTask }) {
  const { t } = useTranslation()
  const { vendorProduct: product, vendorCostCenter: variant } = task
  const vendor = typeof product?.vendor === 'string' ? product.vendor : product?.vendor?.name

  return (
    <dl className={styles.productInfo}>
      <div>
        <dt>{t('portal.production.vendor')}</dt>
        <dd>{vendor ? <strong className={styles.vendorName}>{vendor}</strong> : '—'}</dd>
      </div>
      <div>
        <dt>{t('portal.production.productCode')}</dt>
        <dd>
          {product?.code ? <strong className={styles.productCode}>{product.code}</strong> : '—'}
        </dd>
      </div>
      <div className={styles.productName}>
        <dt>{t('portal.production.vendorProduct')}</dt>
        <dd>{product?.name || '—'}</dd>
      </div>
      <div>
        <dt>{t('portal.production.size')}</dt>
        <dd>{variant?.standardSize || '—'}</dd>
      </div>
      <div>
        <dt>{t('portal.production.color')}</dt>
        <dd>{variant?.standardColor || '—'}</dd>
      </div>
      <div className={styles.printMethod}>
        <dt>{t('portal.production.printMethod')}</dt>
        <dd>{variant?.printMethod || '—'}</dd>
      </div>
    </dl>
  )
}
