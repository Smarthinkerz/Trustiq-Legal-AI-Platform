import { beforeAll, describe, expect, it } from 'vitest'
import { gulfDate } from '../src/lib/dates'
import { intakeMessages } from '../src/services/lead-intake'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// An enquiry that arrives at 01:30 on 30 November in Muscat is stored as 29 November 21:30 UTC.
const EARLY_MUSCAT = '2026-11-29T21:30:00Z'

describe('Gulf calendar day of a stored timestamp', () => {
  it('reads timestamps as the Gulf day', () => {
    expect(gulfDate(EARLY_MUSCAT)).toBe('2026-11-30')
    expect(gulfDate(new Date(EARLY_MUSCAT))).toBe('2026-11-30')
    expect(gulfDate('2026-11-29T19:59:59Z')).toBe('2026-11-29')
    expect(gulfDate('2026-11-30T10:00:00+04:00')).toBe('2026-11-30')
  })

  it('tells the AI intake assistant the Gulf day the enquiry arrived', () => {
    const msgs = intakeMessages({ id: '1', org_id: '1', name: 'A', email: null, phone: null, message: 'Hello', practice_area: null, language: 'en', created_at: new Date(EARLY_MUSCAT) }, { jurisdiction: 'oman' })
    expect(msgs[1]!.content).toContain('Received: 2026-11-30')
  })

  it('notes the Gulf day on a client converted from an enquiry', async () => {
    const { c } = await registered(ctx.app)
    const lead = (await c.post('/api/website/leads', { name: 'Late Night Visitor', email: 'late@example.com', message: 'Question about a lease.' })).data.lead
    await ctx.db.query('UPDATE leads SET created_at = $1 WHERE id = $2', [EARLY_MUSCAT, lead.id])
    const conv = await c.post(`/api/website/leads/${lead.id}/convert`, { client: { name: 'Late Night Visitor', email: 'late@example.com' } })
    expect(conv.status).toBe(200)
    const client = await c.get(`/api/clients/${conv.data.client_id}`)
    expect(client.data.client.notes).toContain('From website enquiry (2026-11-30).')
  })
})
