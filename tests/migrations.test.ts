import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runConfigurationMigrations } from '../server/database/migrations'
import { createTestDatabase, hasDatabase, requireDatabaseInCi, testSchema, quotedTestSchema } from './support/database'

requireDatabaseInCi()

describe.skipIf(!hasDatabase)('Migrations (PostgreSQL)', () => {
  let database: Awaited<ReturnType<typeof createTestDatabase>>

  beforeAll(async () => {
    database = await createTestDatabase()
  })

  afterAll(async () => {
    await database?.drop()
  })

  it('applies each migration once', async () => {
    expect(await runConfigurationMigrations(database.migration, testSchema, database.runtimeRole)).toEqual(['0001_values_changes_history_outbox', '0002_host_names', '0003_identity_events', '0004_account_scope', '0005_definition_evidence', '0006_governed_transitions'])
    expect(await runConfigurationMigrations(database.migration, testSchema, database.runtimeRole)).toEqual([])
  })

  it('gives the runtime role data access only: it owns nothing and alters nothing', async () => {
    const runtime = database.pool
    await runtime.query('insert into ' + quotedTestSchema + '."outbox" ("event", "created_at") values (\'{}\', now())')
    await expect(runtime.query('create table ' + quotedTestSchema + '."x" ("y" int)')).rejects.toThrow(/permission denied/)
    await expect(runtime.query('alter table ' + quotedTestSchema + '."value" add column "z" int')).rejects.toThrow(/must be owner/)
    expect((await runtime.query('select "id" from ' + quotedTestSchema + '."migration"')).rows).toHaveLength(6)
    await expect(runtime.query('delete from ' + quotedTestSchema + '."migration"')).rejects.toThrow(/permission denied/)
    await expect(runtime.query('truncate ' + quotedTestSchema + '."outbox"')).rejects.toThrow(/permission denied/)
  })
})
