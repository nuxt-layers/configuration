import type { ConfigurationRisk } from '../../shared/contracts'

/** Classification only: this mapping never authorises or applies a change. */
const riskTones = {
  low: 'success',
  medium: 'info',
  high: 'warning',
  critical: 'error',
} as const satisfies Record<ConfigurationRisk, 'success' | 'info' | 'warning' | 'error'>

export function configurationRiskTone(risk: ConfigurationRisk) {
  return riskTones[risk]
}
