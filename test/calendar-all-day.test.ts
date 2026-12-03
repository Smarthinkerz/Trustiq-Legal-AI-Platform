import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { beforeAll, describe, expect, it } from 'vitest'
import { gulfToday } from '../src/lib/dates'
import { registered, setup } from './helpers'

// The calendar month grid, its overdue list, the upcoming list and the team workload deadlines read an all-day event
// in the viewer's own time zone, so a lawyer in London saw an all-day hearing on the day before. Worse, the event form
// filled in that earlier day, so saving the event unchanged moved it back a day. All-day events are now saved at
// midnight Gulf time and read on their Gulf day in every view.

const APP_DIR = join(__dirname, '../public/static/app')
const I18N = pathToFileURL(join(APP_DIR, 'i18n.js')).href

// Runs an expression against the browser helpers in a separate Node process, so the viewer's zone can be chosen.
function inZone(tz: string, expr: string) {
  const script = `const m = await import(${JSON.stringify(I18N)}); process.stdout.write(JSON.stringify(${expr}))`
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ: tz } }).toString())
}

const ZONES = ['Asia/Muscat', 'Asia/Riyadh', 'Europe/London', 'America/New_York', 'Asia/Tokyo', 'Australia/Sydney', 'UTC']

describe('all-day events in the calendar', () => {
  it('saves an all-day event at Gulf midnight on the picked day, whatever the browser zone', () => {
    for (const tz of ZONES) expect(inZone(tz, `m.allDayStart('2026-12-02')`), tz).toBe('2026-12-01T20:00:00.000Z')
  })

  it('files an all-day event on its picked day for every viewer, and a saved day reads back unchanged', () => {
    for (const tz of ZONES) {
      expect(inZone(tz, `m.eventDay('2026-12-01T20:00:00.000Z', true)`), tz).toBe('2026-12-02')
      // What the event form fills in and saves again: the same moment, so editing never moves the event.
      expect(inZone(tz, `m.allDayStart(m.allDayOf(m.allDayStart('2026-12-02')))`), tz).toBe('2026-12-01T20:00:00.000Z')
    }
  })

  it('still files a timed event on the viewer’s local day', () => {
    expect(inZone('Asia/Muscat', `m.eventDay('2026-12-01T21:30:00.000Z', false)`)).toBe('2026-12-02')
    expect(inZone('Europe/London', `m.eventDay('2026-12-01T21:30:00.000Z', false)`)).toBe('2026-12-01')
  })

  it('counts an all-day deadline as overdue only once its day is over', () => {
    const now = `new Date('2026-12-02T10:00:00.000Z')` // 14:00 on 2 December in the Gulf
    const ev = (startsAt: string, extra = '') => `{ kind: 'deadline', all_day: true, starts_at: '${startsAt}'${extra} }`
    for (const tz of ZONES) {
      expect(inZone(tz, `m.eventOverdue(${ev('2026-12-01T20:00:00.000Z')}, ${now})`), tz).toBe(false) // due today
      expect(inZone(tz, `m.eventOverdue(${ev('2026-11-30T20:00:00.000Z')}, ${now})`), tz).toBe(true) // due yesterday
      expect(inZone(tz, `m.eventOverdue(${ev('2026-11-30T20:00:00.000Z', ", completed_at: '2026-12-01T08:00:00Z'")}, ${now})`), tz).toBe(false)
    }
    // A timed deadline is overdue as soon as its time has passed; a hearing is never on the overdue list.
    expect(inZone('UTC', `m.eventOverdue({ kind: 'filing', all_day: false, starts_at: '2026-12-02T09:00:00.000Z' }, ${now})`)).toBe(true)
    expect(inZone('UTC', `m.eventOverdue({ kind: 'hearing', all_day: true, starts_at: '2026-11-20T20:00:00.000Z' }, ${now})`)).toBe(false)
  })

  it('the views use the Gulf day rule for all-day events', () => {
    const cal = readFileSync(join(APP_DIR, 'views/calendar.js'), 'utf8')
    expect(cal).not.toMatch(/byDay\[localDate\(new Date\(e\.starts_at\)\)\]/)
    expect(cal).toMatch(/byDay\[eventDay\(e\.starts_at, e\.all_day\)\]/)
    expect(cal).toMatch(/allDay \? allDayStart\(f\.date\)/)
    expect(cal).toMatch(/e\.all_day \? allDayOf\(e\.starts_at\) : localDate\(start\)/)
    expect(readFileSync(join(APP_DIR, 'views/hearings.js'), 'utf8')).toMatch(/allDay \? allDayStart\(f\.next_date\)/)
    expect(readFileSync(join(APP_DIR, 'views/workload.js'), 'utf8')).toMatch(/fmtDate\(eventDay\(x\.starts_at, x\.all_day\)\)/)
    // The matter page flagged an all-day deadline as overdue from the first minute of its own due day.
    const cases = readFileSync(join(APP_DIR, 'views/cases.js'), 'utf8')
    expect(cases).not.toMatch(/new Date\(e\.starts_at\) < new Date\(\)/)
    expect(cases).toMatch(/\$\{eventOverdue\(e\) \?/)
  })
})

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('team workload deadlines', () => {
  it('say whether each deadline is all-day, so the view shows its Gulf day', async () => {
    const firm = await registered(ctx.app)
    const me = (await firm.c.get('/api/auth/me')).data.user
    const k = await firm.c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman' })
    const caseId = k.data.case.id as string
    await firm.c.patch(`/api/cases/${caseId}`, { assigned_to: me.id })
    const day = gulfToday()
    const gulfMidnight = new Date(Date.parse(`${day}T00:00:00Z`) - 4 * 3600_000).toISOString()
    const a = await firm.c.post('/api/events', { title: 'File defence', kind: 'filing', all_day: true, case_id: caseId, starts_at: gulfMidnight })
    expect(a.status).toBe(201)
    const b = await firm.c.post('/api/events', { title: 'Serve notice', kind: 'deadline', all_day: false, case_id: caseId, starts_at: new Date(Date.now() + 86400000).toISOString() })
    expect(b.status).toBe(201)

    const items = await firm.c.get(`/api/workload/${me.id}`)
    expect(items.status).toBe(200)
    const byTitle = Object.fromEntries(items.data.deadlines.map((d: any) => [d.title, d]))
    expect(byTitle['File defence'].all_day).toBe(true)
    expect(byTitle['File defence'].overdue).toBe(false)
    expect(byTitle['Serve notice'].all_day).toBe(false)
  })
})
