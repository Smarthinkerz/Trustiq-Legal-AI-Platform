import { beforeAll, describe, expect, it } from 'vitest'
import type { ChatMessage } from '../src/services/ai'
import { HttpError } from '../src/lib/errors'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('AI chat usage when the regeneration fails', () => {
  it('counts the first answer even when the regeneration call fails', async () => {
    const { c, me } = await registered(ctx.app)
    const form = new FormData()
    for (const [k, v] of Object.entries({
      title: 'Labour Law', jurisdiction: 'oman', language: 'en',
      text: 'Article 1\nAn employer who ends an indefinite employment contract must give the employee written notice of not less than ninety days.'
    })) form.set(k, v)
    expect((await c.post('/api/library/sources', form)).status).toBe(201)

    const real = ctx.ai.complete
    let calls = 0
    ctx.ai.complete = async ({ messages }: { messages: ChatMessage[] }) => {
      calls++
      if (calls > 1) throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please retry in a moment.')
      ctx.ai.calls.push(messages)
      // Cites a source that does not exist, so the answer fails the citation check and is regenerated.
      return { text: 'Notice is required [S99].', model: 'test-model', promptTokens: 10, completionTokens: 20 }
    }
    let r
    try {
      r = await c.post('/api/ai/chat', { message: 'What notice must an employer give to end an indefinite employment contract?', jurisdiction: 'oman' })
    } finally { ctx.ai.complete = real }
    expect(calls).toBe(2)
    expect(r.status).toBe(503)
    const orgId = me.org.id
    const [u] = await ctx.db.query(`SELECT count(*)::int AS n, coalesce(sum(prompt_tokens), 0)::int AS p FROM ai_usage WHERE feature = 'chat' AND org_id = $1`, [orgId])
    expect(u).toEqual({ n: 1, p: 10 })
  })
})
