export const vendorOperationPermissions = {
  catalog: 'VENDOR_INTEGRATIONS:READ_CATALOG',
  importCatalog: 'VENDOR_INTEGRATIONS:IMPORT_CATALOG',
  lines: 'VENDOR_INTEGRATIONS:LIST_LINES',
  order: 'VENDOR_INTEGRATIONS:READ_ORDER',
  tracking: 'VENDOR_INTEGRATIONS:READ_TRACKING',
  refresh: 'VENDOR_INTEGRATIONS:REFRESH_CREDENTIAL',
  test: 'VENDOR_INTEGRATIONS:TEST_CONNECTION',
  sync: 'VENDOR_PRODUCTS:SYNC',
  details: 'VENDORS:READ_DETAIL',
} as const

// Page discovery only. Operations and records need their own exact permission and scope.
const pages: Record<string, string[]> = {
  '/auth/accounts': ['ACCOUNTS:LIST'],
  '/auth/access-control': ['ROLES:READ', 'PERMISSIONS:READ', 'SCOPES:READ'],
  '/system/dashboard': ['SYSTEM:READ_HEALTH', 'SYSTEM:READ_ACCOUNT_COUNTS', 'AUDIT:READ'],
  '/organization': ['DEPARTMENTS:LIST', 'TEAMS:LIST', 'TEAM_MEMBERS:LIST'],
  '/portal/dashboard': ['DASHBOARD:', 'REVENUE_TARGETS:READ'],
  '/portal/orders': ['ORDERS:LIST', 'ORDER_CASES:READ'],
  '/portal/team-tasks': ['ORDERS:LIST', 'DESIGN:LIST', 'PRODUCTION:LIST'],
  '/portal/shops': ['SHOPS:LIST', 'SHOPS:LOOKUP'],
  '/portal/customers': ['CUSTOMERS:LIST'],
  '/portal/customizations': ['CUSTOMIZATIONS:LIST'],
  '/portal/catalog/product-types': ['PRODUCT_GROUPS:LIST'],
  '/portal/catalog/templates': ['INTERNAL_TEMPLATES:LIST'],
  '/portal/catalog': ['LISTINGS:LIST'],
  '/portal/listing': ['LISTINGS:LIST'],
  '/portal/chat': ['CHAT:LIST_CONVERSATIONS'],
  '/portal/design/files': ['DESIGN:LIST_FILES', 'DESIGN:LIST_PSD'],
  '/portal/design/scores': ['DESIGN:READ_SCORES', 'WORK_SCORES:READ', 'WORK_SCORES:READ_SELF'],
  '/portal/design': ['DESIGN:LIST'],
  '/portal/production/scores': ['WORK_SCORES:READ', 'WORK_SCORES:READ_SELF'],
  '/portal/production': ['PRODUCTION:LIST', 'PRODUCTION:READ_QUEUE'],
  '/portal/fulfillment': ['FULFILLMENT:LIST'],
  '/portal/shipments': ['SHIPMENTS:LIST'],
  '/portal/vendor-submissions': ['VENDOR_SUBMISSIONS:LIST'],
  '/portal/vendors': [
    ...Object.values(vendorOperationPermissions),
    'VENDORS:LIST',
    'VENDOR_PRODUCTS:LIST',
    'VENDOR_COST_CENTERS:LIST',
    'VENDOR_MIGRATION:READ',
  ],
  '/portal/mapping': [
    'MAPPING:',
    'FULFILLMENT_PLANS:',
    'NORMALIZATION_RULES:',
    'SKU_CONFIG_RULES:',
    'SKU_NORMALIZE_RULES:',
    'SEMANTIC_RULES:',
    'VALUE_ALIASES:',
    'VENDOR_ROUTING_RULES:',
  ],
  '/portal/integrations': [
    'ORDER_IMPORTS:',
    'FINANCE_IMPORTS:LIST',
    'FINANCE_IMPORTS:IMPORT_',
    'LISTING_IMAGE_SYNC:',
  ],
  '/portal/extensions/tracking': ['TRACKING_SUBMISSIONS:'],
  '/portal/extensions/images': ['LISTING_IMAGE_SYNC:'],
  '/portal/extensions': [
    'EXTENSION_AGENTS:',
    'EXTENSION_COMMANDS:',
    'EXTENSION_TOKENS:',
    'ORDER_SCHEDULES:',
    'TRACKING_SCHEDULES:',
    'FINANCE_SCHEDULES:',
  ],
  '/portal/finance/settlements': ['SETTLEMENTS:LIST'],
  '/portal/finance/cash-flow': ['CASH_FLOW:READ'],
  '/portal/finance/transactions': ['FINANCE_IMPORTS:READ_TRANSACTIONS'],
  '/portal/finance': ['FINANCE_SNAPSHOTS:LIST', 'REFUNDS:READ_REVIEWS', 'REFUNDS:LIST_UNALLOCATED'],
  '/portal/reports/product-sales': ['REPORTS:READ_PRODUCT_SALES'],
  '/portal/reports': ['REPORTS:READ_'],
  '/portal/audit': ['AUDIT:READ'],
  '/portal/monitoring': ['SYSTEM:READ_LOGS', 'SYSTEM:READ_INDEX_USAGE'],
  '/portal/media': ['MEDIA:LIST', 'MEDIA:UPLOAD'],
  '/portal/work-scores': ['WORK_SCORES:READ', 'WORK_SCORES:READ_SELF', 'WORK_SCORE_RULES:READ'],
}

