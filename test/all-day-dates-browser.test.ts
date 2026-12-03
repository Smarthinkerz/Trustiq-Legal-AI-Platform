import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'
import { gulfToday } from '../src/lib/dates'
import { client, registered, setup } from './helpers'

// The browser views showed an all-day event's day in the viewer's own time zone. An all-day hearing is saved at
// midnight Gulf time (20:00 UTC the day before), so a client following their case from London or New York saw it
// one day early. The views now read every all-day event on its Gulf calendar day, as the server does.

const APP_DIR = join(__dirname, '../public/static/app')
const I18N = pathToFileURL(join(APP_DIR, 'i18n.js')).href

// Formats in a separate Node process so the time zone of the viewer can be chosen.
function formatIn(tz: string, value: string, allDay: boolean) {
  const script = `const m = await import(${JSON.stringify(I18N)}); process.stdout.write(m.fmtEventDate(${JSON.stringify(value)}, ${allDay}, { hijri: false }))`
  return execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: tz } }).toString()
}

const ZONES = ['Asia/Muscat', 'Asia/Riyadh', 'Europe/London', 'America/New_York', 'UTC']

describe('all-day events in the browser views', () => {
  it('shows the picked day to every viewer, wherever they are', () => {
    for (const tz of ZONES) {
      // Saved from a Gulf browser (midnight Muscat), by a register (same) and by dictation (midnight UTC).
      expect(formatIn(tz, '2026-12-01T20:00:00.000Z', true)).toBe('2 Dec 2026')
      expect(formatIn(tz, '2026-12-02T00:00:00.000Z', true)).toBe('2 Dec 2026')
      // A plain day string is shown as is.
      expect(formatIn(tz, '2026-12-02', true)).toBe('2 Dec 2026')
    }
    expect(formatIn('UTC', '', true)).toBe('')
  })

  it('still shows a timed event at the viewer’s local time', () => {
    expect(formatIn('Asia/Muscat', '2026-12-02T05:30:00.000Z', false)).toBe('2 Dec 2026, 09:30')
    expect(formatIn('Europe/London', '2026-12-02T05:30:00.000Z', false)).toBe('2 Dec 2026, 05:30')
  })

  it('no view formats an all-day event with the viewer-zone date any more', () => {
    const views = join(APP_DIR, 'views')
    for (const f of readdirSync(views)) {
      const src = readFileSync(join(views, f), 'utf8')
      expect(src, f).not.toMatch(/all_day\s*\?\s*fmtDate\(/)
    }
  })
})

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const gulfMidnight = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 4 * 3600_000).toISOString()

describe('client portal next hearing', () => {
  it('keeps an all-day hearing as the next hearing for the whole of its day, marked as all-day', async () => {
    const firm = await registered(ctx.app)
    const cl = await firm.c.post('/api/clients', { name: 'Portal hearing client' })
    const k = await firm.c.post('/api/cases', { title: 'Rent dispute', jurisdiction: 'oman', client_id: cl.data.client.id })
    const caseId = k.data.case.id as string
    const inv = await firm.c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email: `portal-${crypto.randomUUID().slice(0, 8)}@example.test` })
    const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
    const portal = client(ctx.app)
    expect((await portal.post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)

    // A hearing today, all day: it started at Gulf midnight, which is already in the past.
    const today = gulfToday()
    const ev = await firm.c.post('/api/events', { title: 'Hearing', kind: 'hearing', all_day: true, case_id: caseId, starts_at: gulfMidnight(today) })
    expect(ev.status).toBe(201)

    const o = await portal.get('/api/portal/overview')
    expect(o.status).toBe(200)
    const row = o.data.cases.find((x: any) => x.id === caseId)
    expect(row.next_hearing).toBeTruthy()
    expect(new Date(row.next_hearing).toISOString()).toBe(gulfMidnight(today))
    expect(row.next_hearing_all_day).toBe(true)
  })

  it('does not list a timed hearing that has already started, or yesterday’s all-day hearing', async () => {
    const firm = await registered(ctx.app)
    const cl = await firm.c.post('/api/clients', { name: 'Past hearing client' })
    const k = await firm.c.post('/api/cases', { title: 'Labour claim', jurisdiction: 'oman', client_id: cl.data.client.id })
    const caseId = k.data.case.id as string
    const inv = await firm.c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email: `portal-${crypto.randomUUID().slice(0, 8)}@example.test` })
    const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
    const portal = client(ctx.app)
    expect((await portal.post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)

    const yesterday = new Date(Date.parse(`${gulfToday()}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
    await firm.c.post('/api/events', { title: 'Old hearing', kind: 'hearing', all_day: true, case_id: caseId, starts_at: gulfMidnight(yesterday) })
    await firm.c.post('/api/events', { title: 'Morning hearing', kind: 'hearing', case_id: caseId, starts_at: new Date(Date.now() - 3600_000).toISOString() })

    const o = await portal.get('/api/portal/overview')
    const row = o.data.cases.find((x: any) => x.id === caseId)
    expect(row.next_hearing).toBeNull()
  })
})
