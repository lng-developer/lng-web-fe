import { useTranslation } from 'react-i18next'

import { useExtensionHub } from '@/features/portal/extensions/hooks/useExtensionHub'

export const useExtensionImagesPage = () => {
  const { t } = useTranslation()
  const { account, managementAgents, shopNames } = useExtensionHub()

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
