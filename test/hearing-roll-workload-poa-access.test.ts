import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A firm with an owner plus one member of each other role, all signed in.
async function firm() {
  const owner = await registered(ctx.app)
  const join = async (role: 'admin' | 'lawyer' | 'staff') => {
    const inv = await owner.c.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
    expect(inv.status).toBe(201)
    const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
    const c = client(ctx.app)
    const r = await c.post('/api/auth/accept-invite', { token, name: `${role} person`, password: 'Str0ngPassw0rd' })
    expect(r.status).toBe(201)
    return { c, id: r.data.user.id as string }
  }
  return { owner, admin: await join('admin'), lawyer: await join('lawyer'), staff: await join('staff') }
}

// A Gulf calendar day (days from today) and a time on it.
const muscat = (days: number, hm: string) => {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' })
  const iso = new Date(Date.parse(`${today}T${hm}:00+04:00`) + days * 86_400_000).toISOString()
  return { iso, day: new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' }) }
}

async function hearing(c: any, title: string, days = 3) {
  const { data: { case: k } } = await c.post('/api/cases', { title, jurisdiction: 'oman', court: 'Primary Court, Muscat' })
  const when = muscat(days, '09:00')
  const ev = await c.post('/api/events', { title: 'Hearing', kind: 'hearing', case_id: k.id, starts_at: when.iso })
  expect(ev.status).toBe(201)
  return { k, id: ev.data.event.id as string, day: when.day }
}

const aiNote = JSON.stringify({ summary: 'Short note.', objectives: ['Win'], arguments: [], requests: [], bring: [], risks: [], open_questions: [], checklist: [] })

describe('hearing preparation: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/hearing-prep/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/hearing-prep/${id}/ai`, { language: 'en' })).status).toBe(401)
    expect((await anon.put(`/api/hearing-prep/${id}/checklist`, { checklist: [] })).status).toBe(401)
    expect((await anon.get(`/api/hearing-prep/${id}/docx`)).status).toBe(401)
  })

  it('lets staff read, tick and print, but keeps the AI note to lawyers', async () => {
    const f = await firm()
    const h = await hearing(f.owner.c, 'Staff prep matter')
    expect((await f.staff.c.get(`/api/hearing-prep/${h.id}`)).status).toBe(200)
    expect((await f.staff.c.put(`/api/hearing-prep/${h.id}/checklist`, { checklist: [{ text: 'Print the memo', done: true }] })).status).toBe(200)
    const doc = await f.staff.c.get(`/api/hearing-prep/${h.id}/docx`)
    expect(doc.status).toBe(200)
    expect(doc.res.headers.get('content-type')).toContain('wordprocessingml')

    const calls = ctx.ai.calls.length
    expect((await f.staff.c.post(`/api/hearing-prep/${h.id}/ai`, { language: 'en' })).status).toBe(403)
    expect(ctx.ai.calls.length).toBe(calls)

    ctx.ai.nextReply = aiNote
    expect((await f.lawyer.c.post(`/api/hearing-prep/${h.id}/ai`, { language: 'en' })).status).toBe(201)
    // The staff tick survives the AI note.
    expect((await f.owner.c.get(`/api/hearing-prep/${h.id}`)).data.checklist).toContainEqual({ text: 'Print the memo', done: true })
  })

  it('never shows, changes or prints another firm\'s hearing, and never spends AI on it', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const h = await hearing(a.c, 'Secret matter of firm A')

    const peek = await b.c.get(`/api/hearing-prep/${h.id}`)
    expect(peek.status).toBe(404)
    expect(JSON.stringify(peek.data)).not.toContain('Secret matter of firm A')
    const calls = ctx.ai.calls.length
    ctx.ai.nextReply = aiNote
    expect((await b.c.post(`/api/hearing-prep/${h.id}/ai`, { language: 'en' })).status).toBe(404)
    expect(ctx.ai.calls.length).toBe(calls)
    ctx.ai.nextReply = null
    expect((await b.c.put(`/api/hearing-prep/${h.id}/checklist`, { checklist: [{ text: 'Planted', done: false }] })).status).toBe(404)
    expect((await b.c.get(`/api/hearing-prep/${h.id}/docx`)).status).toBe(404)
    expect(await ctx.db.query('SELECT 1 FROM hearing_preps WHERE event_id = $1', [h.id])).toEqual([])

    // A meeting is not a hearing.
    const meeting = await a.c.post('/api/events', { title: 'Client meeting', kind: 'meeting', case_id: h.k.id, starts_at: muscat(2, '10:00').iso })
    expect((await a.c.get(`/api/hearing-prep/${meeting.data.event.id}`)).status).toBe(404)
    expect((await a.c.get('/api/hearing-prep/not-an-id')).status).toBe(400)
  })
})

