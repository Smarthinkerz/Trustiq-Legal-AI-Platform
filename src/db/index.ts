import pg from 'pg'
import type { Config } from '../config'
import { migrate } from './migrations'

export type Row = Record<string, any>

export interface Queryable {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>
}

export interface Db extends Queryable {
  one<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T | undefined>
  tx<T>(fn: (q: Queryable & { one: Db['one'] }) => Promise<T>): Promise<T>
  exec(sql: string): Promise<void>
  ping(): Promise<boolean>
  close(): Promise<void>
  kind: 'postgres' | 'pglite'
}

function withOne<Q extends Queryable>(q: Q): Q & { one: Db['one'] } {
  return Object.assign(q, {
    async one<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T | undefined> {
      const rows = await q.query<T>(sql, params)
      return rows[0]
    }
  })
}

const defaultDateParser = pg.types.getTypeParser(1082)

// DATE values become midnight UTC, the same as the embedded database. The pg default is midnight
// in the host's zone, so on a Gulf host every due date, expiry and hearing day printed one day early.
export const parseDateColumn = (v: string): unknown =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : defaultDateParser(v)

export function registerPgTypeParsers() {
  // Return BIGINT/COUNT as JS numbers and NUMERIC as floats; values in this app stay well below 2^53.
  pg.types.setTypeParser(20, (v) => Number(v))
  pg.types.setTypeParser(1700, (v) => Number(v))
  pg.types.setTypeParser(1082, parseDateColumn)
}

async function createPostgres(url: string, ssl: boolean): Promise<Db> {
  registerPgTypeParsers()
  const pool = new pg.Pool({
    connectionString: url,
    ssl: ssl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000
  })
  const query = async <T extends Row>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[]
  const db = withOne({
    kind: 'postgres' as const,
    query,
    async tx<T>(fn: (q: any) => Promise<T>) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const q = withOne({ query: async <R extends Row>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as R[] })
        const result = await fn(q)
        await client.query('COMMIT')
        return result
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        throw err
      } finally {
        client.release()
      }
    },
    async exec(sql: string) { await pool.query(sql) },
    async ping() { try { await pool.query('SELECT 1'); return true } catch { return false } },
    async close() { await pool.end() }
  })
  return db
}

async function createPglite(dataDir?: string, snapshot?: Blob): Promise<Db> {
  return (await openPglite(dataDir, snapshot)).db
}

// A migrated, empty embedded database. The test suite builds it once and every test database starts from it,
// which is several times faster than migrating a fresh database for each test file.
export async function pgliteSnapshot(): Promise<Blob> {
  const { lite, db } = await openPglite()
  await migrate(db)
  const blob = await lite.dumpDataDir('none')
  await lite.close()
  return blob
}

async function openPglite(dataDir?: string, snapshot?: Blob) {
  const { PGlite } = await import('@electric-sql/pglite')
  const lite = dataDir ? new PGlite(dataDir) : new PGlite(snapshot ? { loadDataDir: snapshot } : {})
  await lite.waitReady
  // PGlite takes the host's time zone. The app computes dates in UTC (as managed Postgres does by
  // default), so pin the session to UTC; otherwise CURRENT_DATE runs a day ahead of the app every
  // evening on a Gulf host and new records fall outside "today".
  await lite.exec(`SET TIME ZONE 'UTC'`)
  const normalize = (rows: any[]) => rows.map((r) => {
    for (const k of Object.keys(r)) {
      if (typeof r[k] === 'bigint') r[k] = Number(r[k])
    }
    return r
  })
  // PGlite runs a single connection, so transactions are serialised through a queue.
  let chain: Promise<unknown> = Promise.resolve()
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn)
    chain = next.catch(() => {})
    return next
  }
  const db = withOne({
    kind: 'pglite' as const,
    query: <T extends Row>(sql: string, params: unknown[] = []) => serial(async () => normalize((await lite.query(sql, params)).rows as any[]) as T[]),
    tx<T>(fn: (q: any) => Promise<T>) {
      return serial(() => lite.transaction(async (t) => {
        const q = withOne({ query: async <R extends Row>(sql: string, params: unknown[] = []) => normalize((await t.query(sql, params)).rows as any[]) as R[] })
        return fn(q)
      }))
    },
    exec: (sql: string) => serial(async () => { await lite.exec(sql) }),
    async ping() { try { await lite.query('SELECT 1'); return true } catch { return false } },
    async close() { await lite.close() }
  })
  return { lite, db }
}

// `pgliteSnapshot` (tests only) starts an in-memory embedded database from a migrated snapshot.
export async function createDb(config: Pick<Config, 'databaseUrl' | 'databaseSsl' | 'pgliteDataDir'>, opts: { pgliteSnapshot?: Blob } = {}): Promise<Db> {
  const db = config.databaseUrl
    ? await createPostgres(config.databaseUrl, config.databaseSsl)
    : await createPglite(config.pgliteDataDir, opts.pgliteSnapshot)
  await migrate(db)
  return db
}
