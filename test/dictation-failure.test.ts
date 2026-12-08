import { beforeAll, describe, expect, it } from 'vitest'
import { createAiService } from '../src/services/ai'
import { loadConfig } from '../src/config'
import { HttpError } from '../src/lib/errors'
import { createLogger } from '../src/lib/logger'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const OGG = new Uint8Array([...Buffer.from('OggS'), 0, 2, ...new Array(40).fill(1)])
const voice = (fields: Record<string, string> = {}) => {
  const fd = new FormData()
  fd.set('file', new File([OGG], 'PTT-20261012.opus'))
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

async function newCase(c: any) {
  const { data } = await c.post('/api/cases', { title: 'Unpaid gratuity claim', jurisdiction: 'oman' })
  return data.case
}

describe('Dictation when the AI fails after the recording is transcribed', () => {
  it('returns the transcript with the error, so the lawyer can retry without the recording', async () => {
    const { c } = await registered(ctx.app)
    const kase = await newCase(c)
    ctx.ai.nextTranscript = 'Hearing adjourned to the twentieth for the employer to file payslips.'
    const real = ctx.ai.complete
    ctx.ai.complete = async () => { throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please retry in a moment.') }
    let r
    try { r = await c.post(`/api/ai/cases/${kase.id}/dictation`, voice({ text: 'Also call the client.' })) } finally { ctx.ai.complete = real }
    expect(r.status).toBe(503)
    expect(r.data.error.code).toBe('ai_busy')
    expect(r.data.error.details).toEqual({ transcript: 'Hearing adjourned to the twentieth for the employer to file payslips.\n\nAlso call the client.' })

    // An unreadable note also keeps the transcript.
    ctx.ai.nextReply = 'not json'
    const bad = await c.post(`/api/ai/cases/${kase.id}/dictation`, voice())
    expect(bad.status).toBe(502)
    expect(bad.data.error.details.transcript).toContain('payslips')

    // The retry from the kept text works without the recording.
    const before = ctx.ai.transcriptions.length
    ctx.ai.nextReply = JSON.stringify({ title: 'Hearing adjourned', note: 'The hearing was adjourned.', tasks: [], events: [], client_update: '' })
    const fd = new FormData()
    fd.set('text', r.data.error.details.transcript)
    const ok = await c.post(`/api/ai/cases/${kase.id}/dictation`, fd)
    expect(ok.status).toBe(200)
    expect(ok.data.result.note).toBe('The hearing was adjourned.')
    expect(ctx.ai.transcriptions.length).toBe(before)
  })

  it('sends no transcript back for typed notes, which the lawyer still has', async () => {
    const { c } = await registered(ctx.app)
    const kase = await newCase(c)
    ctx.ai.nextReply = 'not json'
    const fd = new FormData()
    fd.set('text', 'Client called about the payslips.')
    const r = await c.post(`/api/ai/cases/${kase.id}/dictation`, fd)
    expect(r.status).toBe(502)
    expect(r.data.error.details).toBeUndefined()
  })

  it('accepts the text of a long recording for the retry', async () => {
    const { c } = await registered(ctx.app)
    const kase = await newCase(c)
    ctx.ai.nextReply = JSON.stringify({ title: 'Long note', note: '', tasks: [], events: [], client_update: '' })
    const fd = new FormData()
    fd.set('text', 'The witness described the meeting in detail. '.repeat(600))
    const r = await c.post(`/api/ai/cases/${kase.id}/dictation`, fd)
    expect(r.status).toBe(200)
    // With no note from the AI, the transcript becomes the note, cut to the length a file note can be saved with.
    expect(r.data.result.note.length).toBe(20_000)
  })
})

describe('Speech service client', () => {
  const config = loadConfig({ NODE_ENV: 'test', OPENAI_API_KEY: 'sk-test' })
  const log = createLogger('error', true)

  it('reports an unreadable 200 reply as a service fault, not as a silent recording', async () => {
    const ai = createAiService(config, log, (async () => new Response('<html>Bad gateway</html>', { status: 200 })) as any)
    await expect(ai.transcribe({ bytes: OGG, mime: 'audio/ogg', fileName: 'a.ogg' }))
      .rejects.toMatchObject({ status: 503, code: 'ai_unavailable', message: 'The speech service returned an unreadable response. Please try again.' })
    const ok = createAiService(config, log, (async () => new Response(JSON.stringify({ text: ' Hello ' }), { status: 200 })) as any)
    expect((await ok.transcribe({ bytes: OGG, mime: 'audio/ogg', fileName: 'a.ogg' })).text).toBe('Hello')
  })
})