describe('court roll: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/roll?from=2026-12-01&to=2026-12-02')).status).toBe(401)
    expect((await anon.patch(`/api/roll/${crypto.randomUUID()}`, { attendee_id: null })).status).toBe(401)
  })

  it('lets staff read and print the roll but not choose who attends', async () => {
    const f = await firm()
    const h = await hearing(f.owner.c, 'Roll matter')
    const r = await f.staff.c.get(`/api/roll?from=${h.day}&to=${h.day}`)
    expect(r.status).toBe(200)
    expect(r.data.total).toBe(1)
    expect((await f.staff.c.get(`/api/roll?from=${h.day}&to=${h.day}&format=docx`)).status).toBe(200)
    expect((await f.staff.c.patch(`/api/roll/${h.id}`, { attendee_id: f.staff.id })).status).toBe(403)
    expect((await f.owner.c.get(`/api/roll?from=${h.day}&to=${h.day}`)).data.days[0].courts[0].hearings[0].attendee_id).toBeNull()
    // A lawyer may send staff to attend.
    expect((await f.lawyer.c.patch(`/api/roll/${h.id}`, { attendee_id: f.staff.id })).data.attendee_id).toBe(f.staff.id)
    expect((await f.staff.c.get(`/api/roll?from=${h.day}&to=${h.day}&who=me`)).data.total).toBe(1)
  })

  it('never lists another firm\'s hearings, even when filtering by one of its people', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const h = await hearing(a.c, 'Roll matter of firm A')
    const r = await b.c.get(`/api/roll?from=${h.day}&to=${h.day}&who=${a.me.user.id}`)
    expect(r.status).toBe(200)
    expect(r.data.total).toBe(0)
    expect(JSON.stringify(r.data)).not.toContain('Roll matter of firm A')
    expect((await b.c.get(`/api/roll?from=${h.day}&to=${h.day}&who=${a.me.user.id}&format=docx`)).status).toBe(200)
    expect((await a.c.get(`/api/roll?from=${h.day}&to=${h.day}`)).data.total).toBe(1)
  })
})

