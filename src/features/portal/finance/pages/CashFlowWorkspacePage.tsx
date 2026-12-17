import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Select, Typography } from 'antd'

import { DEFAULT_PAGE_SIZE } from '@/shared/constants/enum'
import { useZonedDateRange, useZonedPage } from '@/shared/theme/useReportTimeZone'
import { DateRangePicker, FilterBar, SectionCard } from '@/shared/ui'
import { WorkspaceRefresh } from '@/shared/ui/WorkspaceRefresh'

import type { CashFlowStatus } from '../api/financeApi'
import { CashFlowMovementTable } from '../components/CashFlowMovementTable'
import { CashFlowSummary } from '../components/CashFlowSummary'
import { useCashFlow } from '../hooks/useCashFlow'
import styles from './FinanceWorkspacePage.module.scss'

export function CashFlowWorkspacePage() {
  const { t } = useTranslation()
  const [page, setPage] = useZonedPage()
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const { dates, setDates, timeZone } = useZonedDateRange(7)
  const [status, setStatus] = useState<CashFlowStatus>()
  const query = useMemo(
    () => ({
      page,
      limit: pageSize,
      ...dates,
      timeZone,
      status,
    }),
    [dates, timeZone, page, pageSize, status],
  )
  const cashFlow = useCashFlow(query)
  const selectStatus = (next: CashFlowStatus) => {
    setStatus(next)
    setPage(1)
  }

  return (
    <section className={styles.page}>
      <WorkspaceRefresh queries={[cashFlow]} />
      <Alert
        type="info"
        showIcon
        closable
        title={<Typography.Text strong>{t('finance.banners.cashFlowTitle')}</Typography.Text>}
        description={t('finance.banners.cashFlowDesc')}
      />
      <SectionCard title={t('finance.cashFlow')}>
        <CashFlowSummary
          summaries={cashFlow.data?.summaryByCurrency ?? []}
          importErrorCount={cashFlow.data?.importErrorCount ?? 0}
          onStatusSelect={selectStatus}
        />
      </SectionCard>
      <SectionCard
        title={
          status
            ? t('finance.cashFlowLabels.exceptionQueue', {
                status: t(`finance.cashFlowLabels.${status}`),
              })
            : t('finance.cashFlowLabels.movements')
        }
      >
        <CashFlowMovementTable
          data={cashFlow.data}
          onPageChange={(nextPage, nextPageSize) => {
            setPage(nextPage)
            setPageSize(nextPageSize)
          }}
        />
        <FilterBar label={t('finance.cashFlowLabels.filters')} contentClassName={styles.filters}>
          <DateRangePicker
            timeZone={timeZone}
            aria-label={t('finance.cashFlowLabels.date')}
            value={dates}
            onChange={(next) => {
              setDates(next)
              setPage(1)
            }}
          />
          <Select
            allowClear
            aria-label={t('finance.cashFlowLabels.status')}
            placeholder={t('finance.settlements.reconciliationStatus')}
            value={status}
            options={[
              { value: 'LINKED', label: t('finance.cashFlowLabels.LINKED') },
              { value: 'UNLINKED', label: t('finance.cashFlowLabels.UNLINKED') },
              { value: 'NEEDS_REVIEW', label: t('finance.cashFlowLabels.NEEDS_REVIEW') },
            ]}
            onChange={(next) => {
              setStatus(next)
              setPage(1)
            }}
          />
        </FilterBar>
      </SectionCard>
    </section>
  )
}
