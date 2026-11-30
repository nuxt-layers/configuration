import type {
  ConfigurationAccessDecision, ConfigurationClock, ConfigurationDatabase,
  ConfigurationDirectory, ConfigurationGovernance, ConfigurationSettingDeclaration,
  ConfigurationSubjectResolver, ConfigurationTenants,
} from '../../shared/contracts'
import { runConfigurationMigrations } from '../database/migrations'
import {
  clearConfigurationComposition, provideConfigurationAccessDecision, provideConfigurationCatalogue,
  provideConfigurationClock, provideConfigurationDatabase, provideConfigurationDeployment,
  provideConfigurationDirectory, provideConfigurationGovernance, provideConfigurationPlatformGroup,
  provideConfigurationRetention, provideConfigurationSubjectResolver, provideConfigurationTenants,
} from './configuration-composition'

export interface ConfigurationComposition {
  database: ConfigurationDatabase & { migrationPool: ConfigurationDatabase['pool'], runtimeRole: string }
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
 * migrations and the scoped runtime connection have been verified. */
export async function composeConfiguration(input: ConfigurationComposition): Promise<void> {
  clearConfigurationComposition()
  try {
    const database = input.database
    const schema = database.schema ?? 'configuration'
    if (database.dialect !== 'postgres' || !database.migrationPool || !database.runtimeRole
      || database.migrationPool === database.pool) {
      throw new Error('Configuration requires separate migration and runtime connections.')
    }
    provideConfigurationCatalogue(input.catalogue ?? [])
    provideConfigurationDeployment(input.deployment ?? {})
    provideConfigurationDirectory(input.directory)
    provideConfigurationGovernance(input.governance)
    provideConfigurationAccessDecision(input.access)
    provideConfigurationSubjectResolver(input.subjectResolver)
    provideConfigurationPlatformGroup(input.platformGroupId)
    if (input.tenants) provideConfigurationTenants(input.tenants)
    if (input.clock) provideConfigurationClock(input.clock)
    if (input.retentionDays !== undefined) provideConfigurationRetention({ days: input.retentionDays })
    const identity = await database.pool.query('select current_user as role') as { rows: { role: string }[] }
    if (identity.rows[0]?.role !== database.runtimeRole) throw new Error('Configuration runtime role mismatch.')
    const migrationIdentity = await database.migrationPool.query('select current_user as role') as { rows: { role: string }[] }
    if (!migrationIdentity.rows[0]?.role || migrationIdentity.rows[0].role === database.runtimeRole) {
      throw new Error('Configuration migration role must differ from runtime role.')
    }
    await runConfigurationMigrations(database.migrationPool, schema, database.runtimeRole)
    // A real read with the runtime connection, not merely a TCP probe.
    await database.pool.query(`select "key" from "${schema}"."value" limit 0`)
    provideConfigurationDatabase(database)
  }
  catch (error) {
    clearConfigurationComposition()
    throw error
  }
}
