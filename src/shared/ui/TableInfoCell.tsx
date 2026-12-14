import type { ReactNode } from 'react'

import { EmployeeIdentity, type EmployeeIdentityProps } from './EmployeeAvatar'
import styles from './TableInfoCell.module.scss'

interface ProductInfoCellProps {
  readonly image?: ReactNode
  readonly title: ReactNode
  readonly details?: ReactNode
}

export function ProductInfoCell({ image, title, details }: ProductInfoCellProps) {
  return (
    <div className={styles.cell}>
      {image && <div className={styles.image}>{image}</div>}
      <div className={styles.content}>
        <div className={styles.title} title={typeof title === 'string' ? title : undefined}>
          {title}
        </div>
        {details != null && <div className={styles.details}>{details}</div>}
      </div>
    </div>
  )
}

export function ShopSellerCell({
  shop,
  seller,
}: {
  readonly shop?: string | null
  readonly seller?: Pick<EmployeeIdentityProps, 'name' | 'employeeCode' | 'avatarUrl'> | null
}) {
  return (
    <ProductInfoCell
      title={shop || '—'}
      details={
        seller?.name || seller?.employeeCode ? (
          <EmployeeIdentity
            size="small"
            name={seller.name}
            employeeCode={seller.employeeCode}
            avatarUrl={seller.avatarUrl}
          />
        ) : (
          '—'
        )
      }
    />
  )
}
