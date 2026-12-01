import { afterEach, describe, expect, it } from 'vitest'
import pg from 'pg'
import { createDb, parseDateColumn, registerPgTypeParsers } from '../src/db'

const originalTz = process.env.TZ

describe('Postgres DATE columns', () => {
  afterEach(() => { process.env.TZ = originalTz })

  it('parse to midnight UTC on a Gulf host, so the calendar day never shifts', () => {
    process.env.TZ = 'Asia/Muscat'
    const d = parseDateColumn('2026-12-01') as Date
    expect(d.toISOString()).toBe('2026-12-01T00:00:00.000Z')
    expect(d.toISOString().slice(0, 10)).toBe('2026-12-01')
  })

  it('parse to midnight UTC on a host west of UTC too', () => {
    process.env.TZ = 'America/New_York'
    expect((parseDateColumn('2027-01-31') as Date).toISOString()).toBe('2027-01-31T00:00:00.000Z')
  })

  it('leaves special values to the default parser', () => {
    expect(parseDateColumn('infinity')).toBe(Infinity)
    expect(parseDateColumn('-infinity')).toBe(-Infinity)
  })

  it('is the parser the managed database client uses', () => {
    registerPgTypeParsers()
    expect(pg.types.getTypeParser(1082)).toBe(parseDateColumn)
    expect(pg.types.getTypeParser(20)('42')).toBe(42)
  })

  it('matches what the embedded database returns for the same value', async () => {
    process.env.TZ = 'Asia/Muscat'
    const db = await createDb({ databaseUrl: undefined, databaseSsl: false, pgliteDataDir: undefined } as any)
    try {
      const [row] = await db.query<{ d: Date }>(`SELECT '2026-12-01'::date AS d`)
      expect(new Date(row.d).toISOString()).toBe((parseDateColumn('2026-12-01') as Date).toISOString())
    } finally {
      await db.close()
    }
  })
})
