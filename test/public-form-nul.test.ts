import { beforeAll, describe, expect, it } from 'vitest'
import { withoutNul } from '../src/lib/http'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const form = (fields: Record<string, string>) => ({ body: new URLSearchParams(fields).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } })

async function firmWithSite() {
  const owner = await registered(ctx.app)
  const slug = `firm-${crypto.randomUUID().slice(0, 8)}`
  const r = await owner.c.put('/api/website/site', { slug, published: true, chatbot_enabled: true, contact_email: 'hello@firm.test' })
  expect(r.status).toBe(200)
  return { ...owner, slug }
}

describe('NUL characters in public forms', () => {
  it('removes NUL from strings, arrays and objects and leaves other values alone', () => {
    expect(withoutNul('a\u0000b')).toBe('ab')
    expect(withoutNul({ name: 'x\u0000', list: ['\u0000y'], n: 3, nested: { t: 'z\u0000' } })).toEqual({ name: 'x', list: ['y'], n: 3, nested: { t: 'z' } })
    const file = new Blob(['a'])
    expect(withoutNul({ file }).file).toBe(file)
    expect(withoutNul(null)).toBeNull()
  })

  it('an enquiry with a NUL character is saved instead of failing', async () => {
    const { c, slug } = await firmWithSite()
    const res = await ctx.app.request(`/f/${slug}/contact`, {
      method: 'POST', ...form({ name: 'Salim\u0000 Al Harthy', email: 'salim@example.com', message: 'Unpaid\u0000 gratuity' })
    })
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toContain('sent=1')
    const leads = await c.get('/api/website/leads')
    expect(leads.data.items[0]).toMatchObject({ name: 'Salim Al Harthy', message: 'Unpaid gratuity' })
  })

  it('a chat message with a NUL character is stored with the conversation', async () => {
    const { slug } = await firmWithSite()
    ctx.ai.nextReply = 'Happy to help.'
    const r = await client(ctx.app).post(`/f/${slug}/chat`, { lang: 'en', message: 'Hello\u0000 there' })
    expect(r.status).toBe(200)
    expect(r.data.chat_id).toBeTruthy()
    const row = await ctx.db.one<{ messages: { content: string }[] }>('SELECT messages FROM site_chats WHERE id = $1', [r.data.chat_id])
    expect(row!.messages[0]!.content).toBe('Hello there')
  })

  it('a signature or decline with a NUL character is recorded', async () => {
    const owner = await registered(ctx.app)
    const doc = await owner.c.post('/api/documents', { title: 'Engagement letter', content: 'ENGAGEMENT LETTER', doc_type: 'other', language: 'en' })
    expect(doc.status).toBe(201)
    const sent = await owner.c.post('/api/signatures', { document_id: doc.data.document.id, signers: [{ name: 'Client One', email: 'one@example.com' }] })
    const token = sent.data.links[0].url.split('/sign/')[1]
    const res = await ctx.app.request(`/sign/${token}`, { method: 'POST', ...form({ action: 'sign', signed_name: 'Client\u0000 One', consent: 'on' }) })
    expect(res.status).toBe(303)
    const d = await owner.c.get(`/api/signatures/${sent.data.id}`)
    expect(d.data.signers[0]).toMatchObject({ status: 'signed', signed_name: 'Client One' })

    const sent2 = await owner.c.post('/api/signatures', { document_id: doc.data.document.id, signers: [{ name: 'Client Two', email: 'two@example.com' }] })
    const token2 = sent2.data.links[0].url.split('/sign/')[1]
    const res2 = await ctx.app.request(`/sign/${token2}`, { method: 'POST', ...form({ action: 'decline', reason: 'Fee\u0000 too high' }) })
    expect(res2.status).toBe(303)
    const d2 = await owner.c.get(`/api/signatures/${sent2.data.id}`)
    expect(d2.data.signers[0]).toMatchObject({ status: 'declined', decline_reason: 'Fee too high' })
  })
})