describe('team workload: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/workload')).status).toBe(401)
    expect((await anon.get(`/api/workload/${crypto.randomUUID()}`)).status).toBe(401)
    expect((await anon.post('/api/workload/reassign', { kind: 'task', id: crypto.randomUUID(), to: crypto.randomUUID() })).status).toBe(401)
  })

  it('never shows another firm\'s people or hands over another firm\'s work', async () => {
    const a = await firm()
    const b = await registered(ctx.app)
    const h = await hearing(a.owner.c, 'Workload matter of firm A')
    const task = (await a.owner.c.post('/api/tasks', { title: 'Firm A task', case_id: h.k.id, assigned_to: a.lawyer.id })).data.task

    expect((await b.c.get(`/api/workload/${a.lawyer.id}`)).status).toBe(404)
    const list = await b.c.get('/api/workload')
    expect(list.data.members.map((m: any) => m.id)).toEqual([b.me.user.id])

    // Firm B hands firm A's items to its own owner: nothing moves.
    expect((await b.c.post('/api/workload/reassign', { kind: 'hearing', id: h.id, to: b.me.user.id })).status).toBe(404)
    expect((await b.c.post('/api/workload/reassign', { kind: 'task', id: task.id, to: b.me.user.id })).status).toBe(404)
    expect((await b.c.post('/api/workload/reassign', { kind: 'matter', id: h.k.id, to: b.me.user.id })).status).toBe(404)
    const [ev] = await ctx.db.query('SELECT attendee_id FROM events WHERE id = $1', [h.id])
    expect(ev.attendee_id).toBeNull()
    const [t] = await ctx.db.query('SELECT assigned_to FROM tasks WHERE id = $1', [task.id])
    expect(t.assigned_to).toBe(a.lawyer.id)
    const [k] = await ctx.db.query('SELECT assigned_to FROM cases WHERE id = $1', [h.k.id])
    expect(k.assigned_to).not.toBe(b.me.user.id)

    // Admins may hand a matter over within their own firm.
    expect((await a.admin.c.post('/api/workload/reassign', { kind: 'matter', id: h.k.id, to: a.lawyer.id })).status).toBe(200)
  })
})

describe('power of attorney drafts: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/poa/draft?client_id=${id}&agents=${id}&scope=litigation_general`)).status).toBe(401)
    expect((await anon.put(`/api/poa/lawyers/${id}`, { bar_number: 'X' })).status).toBe(401)
  })

  it('lets staff draft, lets lawyers edit only their own details, and keeps other firms out', async () => {
    const f = await firm()
    const cl = (await f.owner.c.post('/api/clients', { name: 'Salim Al Hinai' })).data.client
    const q = `client_id=${cl.id}&agents=${f.lawyer.id}&scope=litigation_general`

    const doc = await f.staff.c.get(`/api/poa/draft?${q}`)
    expect(doc.status).toBe(200)
    expect(doc.res.headers.get('content-type')).toContain('wordprocessingml')
    // Staff cannot be named as an advocate.
    expect((await f.owner.c.get(`/api/poa/draft?client_id=${cl.id}&agents=${f.staff.id}&scope=litigation_general`)).status).toBe(400)

    expect((await f.lawyer.c.put(`/api/poa/lawyers/${f.lawyer.id}`, { bar_number: 'L-7' })).status).toBe(200)
    expect((await f.lawyer.c.put(`/api/poa/lawyers/${f.admin.id}`, { bar_number: 'L-8' })).status).toBe(403)
    expect((await f.staff.c.put(`/api/poa/lawyers/${f.lawyer.id}`, { bar_number: 'S-1' })).status).toBe(403)
    expect((await f.admin.c.put(`/api/poa/lawyers/${f.lawyer.id}`, { bar_number: 'L-9' })).status).toBe(200)

    // Another firm cannot draft for this client, nor tie the draft to this firm's matter.
    const b = await registered(ctx.app)
    const peek = await b.c.get(`/api/poa/draft?client_id=${cl.id}&agents=${b.me.user.id}&scope=litigation_general`)
    expect(peek.status).toBe(404)
    expect(JSON.stringify(peek.data)).not.toContain('Salim Al Hinai')
    const k = (await f.owner.c.post('/api/cases', { title: 'Firm A matter', jurisdiction: 'oman', client_id: cl.id })).data.case
    const own = (await b.c.post('/api/clients', { name: 'Firm B client' })).data.client
    expect((await b.c.get(`/api/poa/draft?client_id=${own.id}&case_id=${k.id}&agents=${b.me.user.id}&scope=litigation_general`)).status).toBe(404)
    expect(await ctx.db.query(`SELECT 1 FROM case_activity WHERE case_id = $1 AND kind = 'poa'`, [k.id])).toEqual([])
  })
})
