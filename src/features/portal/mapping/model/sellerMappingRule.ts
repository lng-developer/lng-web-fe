import type { MappingRuleInput } from '../api/mappingApi'

export function isSellerMappingRule(rule?: MappingRuleInput) {
  return (
    rule?.segmentRole === 'EMPLOYEE' &&
    rule.segmentIndex === 0 &&
    rule.outputAction === 'REPLACE_SEGMENT'
  )
}
