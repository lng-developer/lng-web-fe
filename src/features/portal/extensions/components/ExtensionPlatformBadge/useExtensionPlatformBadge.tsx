const platformBadges = {
  AMAZON: { label: 'Amazon', color: 'orange' },
  ETSY: { label: 'Etsy', color: 'volcano' },
} as const

export const useExtensionPlatformBadge = (platform?: string | null) => {
  const normalized = platform?.toUpperCase()
  const values =
    normalized === 'AMAZON' || normalized === 'ETSY'
      ? platformBadges[normalized]
      : { label: 'Multi-platform', color: undefined }

  return [values, {}] as const
}
