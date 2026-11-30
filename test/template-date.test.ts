import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { registered, setup } from './helpers'

// Run as a UTC host would (Railway and most containers), whatever the zone of this machine.
const hostZone = process.env.TZ
let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { process.env.TZ = 'UTC'; ctx = await setup() })
afterAll(() => { if (hostZone === undefined) delete process.env.TZ; else process.env.TZ = hostZone })
afterEach(() => { vi.useRealTimers() })

// 1 December 2026, 21:30 UTC is already 2 December (01:30) in Muscat.
const LATE_UTC = new Date(Date.UTC(2026, 11, 1, 21, 30))

describe('Template {{today}}', () => {
  it('uses the date where the matter is heard, not the server UTC date', async () => {
    const { c } = await registered(ctx.app)
    const k = await c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman' })
    const tpl = await c.post('/api/workspace/templates', { name: 'Cover letter', content: 'Dated {{today}}' })
    expect(tpl.status).toBe(201)

    vi.useFakeTimers({ toFake: ['Date'], now: LATE_UTC })
    const gen = await c.post(`/api/workspace/templates/${tpl.data.template.id}/generate`, { case_id: k.data.case.id })
    vi.useRealTimers()
    expect(gen.status).toBe(201)
    expect(gen.data.document.content).toBe('Dated 2 December 2026')
  })

  it("falls back to the firm's home jurisdiction without a matter", async () => {
    const { c } = await registered(ctx.app)
    expect((await c.patch('/api/org', { default_jurisdiction: 'oman' })).status).toBe(200)
    const tpl = await c.post('/api/workspace/templates', { name: 'Memo', content: '{{today}}' })

    vi.useFakeTimers({ toFake: ['Date'], now: LATE_UTC })
    const gen = await c.post(`/api/workspace/templates/${tpl.data.template.id}/generate`, {})
    vi.useRealTimers()
    expect(gen.status).toBe(201)
    expect(gen.data.document.content).toBe('2 December 2026')
  })
})
