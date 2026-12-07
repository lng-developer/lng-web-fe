import ListingImageSyncPanel from '@/features/portal/integrations/listing-images/components/ListingImageSyncPanel'
import { PageHeader } from '@/shared/ui'

import styles from './ExtensionImagesPage.module.scss'
import { useExtensionImagesPage } from './useExtensionImagesPage'

export const ExtensionImagesPage = () => {
  const [values, handles] = useExtensionImagesPage()
  const { account, managementAgents, shopNames } = values
  const { t } = handles

  return (
    <div className={styles.page}>
      <PageHeader
        title={t('legacyMenu.imageSync', { defaultValue: 'Listing Image Sync' })}
        description={t('portal.extensions.images.subtitle', {
          defaultValue:
            'Synchronize marketplace listing high-resolution gallery and mockup images to Ecomatrix System storage.',
        })}
      />

      <ListingImageSyncPanel
        account={account}
        agents={managementAgents}
        shopNames={shopNames}
        onlineAgentsOnly
      />
    </div>
  )
}
