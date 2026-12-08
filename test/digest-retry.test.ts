import { beforeAll, describe, expect, it } from 'vitest'
import { createLogger } from '../src/lib/logger'
import { runDailyDigest } from '../src/services/jobs'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const quiet = createLogger('error', true)
const smtpError = (code: string) => Object.assign(new Error(`smtp ${code}`), { code })

async function userWithTaskDue(day: string) {
  const { c, me } = await registered(ctx.app)
  const r = await c.post('/api/tasks', { title: 'Reply to the court registry', due_date: day, assigned_to: me.user.id })
  expect(r.status).toBe(201)
  return me.user.email as string
}

describe('daily digest when the mail server fails', () => {
  it('retries a digest on the next run when the mail server was down', async () => {
    const email = await userWithTaskDue('2031-05-06')
    const got: string[] = []
    let down = true
    const mailer = {
      configured: true,
      send: async (m: any) => {
        if (m.to !== email) return
        if (down) throw smtpError('ECONNECTION')
        got.push(m.text)
      }
    }
    await runDailyDigest(ctx.db, mailer, ctx.config, quiet, new Date('2031-05-06T04:00:00Z'))
    expect(got).toHaveLength(0)

    // Fifteen minutes later the mail server is back: the digest goes out, once.
    down = false
    await runDailyDigest(ctx.db, mailer, ctx.config, quiet, new Date('2031-05-06T04:15:00Z'))
    expect(got).toHaveLength(1)
    expect(got[0]).toContain('Reply to the court registry')
    await runDailyDigest(ctx.db, mailer, ctx.config, quiet, new Date('2031-05-06T04:30:00Z'))
    expect(got).toHaveLength(1)
  })

  it('does not retry an address the mail server rejected', async () => {
    const email = await userWithTaskDue('2031-05-08')
    let tries = 0
    const mailer = { configured: true, send: async (m: any) => { if (m.to === email) { tries++; throw smtpError('EENVELOPE') } } }
    await runDailyDigest(ctx.db, mailer, ctx.config, quiet, new Date('2031-05-08T04:00:00Z'))
    await runDailyDigest(ctx.db, mailer, ctx.config, quiet, new Date('2031-05-08T04:15:00Z'))
    expect(tries).toBe(1)
  })

  it('stops after three failures in a row and leaves everyone for the next run', async () => {
    for (let i = 0; i < 4; i++) await userWithTaskDue('2031-05-10')
    let tries = 0
    const down = { configured: true, send: async () => { tries++; throw smtpError('ECONNECTION') } }
    await runDailyDigest(ctx.db, down, ctx.config, quiet, new Date('2031-05-10T04:00:00Z'))
    expect(tries).toBe(3)

    const sentTo: string[] = []
    const up = { configured: true, send: async (m: any) => { sentTo.push(m.to) } }
    const sent = await runDailyDigest(ctx.db, up, ctx.config, quiet, new Date('2031-05-10T04:15:00Z'))
    expect(sent).toBeGreaterThanOrEqual(4)
    expect(new Set(sentTo).size).toBe(sentTo.length)
  })
})
