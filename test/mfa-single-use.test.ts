import { beforeAll, describe, expect, it } from 'vitest'
import { totpCode } from '../src/lib/totp'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function withTwoFactor() {
  const { c, email } = await registered(ctx.app)
  const s = await c.post('/api/auth/2fa/setup')
  const on = await c.post('/api/auth/2fa/enable', { code: totpCode(s.data.secret) })
  expect(on.status).toBe(200)
  return { c, email, secret: s.data.secret as string, recovery: on.data.recovery_codes as string[] }
}

async function passwordStep(email: string) {
  const fresh = client(ctx.app)
  const step1 = await fresh.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
  expect(step1.data.mfa_required).toBe(true)
  return { fresh, token: step1.data.mfa_token as string }
}

describe('two-factor sign-in step is single use', () => {
  it('one recovery code sent twice at the same moment signs in once', async () => {
    const { c, email, recovery } = await withTwoFactor()
    const { fresh, token } = await passwordStep(email)
    const other = client(ctx.app)
    const results = await Promise.all([
      fresh.post('/api/auth/login/mfa', { mfa_token: token, code: recovery[0] }),
      other.post('/api/auth/login/mfa', { mfa_token: token, code: recovery[0] })
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 401])
    expect((await c.get('/api/auth/preferences')).data.recovery_codes_left).toBe(7)
  })

  it('one sign-in token used twice at the same moment with an app code signs in once', async () => {
    const { email, secret } = await withTwoFactor()
    const { fresh, token } = await passwordStep(email)
    const other = client(ctx.app)
    const code = totpCode(secret)
    const results = await Promise.all([
      fresh.post('/api/auth/login/mfa', { mfa_token: token, code }),
      other.post('/api/auth/login/mfa', { mfa_token: token, code })
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 401])
  })

  it('a recovery code already spent through another sign-in token is refused and not counted twice', async () => {
    const { c, email, recovery } = await withTwoFactor()
    const a = await passwordStep(email)
    const b = await passwordStep(email)
    expect((await a.fresh.post('/api/auth/login/mfa', { mfa_token: a.token, code: recovery[1] })).status).toBe(200)
    expect((await b.fresh.post('/api/auth/login/mfa', { mfa_token: b.token, code: recovery[1] })).status).toBe(401)
    expect((await c.get('/api/auth/preferences')).data.recovery_codes_left).toBe(7)
    // The token that failed is still usable with a good code until it expires.
    expect((await b.fresh.post('/api/auth/login/mfa', { mfa_token: b.token, code: recovery[2] })).status).toBe(200)
  })

  it('turning on two-factor twice at the same moment keeps the first set of recovery codes', async () => {
    const { c } = await registered(ctx.app)
    const s = await c.post('/api/auth/2fa/setup')
    const code = totpCode(s.data.secret)
    const results = await Promise.all([
      c.post('/api/auth/2fa/enable', { code }),
      c.post('/api/auth/2fa/enable', { code })
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 409])
  })

  it('changing the password signs out other devices', async () => {
    const { c, email } = await registered(ctx.app)
    const other = client(ctx.app)
    expect((await other.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })).status).toBe(200)
    expect((await other.get('/api/auth/preferences')).status).toBe(200)
    expect((await c.post('/api/auth/change-password', { current_password: 'Str0ngPassw0rd', new_password: 'N3wStr0ngPassw0rd' })).status).toBe(200)
    expect((await other.get('/api/auth/preferences')).status).toBe(401)
    expect((await c.get('/api/auth/preferences')).status).toBe(200)
  })
})
