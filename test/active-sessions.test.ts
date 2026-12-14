import { beforeAll, describe, expect, it } from 'vitest'
import { describeUserAgent } from '../src/lib/user-agent'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'

async function signInAgain(email: string, ua: string) {
  const other = client(ctx.app)
  const r = await other.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' }, { 'user-agent': ua })
  expect(r.status).toBe(200)
  return other
}

describe('signed in devices', () => {
  it('names common browsers and systems, and nothing it does not know', () => {
    expect(describeUserAgent(CHROME_WIN)).toEqual({ browser: 'Chrome', os: 'Windows' })
    expect(describeUserAgent(SAFARI_IPHONE)).toEqual({ browser: 'Safari', os: 'iPhone' })
    expect(describeUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'))
      .toEqual({ browser: 'Edge', os: 'macOS' })
    expect(describeUserAgent('Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0')).toEqual({ browser: 'Firefox', os: 'Android' })
    expect(describeUserAgent('curl/8.5.0')).toEqual({ browser: null, os: null })
    expect(describeUserAgent(null)).toEqual({ browser: null, os: null })
  })

  it('lists this account\'s devices with this one first, and never the whole session id', async () => {
    const { c, email } = await registered(ctx.app)
    await signInAgain(email, CHROME_WIN)
    await signInAgain(email, SAFARI_IPHONE)
    const other = await registered(ctx.app)
    const r = await c.get('/api/auth/sessions')
    expect(r.status).toBe(200)
    expect(r.data.items).toHaveLength(3)
    expect(r.data.items[0].current).toBe(true)
    expect(r.data.items.filter((s: any) => s.current)).toHaveLength(1)
    expect(r.data.items.map((s: any) => s.browser)).toEqual(expect.arrayContaining(['Chrome', 'Safari']))
    for (const s of r.data.items) expect(s.id).toMatch(/^[0-9a-f]{16}$/)
    expect(JSON.stringify(r.data)).not.toContain('user_agent')
    // Another firm's owner sees only their own device.
    expect((await other.c.get('/api/auth/sessions')).data.items).toHaveLength(1)
  })

  it('signs out one other device, but not this one and not another account\'s', async () => {
    const { c, email } = await registered(ctx.app)
    const phone = await signInAgain(email, SAFARI_IPHONE)
    const stranger = await registered(ctx.app)
    const list = (await c.get('/api/auth/sessions')).data.items
    const mine = list.find((s: any) => s.current)
    const phoneRow = list.find((s: any) => !s.current)

    expect((await c.del(`/api/auth/sessions/${mine.id}`)).status).toBe(400)
    expect((await stranger.c.del(`/api/auth/sessions/${phoneRow.id}`)).status).toBe(404)
    expect((await phone.get('/api/auth/me')).status).toBe(200)
    expect((await c.del('/api/auth/sessions/not-a-handle')).status).toBe(404)

    expect((await c.del(`/api/auth/sessions/${phoneRow.id}`)).status).toBe(200)
    expect((await phone.get('/api/auth/me')).status).toBe(401)
    expect((await c.get('/api/auth/me')).status).toBe(200)
    expect((await c.get('/api/auth/sessions')).data.items).toHaveLength(1)
    expect((await c.del(`/api/auth/sessions/${phoneRow.id}`)).status).toBe(404)
  })

  it('signs out every other device and keeps this one', async () => {
    const { c, email } = await registered(ctx.app)
    const a = await signInAgain(email, CHROME_WIN)
    const b = await signInAgain(email, SAFARI_IPHONE)
    const r = await c.post('/api/auth/sessions/sign-out-others')
    expect(r.status).toBe(200)
    expect(r.data.signed_out).toBe(2)
    expect((await a.get('/api/auth/me')).status).toBe(401)
    expect((await b.get('/api/auth/me')).status).toBe(401)
    expect((await c.get('/api/auth/me')).status).toBe(200)
    const audit = await ctx.db.query(`SELECT meta FROM audit_log WHERE action = 'auth.sessions_revoked' ORDER BY created_at DESC LIMIT 1`)
    expect(audit[0]?.meta?.count).toBe(2)
  })

  it('needs a signed in browser', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/auth/sessions')).status).toBe(401)
    expect((await anon.post('/api/auth/sessions/sign-out-others')).status).toBe(401)
  })
})
