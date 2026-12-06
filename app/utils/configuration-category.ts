/** Presentation-only grouping; no new catalogue, dependency or access rule. */
export function configurationCategory(key: string): string {
  if (key === 'site.default-locale') return 'localisation'
  if (key === 'site.logo' || key === 'site.default-theme') return 'appearance'
  const prefix = key.split('.')[0] || 'other'
  return prefix === 'site' || prefix === 'all' ? 'general' : prefix
}
