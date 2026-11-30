import { beforeAll, describe, expect, it } from 'vitest'
import { totpCode } from '../src/lib/totp'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('turning off two-factor authentication', () => {
  it('needs a signed-in user, the current password and a current code', async () => {
    const { c, email } = await registered(ctx.app)
    expect((await c.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: '000000' })).status).toBe(400)

    const s = await c.post('/api/auth/2fa/setup')
    expect((await c.post('/api/auth/2fa/enable', { code: totpCode(s.data.secret) })).status).toBe(200)
    expect((await c.get('/api/auth/preferences')).data).toMatchObject({ two_factor: true, recovery_codes_left: 8 })

    expect((await client(ctx.app).post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: totpCode(s.data.secret) })).status).toBe(401)
    expect((await c.post('/api/auth/2fa/disable', { password: 'Wr0ngPassw0rd', code: totpCode(s.data.secret) })).status).toBe(400)
    expect((await c.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: '000000' })).status).toBe(400)
    // Still on after the failed attempts.
    expect((await c.get('/api/auth/preferences')).data.two_factor).toBe(true)

    const off = await c.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: totpCode(s.data.secret) })
    expect(off.status).toBe(200)
    expect((await c.get('/api/auth/preferences')).data).toMatchObject({ two_factor: false, recovery_codes_left: 0 })

    // Sign-in no longer asks for a code, and the old secret cannot be re-enabled without a new setup.
    const fresh = client(ctx.app)
    const login = await fresh.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
    expect(login.status).toBe(200)
    expect(login.data.mfa_required).toBeFalsy()
    expect((await c.post('/api/auth/2fa/enable', { code: totpCode(s.data.secret) })).status).toBe(400)
  })

  it('preferences need a signed-in user and report two-factor as off by default', async () => {
    const { c } = await registered(ctx.app)
    const anon = client(ctx.app)
    expect((await anon.get('/api/auth/preferences')).status).toBe(401)
    const prefs = await c.get('/api/auth/preferences')
    expect(prefs.status).toBe(200)
    expect(prefs.data).toMatchObject({ two_factor: false, recovery_codes_left: 0 })
  })
})
