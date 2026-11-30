import { afterEach, describe, expect, it, vi } from 'vitest'
import { composeConfiguration, type ConfigurationComposition } from '../server/utils/compose-configuration'
import { clearConfigurationComposition, useConfigurationDatabase } from '../server/utils/configuration-composition'

const input = (): ConfigurationComposition => ({
  database: {
    dialect: 'postgres', runtimeRole: 'nl_configuration_runtime',
    pool: { query: vi.fn(async () => ({ rows: [{ role: 'nl_configuration_runtime' }] })), connect: vi.fn() },
    migrationPool: { query: vi.fn(async () => ({ rows: [{ role: 'nl_configuration_migration' }] })), connect: vi.fn(async () => ({
      query: vi.fn(async () => ({ rows: [] })), release: vi.fn(),
    })) },
  },
  directory: { describeGroup: async () => null, describeActor: async () => null },
  governance: { describeGroup: async () => null, isOwner: async () => false, countOwners: async () => 0 },
  access: { allows: async () => false, countQualifying: async () => 0, riskOf: async () => 'low' },
  subjectResolver: { resolve: async () => null },
  platformGroupId: '01900000-0000-7000-8000-000000000001',
})

describe('Configuration startup composition', () => {
  afterEach(clearConfigurationComposition)
  it('registers the runtime database only after migration and a runtime read', async () => {
    const options = input()
    await composeConfiguration(options)
    expect(useConfigurationDatabase().pool).toBe(options.database.pool)
    expect(options.database.pool.query).toHaveBeenCalledWith('select "key" from "configuration"."value" limit 0')
  })
  it('refuses an incorrect runtime identity without migrating', async () => {
    const options = input()
    vi.mocked(options.database.pool.query).mockResolvedValue({ rows: [{ role: 'postgres' }] })
    await expect(composeConfiguration(options)).rejects.toThrow(/runtime role mismatch/)
    expect(options.database.migrationPool.connect).not.toHaveBeenCalled()
    expect(() => useConfigurationDatabase()).toThrow()
  })
  it('fails closed when the migration connection fails', async () => {
    const options = input()
    vi.mocked(options.database.migrationPool.connect).mockRejectedValue(new Error('offline'))
    await expect(composeConfiguration(options)).rejects.toThrow('offline')
    expect(() => useConfigurationDatabase()).toThrow()
  })
  it('refuses using the same pool for migrations and runtime', async () => {
    const options = input()
    options.database.migrationPool = options.database.pool
    await expect(composeConfiguration(options)).rejects.toThrow(/separate/)
    expect(() => useConfigurationDatabase()).toThrow()
  })
})
