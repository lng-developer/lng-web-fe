import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LineChartOutlined } from '@ant-design/icons'

import { DashboardRetry, Placeholder } from './DashboardMotion'
import styles from './FoundationPage.module.scss'
import { SummaryLegend, SummaryLineChart } from './OperationsDashboardCharts'
import type { TimelinePoint } from './operationsDashboardFinance'

type Props = {
  points: TimelinePoint[]
  currency: string
  period: string
  loading: boolean
  retry?: () => void
}

export function DashboardSummaryCard({ points, currency, period, loading, retry }: Props) {
  const { t } = useTranslation()
  const [preview, setPreview] = useState<'open' | 'closing' | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const ready = !loading && !retry && points.length > 0
  const title = t('foundation.portalDashboard.summary')

  function cancelTimer() {
    window.clearTimeout(timer.current)
  }
  useEffect(() => cancelTimer, [ready])
  if (!ready && preview) setPreview(null)

  function enter() {
    if (!ready || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    cancelTimer()
    if (preview) setPreview('open')
    else timer.current = window.setTimeout(() => setPreview('open'), 180)
  }

  function leave() {
    cancelTimer()
    if (!preview) return
    setPreview('closing')
    timer.current = window.setTimeout(() => setPreview(null), 150)
  }

  useEffect(() => {
    if (preview !== 'open') return
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') setPreview(null)
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [preview])

  return (
    <article
      className={styles.gxonHeroCard}
      data-metric="summary"
      onMouseEnter={enter}
      onMouseLeave={leave}
    >
      <div className={styles.gxonHeroHeader}>
        <span className={styles.metricTitle}>
          <span className={styles.metricIcon}>
            <LineChartOutlined aria-hidden="true" />
          </span>
          {title}
        </span>
        <span className={styles.summaryCurrency}>
          {loading ? <Placeholder width={28} /> : currency}
        </span>
      </div>
      <SummaryLegend
        compact
        profit={loading || points.some((point) => point.incomeGrowth !== null)}
      />
      <div className={styles.gxonHeroSummaryChart}>
        {loading ? (
          <div className={styles.chartSkeleton} aria-busy="true">
            <Placeholder height={1} />
            <Placeholder height={1} />
            <Placeholder height={1} />
          </div>
        ) : retry ? (
          <DashboardRetry retry={retry} />
        ) : ready ? (
          <SummaryLineChart points={points} currency={currency} compact />
        ) : (
          <p className={styles.kpiHint}>{t('foundation.portalDashboard.noData')}</p>
        )}
      </div>
      {preview && (
        <div className={styles.summaryPreview} data-summary-preview={preview}>
          <div className={styles.gxonHeroHeader}>
            <span className={styles.metricTitle}>
              <span className={styles.metricIcon}>
                <LineChartOutlined aria-hidden="true" />
              </span>
              {title}
            </span>
            <span className={styles.summaryPeriod}>
              {period} · {currency}
            </span>
          </div>
          <SummaryLineChart points={points} currency={currency} />
        </div>
      )}
    </article>
  )
}
