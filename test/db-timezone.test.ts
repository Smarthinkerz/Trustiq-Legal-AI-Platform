import { describe, expect, it } from 'vitest'
import { createDb } from '../src/db'

describe('embedded database clock', () => {
  it('runs its session in UTC whatever the host time zone, so CURRENT_DATE matches the app', async () => {
    const db = await createDb({ databaseUrl: undefined, databaseSsl: false, pgliteDataDir: undefined } as any)
    try {
      const [row] = await db.query<{ tz: string; d: string }>(`SELECT current_setting('TimeZone') AS tz, CURRENT_DATE::text AS d`)
      expect(row.tz).toBe('UTC')
      const before = new Date().toISOString().slice(0, 10)
      const after = new Date(Date.now() + 1000).toISOString().slice(0, 10)
      expect([before, after]).toContain(row.d)
    } finally {
      await db.close()
    }
  })
})
