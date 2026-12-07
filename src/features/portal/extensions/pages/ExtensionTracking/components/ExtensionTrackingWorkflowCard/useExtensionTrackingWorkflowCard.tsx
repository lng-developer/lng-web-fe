import { useTranslation } from 'react-i18next'

export const useExtensionTrackingWorkflowCard = () => {
  const { t } = useTranslation()
  const title = t('portal.extensions.tracking.workflowTitle', {
    defaultValue: 'Automated Dispatch Workflow',
  })
  const steps = [
    {
      id: 'receive',
      title: t('extensionTracking.workflow.receive.title'),
      description: t('extensionTracking.workflow.receive.description'),
    },
    {
      id: 'sync',
      title: t('extensionTracking.workflow.sync.title'),
      description: t('extensionTracking.workflow.sync.description'),
    },
    {
      id: 'verify',
      title: t('extensionTracking.workflow.verify.title'),
      description: t('extensionTracking.workflow.verify.description'),
    },
  ] as const

  return [{ title, steps }, {}] as const
}
