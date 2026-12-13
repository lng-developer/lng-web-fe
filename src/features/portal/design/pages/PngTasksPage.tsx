import { useSearchParams } from 'react-router-dom'

import { ProductionWorkbenchPage } from '@/features/portal/production/pages/ProductionWorkbenchPage'

export function PngTasksPage() {
  const [params] = useSearchParams()
  // A channel change must drop cached rows and selections from the previous queue.
  return (
    <ProductionWorkbenchPage
      key={params.get('salesChannelCode')}
      dedicatedTab="scale"
      designType="CUSTOM_IMAGE"
    />
  )
}

export default PngTasksPage
