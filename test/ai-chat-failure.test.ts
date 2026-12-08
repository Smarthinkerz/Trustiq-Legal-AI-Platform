import { beforeAll, describe, expect, it } from 'vitest'
import { HttpError } from '../src/lib/errors'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('AI chat when the AI service fails', () => {
  it('leaves no empty conversation behind, and still saves one when the answer arrives', async () => {
    const { c } = await registered(ctx.app)
    const real = ctx.ai.complete
    ctx.ai.complete = async () => { throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please retry in a moment.') }
    try {
      const r = await c.post('/api/ai/chat', { message: 'What is the notice period?', allow_general: true })
      expect(r.status).toBe(503)
      expect(r.data.error.code).toBe('ai_busy')
    } finally {
      ctx.ai.complete = real
    }
    expect((await c.get('/api/ai/conversations')).data.items).toEqual([])

    ctx.ai.nextReply = 'An answer from general knowledge.'
    const ok = await c.post('/api/ai/chat', { message: 'What is the notice period?', allow_general: true })
    expect(ok.status).toBe(200)
    const list = (await c.get('/api/ai/conversations')).data.items
    expect(list.map((x: any) => x.id)).toEqual([ok.data.conversation_id])
    const one = await c.get(`/api/ai/conversations/${ok.data.conversation_id}`)
    expect(one.data.messages.map((m: any) => m.role)).toEqual(['user', 'assistant'])
  })
})
