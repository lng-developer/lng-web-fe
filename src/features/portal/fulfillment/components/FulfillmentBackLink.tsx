import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'

import { workspaceRouteLinks } from '@/app/router/workspaceRoutes'

export function FulfillmentBackLink() {
  const { t } = useTranslation()
  const { state } = useLocation()
  const search = state?.fulfillmentSearch
  if (typeof search !== 'string') return null

  return (
    <Link to={{ pathname: workspaceRouteLinks.fulfillment, search }}>
      {t('portal.fulfillment.backToFulfillment')}
    </Link>
  )
}
