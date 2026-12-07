import { Tag } from 'antd'

import { useExtensionPlatformBadge } from './useExtensionPlatformBadge'

export interface ExtensionPlatformBadgeProps {
  readonly platform?: string | null
}

export const ExtensionPlatformBadge = ({ platform }: ExtensionPlatformBadgeProps) => {
  const [values] = useExtensionPlatformBadge(platform)
  const { label, color } = values

  return <Tag color={color}>{label}</Tag>
}
