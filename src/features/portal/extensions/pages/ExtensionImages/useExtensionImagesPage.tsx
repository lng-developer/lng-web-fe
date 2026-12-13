import { useTranslation } from 'react-i18next'

import { useExtensionWorkers } from '@/features/portal/extensions/hooks/useExtensionWorkers'

export const useExtensionImagesPage = () => {
  const { t } = useTranslation()
  const { account, managementAgents, shopNames } = useExtensionWorkers()

  return [
    {
      account,
      managementAgents,
      shopNames,
    },
    {
      t,
    },
  ] as const
}
