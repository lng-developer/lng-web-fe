import type { CurrentAccount } from '@/features/auth/api/authApi'
import type { ExtensionCommand } from '@/features/portal/integrations/api/integrationApi'
import { FinanceImportBatchDetail } from '@/features/portal/integrations/components/FinanceImportBatchDetail'
import type { FinanceImportSourceType } from '@/features/portal/integrations/hooks/useFinanceImports'

import { FinanceCommandWithoutBatch } from './FinanceCommandWithoutBatch'
import { useExtensionFinanceCommandDetail } from './useExtensionFinanceCommandDetail'

export function ExtensionFinanceCommandDetail({
  account,
  command,
  sourceType,
  onClose,
}: {
  readonly account: CurrentAccount
  readonly command: ExtensionCommand
  readonly sourceType: FinanceImportSourceType
  readonly onClose: () => void
}) {
  const [values, handles] = useExtensionFinanceCommandDetail(command, sourceType)
  const { candidates, isLoading, summary } = values
  const { t } = handles

  return (
    <FinanceImportBatchDetail
      account={account}
      sourceType={sourceType}
      title={t(`extensionCommand.types.${command.type}`)}
      batchId={command.importJobId ?? undefined}
      candidates={candidates}
      expectedShopId={command.shopId}
      commandError={command.errorMessage}
      noBatchContent={<FinanceCommandWithoutBatch summary={summary} />}
      loading={isLoading}
      onClose={onClose}
    />
  )
}
