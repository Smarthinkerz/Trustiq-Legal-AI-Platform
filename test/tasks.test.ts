import { beforeAll, describe, expect, it } from 'vitest'
import { CHECKLISTS } from '../src/services/reference'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('Tasks', () => {
  it('needs a signed in user', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/tasks')).status).toBe(401)
    expect((await anon.post('/api/tasks', { title: 'File the defense' })).status).toBe(401)
  })

  it('creates, lists, completes and deletes a task for the firm', async () => {
    const { c, me } = await registered(ctx.app)
    const k = await c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman' })
    expect(k.status).toBe(201)
    const r = await c.post('/api/tasks', { title: 'File the defense', case_id: k.data.case.id, due_date: '2026-01-05', priority: 'high' })
    expect(r.status).toBe(201)
    expect(r.data.task).toMatchObject({ title: 'File the defense', assigned_to: me.user.id, status: 'open', priority: 'high' })

    const mine = await c.get('/api/tasks')
    expect(mine.data.items.map((t: any) => t.id)).toContain(r.data.task.id)
    expect(mine.data.items.find((t: any) => t.id === r.data.task.id).overdue).toBe(true)

    const done = await c.patch(`/api/tasks/${r.data.task.id}`, { status: 'done' })
    expect(done.data.task.completed_at).toBeTruthy()
    expect((await c.get('/api/tasks')).data.items.some((t: any) => t.id === r.data.task.id)).toBe(false)
    expect((await c.get('/api/tasks?status=done')).data.items.some((t: any) => t.id === r.data.task.id)).toBe(true)
    const reopened = await c.patch(`/api/tasks/${r.data.task.id}`, { status: 'open' })
    expect(reopened.data.task.completed_at).toBeNull()

    expect((await c.del(`/api/tasks/${r.data.task.id}`)).status).toBe(200)
    expect((await c.del(`/api/tasks/${r.data.task.id}`)).status).toBe(404)
  })

  it('keeps each firm to its own tasks, matters and team', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const kA = await a.c.post('/api/cases', { title: 'Firm A matter', jurisdiction: 'oman' })
    const task = (await a.c.post('/api/tasks', { title: 'Private to firm A' })).data.task

    // Firm B cannot see, change or delete firm A's task.
    expect((await b.c.get('/api/tasks?scope=all')).data.items.some((t: any) => t.id === task.id)).toBe(false)
    expect((await b.c.get(`/api/tasks?case_id=${kA.data.case.id}`)).data.items).toEqual([])
    expect((await b.c.patch(`/api/tasks/${task.id}`, { title: 'Changed by firm B' })).status).toBe(404)
    expect((await b.c.del(`/api/tasks/${task.id}`)).status).toBe(404)

    // Firm B cannot attach its tasks to firm A's matter or assign them to firm A's people.
    expect((await b.c.post('/api/tasks', { title: 'Sneaky', case_id: kA.data.case.id })).status).toBe(400)
    expect((await b.c.post('/api/tasks', { title: 'Sneaky', assigned_to: a.me.user.id })).status).toBe(400)
    expect((await b.c.post('/api/tasks/apply-checklist', { case_id: kA.data.case.id, checklist: 'litigation' })).status).toBe(400)

    const still = await ctx.db.one<{ title: string }>('SELECT title FROM tasks WHERE id = $1', [task.id])
    expect(still!.title).toBe('Private to firm A')
  })

  it('applies a checklist to a matter in the chosen language', async () => {
    const { c } = await registered(ctx.app)
    const k = await c.post('/api/cases', { title: 'Labor claim', jurisdiction: 'oman' })
    const r = await c.post('/api/tasks/apply-checklist', { case_id: k.data.case.id, checklist: 'litigation', language: 'ar' })
    expect(r.status).toBe(201)
    expect(r.data.created).toBe(CHECKLISTS.litigation!.length)
    const list = await c.get(`/api/tasks?case_id=${k.data.case.id}&pageSize=100`)
    expect(list.data.items.map((t: any) => t.title)).toContain(CHECKLISTS.litigation![0]!.ar)
  })
})
