import type {
  ConfigurationAccessDecision, ConfigurationClock, ConfigurationDatabase,
  ConfigurationDirectory, ConfigurationGovernance, ConfigurationSettingDeclaration,
  ConfigurationSubjectResolver, ConfigurationTenants,
} from '../../shared/contracts'
import { validateConfigurationDeclarations } from '../../shared/contracts'
import { CONFIGURATION_MIGRATIONS, quoteSchema } from '../database/migrations'
import {
  clearConfigurationComposition, provideConfigurationAccessDecision, provideConfigurationCatalogue,
  provideConfigurationClock, provideConfigurationDatabase, provideConfigurationDeployment,
  provideConfigurationDirectory, provideConfigurationGovernance, provideConfigurationPlatformGroup,
  provideConfigurationRetention, provideConfigurationSubjectResolver, provideConfigurationTenants,
} from './configuration-composition'

export interface ConfigurationComposition {
  database: Omit<ConfigurationDatabase, 'migrationPool'> & { runtimeRole: string }
  directory: ConfigurationDirectory
  governance: ConfigurationGovernance
  access: ConfigurationAccessDecision
  subjectResolver: ConfigurationSubjectResolver
  platformGroupId: string
  tenants?: ConfigurationTenants
  catalogue?: readonly ConfigurationSettingDeclaration[]
  deployment?: Readonly<Record<string, unknown>>
  clock?: ConfigurationClock
  retentionDays?: number
}

/** Startup-only composition. No operational database is registered until
 * previously applied migrations and the scoped runtime connection have been verified. */
export async function composeConfiguration(input: ConfigurationComposition): Promise<void> {
  clearConfigurationComposition()
  try {
    const database = input.database
    const schema = database.schema ?? 'configuration'
    if (database.dialect !== 'postgres' || !database.runtimeRole || 'migrationPool' in database) {
      throw new Error('Configuration requires a scoped runtime connection only.')
    }
    const quoted = quoteSchema(schema)
    validateConfigurationDeclarations(input.catalogue ?? [])
    provideConfigurationCatalogue(input.catalogue ?? [])
    provideConfigurationDeployment(input.deployment ?? {})
    for (const declaration of input.catalogue ?? []) {
      const value = Object.hasOwn(input.deployment ?? {}, declaration.key) ? input.deployment![declaration.key] : declaration.default
      if (value !== undefined && await declaration.validate!({
        scope: 'deployment', scopeId: null, tenantId: null, key: declaration.key,
        value: declaration.schema.parse(value), definitionVersion: declaration.version!, phase: 'deployment',
      }) !== true) throw new Error('Configuration source-owner deployment constraint refused.')
    }
    provideConfigurationDirectory(input.directory)
    provideConfigurationGovernance(input.governance)
    provideConfigurationAccessDecision(input.access)
    provideConfigurationSubjectResolver(input.subjectResolver)
    provideConfigurationPlatformGroup(input.platformGroupId)
    if (input.tenants) provideConfigurationTenants(input.tenants)
    if (input.clock) provideConfigurationClock(input.clock)
    if (input.retentionDays !== undefined) provideConfigurationRetention({ days: input.retentionDays })
    const identity = await database.pool.query(
      'select rolname as role, not (rolsuper or rolcreatedb or rolcreaterole or rolreplication or rolbypassrls) as restricted from pg_roles where rolname = current_user',
    ) as { rows: { role: string, restricted: boolean }[] }
    if (identity.rows[0]?.role !== database.runtimeRole || identity.rows[0]?.restricted !== true) {
      throw new Error('Configuration runtime role mismatch or excessive privilege.')
    }
    const installed = await database.pool.query(`select "id" from ${quoted}."migration"`) as { rows: { id: string }[] }
    const expected = CONFIGURATION_MIGRATIONS.map(migration => migration.id)
    const ids = new Set(installed.rows.map(row => row.id))
    if (ids.size !== expected.length || expected.some(id => !ids.has(id))) {
      throw new Error('Configuration migrations are missing or incompatible.')
    }
    for (const table of ['value', 'change', 'approval', 'history', 'outbox', 'tenant', 'processed_event']) {
      await database.pool.query(`select 1 from ${quoted}."${table}" limit 0`)
    }
    provideConfigurationDatabase(database)
  }
  catch (error) {
    clearConfigurationComposition()
    throw error
  }
}
