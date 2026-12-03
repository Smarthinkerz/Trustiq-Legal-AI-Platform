import { beforeAll, describe, expect, it } from 'vitest'
import { gulfToday } from '../src/lib/dates'
import { registered, setup } from './helpers'

// All-day events are saved at midnight Gulf time, which is 20:00 UTC the day before. The dashboard started its
// upcoming list at UTC midnight, so today's all-day hearings and deadlines were missing from it all day, and it counted
// an all-day deadline as overdue from the first minute of its own due day.

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const DAY = 86_400_000
const gulfMidnight = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) - 4 * 3600_000).toISOString()
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)

describe('dashboard and the Gulf day', () => {
  it('lists today’s all-day events as upcoming and does not count today’s all-day deadline as overdue', async () => {
    const firm = await registered(ctx.app)
    const today = gulfToday()
    const add = async (title: string, kind: string, startsAt: string, allDay: boolean) => {
      const r = await firm.c.post('/api/events', { title, kind, all_day: allDay, starts_at: startsAt })
      expect(r.status).toBe(201)
    }
    await add('Hearing today', 'hearing', gulfMidnight(today), true)
    await add('Filing due today', 'filing', gulfMidnight(today), true)
    // Dictation saves an all-day date at midnight UTC: still due today, not overdue.
    await add('Dictated deadline today', 'deadline', `${today}T00:00:00.000Z`, true)
    await add('Deadline yesterday', 'deadline', gulfMidnight(shift(today, -1)), true)
    await add('Timed filing an hour ago', 'filing', new Date(Date.now() - 3600_000).toISOString(), false)
    await add('Hearing next week', 'hearing', gulfMidnight(shift(today, 7)), true)
    await add('Hearing yesterday', 'hearing', gulfMidnight(shift(today, -1)), true)

    const d = await firm.c.get('/api/dashboard')
    expect(d.status).toBe(200)
    // Overdue: yesterday's all-day deadline and the timed filing whose time has passed.
    expect(d.data.counts.overdue_deadlines).toBe(2)
    const titles = d.data.upcoming.map((e: any) => e.title)
    expect(titles).toEqual(expect.arrayContaining(['Hearing today', 'Filing due today', 'Dictated deadline today', 'Hearing next week']))
    expect(titles).not.toContain('Hearing yesterday')
    expect(titles).not.toContain('Deadline yesterday')
  })
})