export function canOpenActionPage(url: string, grants: Set<string>) {
  const path = url.split('?')[0].replace(/\/$/, '')
  if (/^\/auth\/accounts\/[^/]+\/access$/.test(path)) return grants.has('ACCESS_ASSIGNMENTS:READ')
  if (/^\/auth\/accounts\/[^/]+\/security$/.test(path))
    return ['RESET_PASSWORD', 'REVOKE_SESSIONS', 'CHANGE_STATUS', 'ARCHIVE'].some((code) =>
      grants.has('ACCOUNTS:' + code),
    )
  if (path.startsWith('/auth/accounts/')) return grants.has('ACCOUNTS:READ')
  if (/^\/portal\/vendors\/products\/[^/]+\/cost-centers\/new$/.test(path))
    return grants.has('VENDOR_COST_CENTERS:CREATE')
  if (/^\/portal\/vendors\/cost-centers\/[^/]+\/edit$/.test(path))
    return grants.has('VENDOR_COST_CENTERS:UPDATE')
  if (/^\/portal\/reports\/(amazon|etsy)\/order-cost$/.test(path))
    return grants.has('REPORTS:READ_ORDER_PROFIT')
  if (/^\/portal\/reports\/(amazon|etsy)\/ads$/.test(path))
    return grants.has('REPORTS:READ_ADS_SELLER_DAILY')
  if (/^\/portal\/reports\/(amazon|etsy)\/sales$/.test(path))
    return grants.has('REPORTS:READ_SELLER_DAILY')
  if (path === '/portal/vendors') {
    const tab = new URLSearchParams(url.split('?')[1]).get('tab')
    if (tab === 'products') return grants.has('VENDOR_PRODUCTS:LIST')
    if (tab === 'migration') return grants.has('VENDOR_MIGRATION:READ')
  }
  if (path.startsWith('/portal/vendors/products/') && path.endsWith('/cost-centers'))
    return grants.has('VENDOR_COST_CENTERS:LIST')
  if (path.startsWith('/portal/vendors/cost-centers/'))
    return grants.has('VENDOR_COST_CENTERS:LIST')
  const key = Object.keys(pages).find((root) => path === root || path.startsWith(root + '/'))
  return Boolean(
    key &&
    pages[key].some((code) =>
      code.endsWith(':') || code.endsWith('_')
        ? [...grants].some((grant) => grant.startsWith(code))
        : grants.has(code),
    ),
  )
}
