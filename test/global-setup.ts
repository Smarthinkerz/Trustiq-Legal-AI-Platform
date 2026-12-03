import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'
import type { TestProject } from 'vitest/node'
import { pgliteSnapshot } from '../src/db'

declare module 'vitest' {
  interface ProvidedContext { pgliteSnapshot: string }
}

// When TEST_DATABASE_URL is set, the suite runs against real PostgreSQL (as in CI) on a clean schema.
// Otherwise every test gets an embedded database. Those start from one migrated snapshot built here, instead of
// each test file migrating its own (about 0.4 s rather than 3 s per database).
export default async function ({ provide }: TestProject) {
  const url = process.env.TEST_DATABASE_URL
  if (url) {
    const client = new pg.Client({ connectionString: url })
    await client.connect()
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;')
    await client.end()
    return
  }
  const dir = mkdtempSync(join(tmpdir(), 'trustiq-test-db-'))
  const file = join(dir, 'migrated.tar')
  writeFileSync(file, Buffer.from(await (await pgliteSnapshot()).arrayBuffer()))
  provide('pgliteSnapshot', file)
  return () => rmSync(dir, { recursive: true, force: true })
}
