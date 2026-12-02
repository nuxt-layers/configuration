import { normaliseError, type Catalogue, type Category, type Retry } from '@nuxt-layers/error-normalisation'
import { CONFIGURATION_ERROR_CODES, type ConfigurationErrorCode } from '../../shared/errors'

const categories: Record<ConfigurationErrorCode, Category> = {
  unauthenticated: 'unauthenticated', forbidden: 'forbidden', 'insufficient-assurance': 'forbidden',
  'validation-failed': 'invalid', conflict: 'conflict', unavailable: 'unavailable',
}
const retries: Record<ConfigurationErrorCode, Retry> = {
  unauthenticated: 'conditional', forbidden: 'no', 'insufficient-assurance': 'conditional',
  'validation-failed': 'no', conflict: 'conditional', unavailable: 'conditional',
}
const catalogue: Catalogue = {
  schemaVersion: 1, source: 'configuration', revision: '1',
  definitions: CONFIGURATION_ERROR_CODES.map(code => ({
    inputCode: code, code, category: categories[code], messageKey: 'configuration.error.' + code,
    retry: retries[code], severity: code === 'unavailable' ? 'error' : 'warning',
  })),
}

/** Caller-owned boundary policy: an unavailable write may have an unknown outcome. */
export function normaliseConfigurationFailure(raw: unknown, code: unknown) {
  return normaliseError(raw, code, catalogue, { outcome: 'unknown' }, { publicCode: true, diagnostic: true })
}
