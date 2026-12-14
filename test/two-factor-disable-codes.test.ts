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

async function signIn(email: string, code: string) {
  const fresh = client(ctx.app)
  const step1 = await fresh.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
  expect(step1.data.mfa_required).toBe(true)
  const step2 = await fresh.post('/api/auth/login/mfa', { mfa_token: step1.data.mfa_token, code })
  return { fresh, status: step2.status }
}

describe('turning off two-factor with the right kind of code', () => {
  it('refuses an app code that already signed in, and accepts the next one', async () => {
    const { email, secret } = await withTwoFactor()
    const code = totpCode(secret)
    const { fresh, status } = await signIn(email, code)
    expect(status).toBe(200)

    // Someone holding this new session who saw the code cannot reuse it to turn two-factor off.
    const replay = await fresh.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code })
    expect(replay.status).toBe(400)
    expect(replay.data.error.message).toMatch(/already been used/)
    expect((await fresh.get('/api/auth/preferences')).data.two_factor).toBe(true)

    const off = await fresh.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: totpCode(secret, Date.now() + 30_000) })
    expect(off.status).toBe(200)
    expect((await fresh.get('/api/auth/preferences')).data.two_factor).toBe(false)
  })

  it('a sign in waiting for a code when two-factor is turned off is asked to start again, not given a server error', async () => {
    const { c, email, secret } = await withTwoFactor()
    const code = totpCode(secret)
    const fresh = client(ctx.app)
    const step1 = await fresh.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
    expect((await c.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code })).status).toBe(200)
    const step2 = await fresh.post('/api/auth/login/mfa', { mfa_token: step1.data.mfa_token, code })
    expect(step2.status).toBe(401)
    expect(step2.data.error.message).toMatch(/sign in again/)
    const again = await fresh.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
    expect(again.status).toBe(200)
    expect(again.data.mfa_required).toBeFalsy()
  })

  it('accepts a recovery code for someone who lost their phone, once', async () => {
    const { email, recovery } = await withTwoFactor()
    // Signed in on a new phone with one recovery code, they turn two-factor off with another.
    const { fresh, status } = await signIn(email, recovery[0])
    expect(status).toBe(200)
    expect((await fresh.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: recovery[0] })).status).toBe(400)
    const off = await fresh.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: recovery[1].toLowerCase() })
    expect(off.status).toBe(200)
    expect((await fresh.get('/api/auth/preferences')).data).toMatchObject({ two_factor: false, recovery_codes_left: 0 })
  })

  it('still refuses a wrong code or a wrong password', async () => {
    const { c, recovery } = await withTwoFactor()
    expect((await c.post('/api/auth/2fa/disable', { password: 'Str0ngPassw0rd', code: 'AAAAA-BBBBB' })).status).toBe(400)
    expect((await c.post('/api/auth/2fa/disable', { password: 'Wr0ngPassw0rd', code: recovery[0] })).status).toBe(400)
    expect((await c.get('/api/auth/preferences')).data).toMatchObject({ two_factor: true, recovery_codes_left: 8 })
  })
})
