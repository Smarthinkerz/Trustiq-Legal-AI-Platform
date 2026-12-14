import { beforeAll, describe, expect, it } from 'vitest'
import { totpCode } from '../src/lib/totp'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function resetLink(email: string) {
  expect((await client(ctx.app).post('/api/auth/forgot-password', { email })).status).toBe(200)
  const mail = ctx.mails.filter((m) => m.to === email).pop()!
  return mail.text.match(/token=([\w-]+)/)![1]!
}

describe('a new password retires older links and waiting sign ins', () => {
  it('an older reset link stops working once the password is reset with a newer one', async () => {
    const { email } = await registered(ctx.app)
    const older = await resetLink(email)
    const newer = await resetLink(email)
    const anon = client(ctx.app)
    expect((await anon.post('/api/auth/reset-password', { token: newer, password: 'N3wPassword!!' })).status).toBe(200)
    expect((await anon.post('/api/auth/reset-password', { token: older, password: 'Att4ckerPass!!' })).status).toBe(400)
    expect((await client(ctx.app).post('/api/auth/login', { email, password: 'N3wPassword!!' })).status).toBe(200)
  })

  it('a reset link sent before a password change stops working after it', async () => {
    const { c, email } = await registered(ctx.app)
    const link = await resetLink(email)
    expect((await c.post('/api/auth/change-password', { current_password: 'Str0ngPassw0rd', new_password: 'N3wPassword!!' })).status).toBe(200)
    expect((await client(ctx.app).post('/api/auth/reset-password', { token: link, password: 'Att4ckerPass!!' })).status).toBe(400)
  })

  it('a sign in started with the old password cannot finish with a code after the password changes', async () => {
    const { c, email } = await registered(ctx.app)
    const s = await c.post('/api/auth/2fa/setup')
    expect((await c.post('/api/auth/2fa/enable', { code: totpCode(s.data.secret) })).status).toBe(200)

    // Someone who knew the old password reaches the code step, then the owner changes the password.
    const other = client(ctx.app)
    const step1 = await other.post('/api/auth/login', { email, password: 'Str0ngPassw0rd' })
    expect(step1.data.mfa_required).toBe(true)
    expect((await c.post('/api/auth/change-password', { current_password: 'Str0ngPassw0rd', new_password: 'N3wPassword!!' })).status).toBe(200)
    const step2 = await other.post('/api/auth/login/mfa', { mfa_token: step1.data.mfa_token, code: totpCode(s.data.secret, Date.now() + 30_000) })
    expect(step2.status).toBe(401)
    expect((await other.get('/api/auth/preferences')).status).toBe(401)
    // The owner's own session keeps working.
    expect((await c.get('/api/auth/preferences')).status).toBe(200)
  })
})
