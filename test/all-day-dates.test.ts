import { beforeAll, describe, expect, it } from 'vitest'
import { gulfToday } from '../src/lib/dates'
import { createLogger } from '../src/lib/logger'
import { desiredItems } from '../src/services/google-calendar'
import { clientUpdateText } from '../src/services/hearings'
import { runDailyDigest } from '../src/services/jobs'
import { registered, setup } from './helpers'

// The calendar saves an all-day event at the browser's local midnight. For a lawyer in Muscat or Dubai that is
// 20:00 UTC the day before. Every place that prints or exports the day must still show the day the lawyer picked.

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const DAY = 86_400_000
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
// Midnight Gulf time (UTC+4) on the given day, as the browser sends it.
const gulfMidnight = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 4 * 3600_000).toISOString()

describe('all-day events keep the day the lawyer picked', () => {
  it('exports the right day to the calendar feed and to Google Calendar', async () => {
    const { c, me } = await registered(ctx.app)
    const day = addDays(gulfToday(), 5)
    const r = await c.post('/api/events', { title: 'Deadline to file the appeal', kind: 'deadline', all_day: true, starts_at: gulfMidnight(day) })
    expect(r.status).toBe(201)

    const feed = await c.post('/api/auth/calendar-token')
    const path = new URL(feed.data.calendar_url).pathname
    const ics = await (await ctx.app.request(path)).text()
    const block = ics.split('BEGIN:VEVENT').find((b) => b.includes('Deadline to file the appeal'))!
    expect(block).toContain(`DTSTART;VALUE=DATE:${day.replace(/-/g, '')}`)
    expect(block).toContain(`DTEND;VALUE=DATE:${addDays(day, 1).replace(/-/g, '')}`)

    const items = await desiredItems(ctx.db, me.user.id, me.org.id, ctx.config.appUrl)
    const item = [...items.values()].find((i: any) => String(i.summary).includes('Deadline to file the appeal')) as any
    expect(item.start).toEqual({ date: day })
    expect(item.end).toEqual({ date: addDays(day, 1) })
  })

  it('still exports a dictated all-day event (saved at midnight UTC) on its own day', async () => {
    const { c, me } = await registered(ctx.app)
    const day = addDays(gulfToday(), 6)
    await c.post('/api/events', { title: 'Dictated filing day', kind: 'filing', all_day: true, starts_at: `${day}T00:00:00.000Z` })
    const items = await desiredItems(ctx.db, me.user.id, me.org.id, ctx.config.appUrl)
    const item = [...items.values()].find((i: any) => String(i.summary).includes('Dictated filing day')) as any
    expect(item.start).toEqual({ date: day })
  })

  it('lists the event in the digest on its own Gulf day, dated correctly', async () => {
    const { c, me } = await registered(ctx.app)
    await c.post('/api/events', { title: 'Mediation session', kind: 'meeting', all_day: true, starts_at: gulfMidnight('2031-03-15') })
    const mine = () => ctx.mails.filter((m) => m.to === me.user.email)
    const mailer = { configured: true, send: async (m: any) => { ctx.mails.push(m) } }
    // 08:00 Muscat on 15 March.
    await runDailyDigest(ctx.db, mailer, ctx.config, createLogger('error', true), new Date('2031-03-15T04:00:00Z'))
    expect(mine()).toHaveLength(1)
    expect(mine()[0].text).toContain('Sat 15 Mar: Mediation session')
  })

  it('tells the client the right day for an all-day next hearing', () => {
    const text = clientUpdateText({
      outcome: 'adjourned', caseRef: '2026-0002', caseTitle: 'Lease dispute', hearingAt: new Date(gulfMidnight('2026-10-01')), hearingAllDay: true, jurisdiction: 'oman',
      next: { at: new Date(gulfMidnight('2026-11-03')), allDay: true, location: 'Muscat Primary Court' }
    })
    expect(text).toContain('Tuesday, 3 November 2026')
    expect(text).not.toContain('Monday, 2 November 2026')
  })
})
