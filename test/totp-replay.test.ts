import { beforeAll, describe, expect, it } from 'vitest'
import { matchTotpStep, newTotpSecret, totpCode } from '../src/lib/totp'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function withTwoFactor() {
  const { c, email } = await registered(ctx.app)
  const s = await c.post('/api/auth/2fa/setup')
  const on = await c.post('/api/auth/2fa/enable', { code: totpCode(s.data.secret) })
  expect(on.status).toBe(200)
  return { email, secret: s.data.secret as string }
}

async function passwordStep(email: string) {
  const fresh = client(ctx.app)
  const step1 = await fresh.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
  expect(step1.data.mfa_required).toBe(true)
  return { fresh, token: step1.data.mfa_token as string }
}

describe('authenticator app codes sign in once', () => {
  it('reports the time step a code belongs to, within one step of drift', () => {
    const secret = newTotpSecret()
    const now = Date.now()
    const step = Math.floor(now / 30_000)
    expect(matchTotpStep(secret, totpCode(secret, now), now)).toBe(step)
    expect(matchTotpStep(secret, totpCode(secret, now + 30_000), now)).toBe(step + 1)
    expect(matchTotpStep(secret, totpCode(secret, now - 30_000), now)).toBe(step - 1)
    expect(matchTotpStep(secret, totpCode(secret, now + 90_000), now)).toBeNull()
    expect(matchTotpStep(secret, 'abcdef', now)).toBeNull()
  })

  it('refuses a code that already opened a sign in, and leaves the new sign-in token usable', async () => {
    const { email, secret } = await withTwoFactor()
    const code = totpCode(secret)
    const first = await passwordStep(email)
    expect((await first.fresh.post('/api/auth/login/mfa', { mfa_token: first.token, code })).status).toBe(200)

    // Someone who saw the code and knows the password tries it on a sign in of their own.
    const second = await passwordStep(email)
    const replay = await second.fresh.post('/api/auth/login/mfa', { mfa_token: second.token, code })
    expect(replay.status).toBe(401)
    expect(replay.data.error.message).toMatch(/already been used/)
    expect((await second.fresh.get('/api/auth/preferences')).status).toBe(401)

    // The owner retries with the next code on the same sign-in token.
    const next = await second.fresh.post('/api/auth/login/mfa', { mfa_token: second.token, code: totpCode(secret, Date.now() + 30_000) })
    expect(next.status).toBe(200)
    expect((await second.fresh.get('/api/auth/preferences')).status).toBe(200)
  })

  it('one code sent on two sign-in tokens at the same moment signs in once', async () => {
    const { email, secret } = await withTwoFactor()
    const code = totpCode(secret)
    const a = await passwordStep(email)
    const b = await passwordStep(email)
    const results = await Promise.all([
      a.fresh.post('/api/auth/login/mfa', { mfa_token: a.token, code }),
      b.fresh.post('/api/auth/login/mfa', { mfa_token: b.token, code })
    ])
    expect(results.map((r) => r.status).sort()).toEqual([200, 401])
  })

  it('a used code of one person does not block the same moment for another person', async () => {
    const one = await withTwoFactor()
    const two = await withTwoFactor()
    const a = await passwordStep(one.email)
    const b = await passwordStep(two.email)
    expect((await a.fresh.post('/api/auth/login/mfa', { mfa_token: a.token, code: totpCode(one.secret) })).status).toBe(200)
    expect((await b.fresh.post('/api/auth/login/mfa', { mfa_token: b.token, code: totpCode(two.secret) })).status).toBe(200)
  })
})
