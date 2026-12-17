import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from 'antd'

import { useActionAccess } from '@/shared/auth/permissions'
import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { Shop } from '@/features/portal/shops/api/shopApi'

import { canReadFinanceImports } from '../auth/integrationAccess'
import styles from '../pages/IntegrationWorkbenchPage.module.scss'
import { AdsMappingSection } from './AdsMappingSection'
import { FinanceImportSection } from './FinanceImportSection'

export type FinanceTab = 'ads' | 'ads-mapping' | 'transactions' | 'settlements'

export interface FinanceImportsTabProps {
  readonly account: CurrentAccount
  readonly shops: Shop[]
  readonly isShopsLoading: boolean
  readonly shopNames: Map<string, string>
}

export function FinanceImportsTab({
  account,
  shops,
  isShopsLoading,
  shopNames,
}: FinanceImportsTabProps) {
  const { t } = useTranslation()
  const [activeFinanceTab, setActiveFinanceTab] = useState<FinanceTab>('ads')

  const can = useActionAccess()
  const canReadAdsImports = can('FINANCE_IMPORTS:LIST', canReadFinanceImports(account))
  const canManageAdsMappings = can(
    'ADS_MAPPINGS:UPSERT',
    account.permissions.includes('FINANCE:WRITE'),
  )

  const financeTabOptions = useMemo(
    () => [
      { value: 'ads', label: t('portal.integrations.tabs.ads', { defaultValue: 'Ads' }) },
      {
        value: 'ads-mapping',
        label: t('portal.integrations.tabs.adsMapping', { defaultValue: 'Ads mapping' }),
      },
      {
        value: 'transactions',
        label: t('portal.integrations.tabs.transactions', { defaultValue: 'Transactions' }),
      },
      {
        value: 'settlements',
        label: t('portal.integrations.tabs.settlements', { defaultValue: 'Settlements' }),
      },
    ],
    [t],
  )

  return (
    <div className={styles.tabSection}>
      <div className={styles.segmentedWrapper}>
        <Segmented
          value={activeFinanceTab}
          onChange={(tab) => setActiveFinanceTab(tab as FinanceTab)}
          options={financeTabOptions}
        />
      </div>
      {activeFinanceTab === 'ads' ? (
        <FinanceImportSection
          account={account}
          title={t('portal.integrations.ads.title', { defaultValue: 'Amazon Ads imports' })}
          permissionHint={t('portal.integrations.ads.permissionHint', {
            defaultValue: 'Finance read permission is required to view Ads import history.',
          })}
          sourceType="ADS"
          canRead={canReadAdsImports}
          shops={shops}
          isShopsLoading={isShopsLoading}
          shopNames={shopNames}
          isActiveTab={activeFinanceTab === 'ads'}
        />
      ) : null}
      {activeFinanceTab === 'ads-mapping' ? (
        <AdsMappingSection
          canRead={can('ADS_IMPORTS:READ_UNASSIGNED', canReadAdsImports)}
          canManage={canManageAdsMappings}
          shops={shops}
          isActiveTab={activeFinanceTab === 'ads-mapping'}
        />
      ) : null}
      {activeFinanceTab === 'transactions' ? (
        <FinanceImportSection
          account={account}
          title={t('portal.integrations.transactions.title', {
            defaultValue: 'Amazon Transactions imports',
          })}
          permissionHint={t('portal.integrations.transactions.permissionHint', {
            defaultValue:
              'Finance read permission is required to view Transactions import history.',
          })}
          sourceType="TRANSACTIONS"
          canRead={canReadAdsImports}
          shops={shops}
          isShopsLoading={isShopsLoading}
          shopNames={shopNames}
          isActiveTab={activeFinanceTab === 'transactions'}
        />
      ) : null}
      {activeFinanceTab === 'settlements' ? (
        <FinanceImportSection
          account={account}
          title={t('portal.integrations.settlements.title', {
            defaultValue: 'Amazon Settlements imports',
          })}
          permissionHint={t('portal.integrations.settlements.permissionHint', {
            defaultValue: 'Finance read permission is required to view Settlements import history.',
          })}
          sourceType="SETTLEMENTS"
          canRead={canReadAdsImports}
          shops={shops}
          isShopsLoading={isShopsLoading}
          shopNames={shopNames}
          isActiveTab={activeFinanceTab === 'settlements'}
        />
      ) : null}
    </div>
  )
}
