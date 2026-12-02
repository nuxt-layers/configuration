import { describe, expect, it, vi } from 'vitest'
import { CONFIGURATION_ERROR_CODES, CONFIGURATION_ERROR_STATUS, ConfigurationFailure } from '../shared/errors'
import { normaliseConfigurationFailure } from '../server/internal/error-normalisation'
import { configurationHttpError, toHttpError } from '../server/internal/http'

describe('operational Configuration error boundary', () => {
  it('preserves all existing public codes, statuses and message keys', () => {
    for (const code of CONFIGURATION_ERROR_CODES) {
      const error = configurationHttpError(code)
      expect(error.statusCode).toBe(CONFIGURATION_ERROR_STATUS[code])
      expect(error.data).toEqual({ code, messageKey: 'configuration.error.' + code })
      expect(toHttpError(error)).toBe(error)
    }
  })
  it('keeps public permission denials coarse and preserves approved conflict reasons', () => {
    expect(toHttpError(new ConfigurationFailure('forbidden', 'private-resource')).data).toEqual({ code: 'forbidden', messageKey: 'configuration.error.forbidden' })
    expect(toHttpError(new ConfigurationFailure('conflict', 'own-request')).data).toEqual({ code: 'conflict', messageKey: 'configuration.error.conflict', reason: 'own-request' })
  })
  it('normalises unavailability without inventing transaction or retry safety', () => {
    const result = normaliseConfigurationFailure(new Error('secret'), 'unavailable')
    expect(result.diagnostic).toMatchObject({ source: 'configuration', revision: '1', category: 'unavailable', outcome: 'unknown', retry: 'conditional' })
    expect(JSON.stringify(result)).not.toContain('secret')
  })
  it('does not pass through arbitrary framework errors or hostile exceptions', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      for (const raw of [{ statusCode: 418, data: { secret: 'private-payload' } }, new Proxy({}, { getPrototypeOf() { throw Error('private-payload') } })]) {
        const error = toHttpError(raw)
        expect(error.statusCode).toBe(503)
        expect(error.data).toEqual({ code: 'unavailable', messageKey: 'configuration.error.unavailable' })
      }
      expect(JSON.stringify(spy.mock.calls)).not.toContain('private-payload')
    } finally { spy.mockRestore() }
  })
})
