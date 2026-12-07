import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'

import { listImportBatches } from '@/features/portal/finance/api/financeApi'
import type { ExtensionCommand } from '@/features/portal/integrations/api/integrationApi'
import { integrationKeys } from '@/features/portal/integrations/api/integrationKeys'
import type { FinanceImportSourceType } from '@/features/portal/integrations/hooks/useFinanceImports'

export const useExtensionFinanceCommandDetail = (
  command: ExtensionCommand,
  sourceType: FinanceImportSourceType,
) => {
  const { t, i18n } = useTranslation()
  const dateFrom = command.startedAt ?? command.claimedAt
  const dateTo = command.completedAt
  const filters = { shopId: command.shopId, sourceType, dateFrom, dateTo }
  const legacyBatches = useQuery({
    queryKey: [...integrationKeys.all, 'command-finance-batches', filters],
    queryFn: () => listImportBatches({ ...filters, page: 1, limit: 100 }),
    enabled:
      !command.importJobId &&
      Boolean(command.shopId && dateFrom && dateTo) &&
      ['SUCCEEDED', 'PARTIAL_FAILED'].includes(command.status),
    retry: false,
  })

  const dates = [
    { key: 'created', label: t('common.created'), value: command.createdAt },
    { key: 'claimed', label: t('extensionCommand.claimedAt'), value: command.claimedAt },
    { key: 'started', label: t('extensionCommand.startedAt'), value: command.startedAt },
    { key: 'finished', label: t('portal.integrations.panel.finished'), value: command.completedAt },
  ].filter(({ value }) => Boolean(value))
  const dateFormat =
    i18n.resolvedLanguage === 'vi' ? 'DD/MM/YYYY HH:mm:ss' : 'MMM D, YYYY h:mm:ss A'
  const emptyTitle =
    command.status === 'SUCCEEDED' && command.result?.importedCount === 0
      ? t('portal.integrations.financeImports.details.noImportedRows')
      : t('portal.integrations.financeImports.details.noLinkedReport')

  return [
    {
      candidates: legacyBatches.data?.items,
      isLoading: legacyBatches.isLoading,
      summary: {
        status: command.status === 'SUCCEEDED' ? 'COMPLETED' : command.status,
        result: command.result,
        errorMessage: command.errorMessage,
        dates,
        dateFormat,
        emptyTitle,
        lookupFailed: legacyBatches.isError,
        labels: {
          imported: t('portal.integrations.panel.imported'),
          failed: t('portal.integrations.panel.failed'),
          errorReason: t('portal.integrations.financeImports.details.errorReason'),
          lookupFailed: t('portal.integrations.financeImports.details.loadFailed'),
        },
      },
    },
    { t },
  ] as const
}
