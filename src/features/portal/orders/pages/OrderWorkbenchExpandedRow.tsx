import { Component, memo, type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FeedbackAlert } from '@/shared/ui'

import { type OrderWorkbenchRow } from '../api/orderApi'
import { OrderDetailLoader } from '../components/OrderDetailLoader'
import { OrderInlinePanel } from './OrderInlinePanel'
import styles from './OrderWorkbenchPage.module.scss'

type OrderWorkbenchExpandedRowProps = {
  readonly row: OrderWorkbenchRow
  readonly loadDetail?: boolean
  readonly canWrite: boolean
  readonly canAdjustCost?: boolean
  readonly canOperate: boolean
}

interface RowErrorBoundaryProps {
  children: ReactNode
  errorMessage: string
}

interface RowErrorBoundaryState {
  hasError: boolean
}

class OrderRowErrorBoundary extends Component<RowErrorBoundaryProps, RowErrorBoundaryState> {
  override state: RowErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): RowErrorBoundaryState {
    return { hasError: true }
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('OrderRow render failed:', error, errorInfo)
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className={styles.inlinePanel}>
          <FeedbackAlert type="error" title={this.props.errorMessage} />
        </div>
      )
    }
    return this.props.children
  }
}

const LazyOrderDetail = memo(function LazyOrderDetail({
  row,
  loadDetail,
  canWrite,
  canAdjustCost,
  canOperate,
}: OrderWorkbenchExpandedRowProps) {
  const elementRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (visible || !elementRef.current) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setVisible(true)
        observer.disconnect()
      },
      { rootMargin: '200px 0px' },
    )
    observer.observe(elementRef.current)
    return () => observer.disconnect()
  }, [visible])

  const panel = (detail: OrderWorkbenchRow) => (
    <OrderInlinePanel
      row={detail}
      canWrite={canWrite}
      canAdjustCost={canAdjustCost}
      canOperate={canOperate}
    />
  )
  return (
    <div ref={elementRef} className={styles.lazyOrderDetail}>
      {visible &&
        (loadDetail ? (
          <OrderDetailLoader orderId={row.order.id}>{panel}</OrderDetailLoader>
        ) : (
          panel(row)
        ))}
    </div>
  )
})

export const OrderWorkbenchExpandedRow = memo(function OrderWorkbenchExpandedRow(
  props: OrderWorkbenchExpandedRowProps,
) {
  const { t } = useTranslation()
  if (!props.row?.order) {
    return null
  }

  return (
    <OrderRowErrorBoundary errorMessage={t('orders.detailError')}>
      <LazyOrderDetail {...props} />
    </OrderRowErrorBoundary>
  )
})

export default OrderWorkbenchExpandedRow
