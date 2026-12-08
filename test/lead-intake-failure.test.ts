import { beforeAll, describe, expect, it } from 'vitest'
import { HttpError } from '../src/lib/errors'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const busy = async () => { throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please retry in a moment.') }

async function withAi<T>(complete: typeof ctx.ai.complete, run: () => Promise<T>): Promise<T> {
  const real = ctx.ai.complete
  ctx.ai.complete = complete
  try { return await run() } finally { ctx.ai.complete = real }
}

describe('Enquiry conflict check when the AI service fails', () => {
  it('still saves the conflict check on a new enquiry when the AI is busy', async () => {
    const { c } = await registered(ctx.app)
    const gulf = await c.post('/api/clients', { name: 'Gulf Trading LLC', kind: 'company' })
    await c.post('/api/cases', { title: 'Debt recovery', jurisdiction: 'oman', client_id: gulf.data.client.id, opposing_party: 'Salim Al Harthy' })
    const lead = await c.post('/api/website/leads', { name: 'Salim Al Harthy', email: 'salim@example.com', message: 'Gulf Trading LLC has not paid my wages.' })
    expect(lead.status).toBe(201)
    // The background task passes the error on, so it is logged; the conflict check is saved first.
    await expect(withAi(busy, () => ctx.runDeferred())).rejects.toThrow('busy')

    const saved = (await c.get('/api/website/leads')).data.items.find((l: any) => l.id === lead.data.lead.id)
    expect(saved.intake).toBeNull()
    // The enquirer is the opposing party in a current matter: the lawyer must see this before replying.
    expect(saved.conflicts.blocking.map((b: any) => b.type)).toContain('client_is_opposing')
  })

  it('reports a failed re-run and keeps checking the parties found earlier', async () => {
    const { c } = await registered(ctx.app)
    const lead = await c.post('/api/website/leads', { name: 'Huda Al Busaidi', email: 'huda@example.com', message: 'My landlord Sea View LLC kept my deposit.' })
    ctx.ai.nextReply = JSON.stringify({ summary_en: 'Deposit dispute.', practice_area: 'real_estate', urgency: 'soon', opposing_parties: ['Sea View LLC'], other_parties: [], questions: [] })
    await ctx.runDeferred()
    let saved = (await c.get('/api/website/leads')).data.items.find((l: any) => l.id === lead.data.lead.id)
    expect(saved.intake.opposing_parties).toEqual(['Sea View LLC'])
    expect(saved.conflicts.blocking).toEqual([])

    // The firm then takes on Sea View LLC as a client; a re-run while the AI is busy must still flag it.
    await c.post('/api/clients', { name: 'Sea View LLC', kind: 'company' })
    const r = await withAi(busy, () => c.post(`/api/website/leads/${lead.data.lead.id}/intake`))
    expect(r.status).toBe(503)
    expect(r.data.error.code).toBe('ai_busy')
    saved = (await c.get('/api/website/leads')).data.items.find((l: any) => l.id === lead.data.lead.id)
    expect(saved.intake.opposing_parties).toEqual(['Sea View LLC'])
    expect(saved.conflicts.blocking.map((b: any) => b.type)).toContain('opposing_is_client')
  })

  it('counts the AI call when its reply cannot be read', async () => {
    const { c } = await registered(ctx.app)
    const lead = await c.post('/api/website/leads', { name: 'Nasser', email: 'n@example.com', message: 'I need help with a contract.' })
    ctx.ai.nextReply = 'not json at all'
    await expect(ctx.runDeferred()).rejects.toThrow('not valid JSON')
    const saved = (await c.get('/api/website/leads')).data.items.find((l: any) => l.id === lead.data.lead.id)
    expect(saved.intake).toBeNull()
    expect(saved.conflicts).toEqual({ blocking: [], existing_clients: [] })
    const [u] = await ctx.db.query(`SELECT count(*)::int AS n FROM ai_usage WHERE feature = 'lead_intake' AND org_id = $1`, [saved.org_id])
    expect(u.n).toBe(1)
  })
})
