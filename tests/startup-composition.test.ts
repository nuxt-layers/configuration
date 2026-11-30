import { afterEach, describe, expect, it, vi } from 'vitest'
import { composeConfiguration, type ConfigurationComposition } from '../server/utils/compose-configuration'
import { CONFIGURATION_MIGRATIONS } from '../server/database/migrations'
import { clearConfigurationComposition, useConfigurationDatabase } from '../server/utils/configuration-composition'

const input = (): ConfigurationComposition => ({
  database: {
    dialect: 'postgres', runtimeRole: 'nl_configuration_runtime',
    pool: { query: vi.fn(async (sql: string) => ({
      rows: sql.includes('pg_roles') ? [{ role: 'nl_configuration_runtime', restricted: true }]
        : sql.includes('"migration"') ? CONFIGURATION_MIGRATIONS.map(({ id }) => ({ id })) : [],
    })), connect: vi.fn() },
  },
  directory: { describeGroup: async () => null, describeActor: async () => null },
  governance: { describeGroup: async () => null, isOwner: async () => false, countOwners: async () => 0 },
  access: { allows: async () => false, countQualifying: async () => 0, riskOf: async () => 'low' },
  subjectResolver: { resolve: async () => null },
  platformGroupId: '01900000-0000-7000-8000-000000000001',
})

describe('Configuration startup composition', () => {
  afterEach(clearConfigurationComposition)
  it('registers the runtime database only after checking migrations and runtime reads', async () => {
    const options = input()
    await composeConfiguration(options)
    expect(useConfigurationDatabase().pool).toBe(options.database.pool)
    expect(options.database.pool.query).toHaveBeenCalledWith('select 1 from "configuration"."value" limit 0')
    expect(options.database.pool.connect).not.toHaveBeenCalled()
  })
  it('refuses an incorrect runtime identity', async () => {
    const options = input()
    vi.mocked(options.database.pool.query).mockResolvedValue({ rows: [{ role: 'postgres', restricted: false }] })
    await expect(composeConfiguration(options)).rejects.toThrow(/runtime role mismatch/)
    expect(() => useConfigurationDatabase()).toThrow()
  })
  it('fails closed when the database is offline', async () => {
    const options = input()
    vi.mocked(options.database.pool.query).mockRejectedValue(new Error('offline'))
    await expect(composeConfiguration(options)).rejects.toThrow('offline')
    expect(() => useConfigurationDatabase()).toThrow()
  })
  it('refuses missing migrations', async () => {
    const options = input()
    vi.mocked(options.database.pool.query).mockResolvedValueOnce({ rows: [{ role: 'nl_configuration_runtime', restricted: true }] }).mockResolvedValueOnce({ rows: [] })
    await expect(composeConfiguration(options)).rejects.toThrow(/migrations/)
    expect(() => useConfigurationDatabase()).toThrow()
  })
})
