import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pg from 'pg'
import { expect, it } from 'vitest'
import { quoteSchema } from '../../server/database/migrations'

// Desktop uses the infrastructure-provisioned, regression-only owner. The
// independent acceptance owner (configuration_test) may contain persistent
// fixtures and must never be cleared by these suites.
export const desktop = process.env.CONFIGURATION_TEST_DESKTOP === '1'
export const adminUrl = process.env.CONFIGURATION_TEST_DATABASE_URL
export const testSchema = desktop ? 'configuration_regression' : 'configuration'
export const quotedTestSchema = quoteSchema(testSchema)
export const hasDatabase = desktop || Boolean(adminUrl)

if (desktop && adminUrl) throw new Error('Choose scoped Desktop or disposable database mode, not both.')

export function requireDatabaseInCi(): void {
  it('has a test database configured when running in CI', () => {
    if (process.env.CI) expect(hasDatabase, 'Configure the test database in CI').toBe(true)
  })
}

const tables = ['approval', 'value', 'change', 'history', 'outbox', 'tenant', 'processed_event']
const qualified = (names: string[]) => names.map(name => quotedTestSchema + '."' + name + '"').join(', ')

type Fixture = {
  migration: pg.Pool
  pool: pg.Pool
  runtimeRole: string
  reset: () => Promise<void>
  drop: () => Promise<void>
}

function fixture(migration: pg.Pool, pool: pg.Pool, runtimeRole: string, drop: () => Promise<void>): Fixture {
  return {
    migration, pool, runtimeRole,
    async reset() {
      // Deliberately use the owner for fixture reset, never grant TRUNCATE to runtime.
      await migration.query('truncate ' + qualified(tables) + ' restart identity')
    },
    drop,
  }
}

function desktopPool(kind: 'migration' | 'runtime'): pg.Pool {
  const root = process.env.LOCALAPPDATA
  if (!root) throw new Error('Protected Docker Desktop owner configuration required.')
  const directory = join(root, 'NuxtLayers', 'development', 'owners', testSchema)
  if (!existsSync(join(directory, 'roles-created'))) throw new Error('Provision the configuration_regression owner using infrastructure first.')
  const c = JSON.parse(readFileSync(join(directory, kind + '.json'), 'utf8'))
  if (c.schema !== testSchema || c.user !== 'nl_' + testSchema + '_' + kind
    || c.host !== '127.0.0.1' || c.port !== 5432 || c.database !== 'nuxt_layers'
    || typeof c.password !== 'string' || !/^[a-f0-9]{64}$/.test(c.password)) {
    throw new Error('Invalid protected Configuration regression owner credentials.')
  }
  return new pg.Pool({ host: c.host, port: c.port, database: c.database, user: c.user, password: c.password, connectionTimeoutMillis: 5000, max: 4 })
}

async function verifyScopedRole(pool: pg.Pool, kind: 'migration' | 'runtime'): Promise<void> {
  const { rows } = await pool.query(
    'select r.rolname, r.rolcanlogin, r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolreplication, r.rolbypassrls, r.rolinherit, '
    + "has_database_privilege(current_user, current_database(), 'CREATE') as db_create, "
    + "has_schema_privilege(current_user, n.oid, 'CREATE') as schema_create, "
    + "has_schema_privilege(current_user, n.oid, 'USAGE') as schema_usage, pg_get_userbyid(n.nspowner) as owner "
    + 'from pg_roles r join pg_namespace n on n.nspname = $1 where r.rolname = current_user', [testSchema],
  )
  const row = rows[0]
  if (!row || row.rolname !== 'nl_' + testSchema + '_' + kind || !row.rolcanlogin
    || row.rolsuper || row.rolcreatedb || row.rolcreaterole || row.rolreplication || row.rolbypassrls || row.rolinherit
    || row.db_create || row.schema_create !== (kind === 'migration') || !row.schema_usage
    || row.owner !== 'nl_' + testSchema + '_migration') {
    throw new Error('Configuration regression owner does not satisfy the scoped infrastructure contract.')
  }
}

async function createDesktopFixture(): Promise<Fixture> {
  const migration = desktopPool('migration')
  let runtime: pg.Pool | undefined
  let lock: pg.PoolClient | undefined
  try {
    const pool = runtime = desktopPool('runtime')
    await verifyScopedRole(migration, 'migration')
    await verifyScopedRole(pool, 'runtime')
    lock = await migration.connect()
    const key = 'configuration-regression:' + testSchema
    const { rows } = await lock.query('select pg_try_advisory_lock(hashtext($1)) as acquired', [key])
    if (!rows[0]?.acquired) throw new Error('Configuration regression schema is already in use.')
    const { rows: objects } = await lock.query(
      'select exists (select 1 from pg_class where relnamespace = n.oid '
      + 'union all select 1 from pg_proc where pronamespace = n.oid '
      + 'union all select 1 from pg_type where typnamespace = n.oid) as occupied '
      + 'from pg_namespace n where n.nspname = $1', [testSchema],
    )
    if (objects.length !== 1 || objects[0]?.occupied) {
      throw new Error('Regression schema is not empty; reconcile the dedicated owner explicitly before rerunning.')
    }
    const lease = lock
    return fixture(migration, pool, 'nl_' + testSchema + '_runtime', async () => {
      try {
        await pool.end()
        // Only objects created by Configuration migrations in this empty,
        // locked test schema. Never DROP SCHEMA, CASCADE or touch other owners.
        await lease.query('drop table if exists ' + qualified([...tables, 'migration']))
      } finally {
        lease.release(true)
        await migration.end()
      }
    })
  } catch (error) {
    lock?.release(true)
    await runtime?.end()
    await migration.end()
    throw error
  }
}

async function createDisposableFixture(): Promise<Fixture> {
  if (!adminUrl) throw new Error('Disposable PostgreSQL admin connection required.')
  const name = 'configuration_test_' + randomBytes(6).toString('hex')
  const role = 'configuration_runtime_' + randomBytes(6).toString('hex')
  const password = randomBytes(16).toString('hex')
  const admin = new pg.Client({ connectionString: adminUrl })
  const url = new URL(adminUrl)
  url.pathname = '/' + name
  const runtimeUrl = new URL(url)
  runtimeUrl.username = role
  runtimeUrl.password = password
  let databaseCreated = false
  let roleCreated = false
  async function cleanup() {
    const client = new pg.Client({ connectionString: adminUrl })
    await client.connect()
    try {
      if (databaseCreated) await client.query('drop database "' + name + '" with (force)')
      if (roleCreated) await client.query('drop role "' + role + '"')
    } finally { await client.end() }
  }
  await admin.connect()
  try {
    await admin.query('create database "' + name + '"')
    databaseCreated = true
    await admin.query('create role "' + role + '" login nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls password ' + "'" + password + "'")
    roleCreated = true
  } catch (error) {
    await cleanup()
    throw error
  } finally { await admin.end() }
  const migration = new pg.Pool({ connectionString: url.toString(), max: 4 })
  const pool = new pg.Pool({ connectionString: runtimeUrl.toString(), max: 4 })
  return fixture(migration, pool, role, async () => {
    try { await pool.end(); await migration.end() }
    finally { await cleanup() }
  })
}

export async function createTestDatabase(): Promise<Fixture> {
  return desktop ? createDesktopFixture() : createDisposableFixture()
}
