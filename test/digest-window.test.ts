import { beforeAll, describe, expect, it } from 'vitest'
import { createLogger } from '../src/lib/logger'
import { runDailyDigest } from '../src/services/jobs'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const mailer = () => ({ configured: true, send: async (m: any) => { ctx.mails.push(m) } })
const quiet = createLogger('error', true)

describe('daily digest sending window', () => {
  it('waits for the next Gulf morning instead of sending after midnight Muscat, then sends once', async () => {
    const { c, me } = await registered(ctx.app)
    const r = await c.post('/api/tasks', { title: 'File the statement of defense', due_date: '2026-12-02', assigned_to: me.user.id })
    expect(r.status).toBe(201)
    const mine = () => ctx.mails.filter((m) => m.to === me.user.email)

    // 21:30 UTC on 1 December is 01:30 on 2 December in Muscat.
    expect(await runDailyDigest(ctx.db, mailer(), ctx.config, quiet, new Date('2026-12-01T21:30:00Z'))).toBe(0)
    // 02:00 UTC is still before the 08:00 Muscat send time.
    expect(await runDailyDigest(ctx.db, mailer(), ctx.config, quiet, new Date('2026-12-02T02:00:00Z'))).toBe(0)
    expect(mine()).toHaveLength(0)

    // 08:00 Muscat: the digest goes out, dated the Gulf day.
    await runDailyDigest(ctx.db, mailer(), ctx.config, quiet, new Date('2026-12-02T04:00:00Z'))
    expect(mine()).toHaveLength(1)
    expect(mine()[0].text).toContain('2026-12-02: File the statement of defense')

    // Later the same day nothing is sent twice.
    await runDailyDigest(ctx.db, mailer(), ctx.config, quiet, new Date('2026-12-02T15:00:00Z'))
    expect(mine()).toHaveLength(1)
  })

  it('still sends during the evening before midnight Muscat', async () => {
    const { c, me } = await registered(ctx.app)
    await c.post('/api/tasks', { title: 'Review the lease renewal', due_date: '2026-12-10', assigned_to: me.user.id })
    // 19:30 UTC is 23:30 Muscat, still 10 December.
    await runDailyDigest(ctx.db, mailer(), ctx.config, quiet, new Date('2026-12-10T19:30:00Z'))
    expect(ctx.mails.filter((m) => m.to === me.user.email)).toHaveLength(1)
  })
})
