import { readFileSync } from 'node:fs'
import type { FileStore } from '../src/services/storage'
import { createApp } from '../src/app'
import { loadConfig } from '../src/config'
import { createDb, type Db } from '../src/db'
import { createLogger } from '../src/lib/logger'
import type { Mail, Mailer } from '../src/lib/mailer'
import { RateLimiter } from '../src/lib/rate-limit'
import type { AiService, ChatMessage } from '../src/services/ai'
import type { TapCharge, TapClient } from '../src/services/tap'
import type { ThawaniClient, ThawaniKeys, ThawaniSession } from '../src/services/thawani'
import { runLibraryImports, type WebFetcher } from '../src/services/library-import'
import type { EmbeddingService, RerankService } from '../src/services/retrieval'

// A fake web for the law-library importer: register URL -> response, everything else 404s.
export function fakeWeb() {
  const pages = new Map<string, { status?: number; type?: string; body?: string | Uint8Array; location?: string; throw?: string }>()
  const requested: string[] = []
  const fetch: WebFetcher = async (url) => {
    requested.push(url)
    const p = pages.get(url)
    if (!p) return new Response('not found', { status: 404 })
    if (p.throw) throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('socket'), { code: p.throw }) })
    const headers: Record<string, string> = { 'content-type': p.type ?? 'text/html; charset=utf-8' }
    if (p.location) headers.location = p.location
    return new Response(p.body as any ?? '', { status: p.status ?? 200, headers })
  }
  return { pages, requested, fetch }
}

export type FakeAi = AiService & { calls: ChatMessage[][]; nextReply: string | null; imagePrompts: string[]; transcriptions: { fileName: string; mime: string; size: number; language?: string }[]; nextTranscript: string }

// A valid 1x1 PNG, returned by the fake image generator.
export const TINY_PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))

export function fakeAi(): FakeAi {
  const ai: FakeAi = {
    configured: true,
    model: 'test-model',
    calls: [],
    nextReply: null,
    imagePrompts: [],
    transcriptions: [],
    nextTranscript: 'Hearing today adjourned to the 20th for the employer to file payslips.',
    async transcribe({ bytes, fileName, mime, language }) {
      ai.transcriptions.push({ fileName, mime, size: bytes.length, language })
      return { text: ai.nextTranscript, model: 'test-transcribe', promptTokens: 3, completionTokens: 4 }
    },
    async generateImage({ prompt }) {
      ai.imagePrompts.push(prompt)
      return { bytes: TINY_PNG, mime: 'image/png', model: 'test-image-model' }
    },
    async complete({ messages, json }) {
      ai.calls.push(messages)
      const text = ai.nextReply ?? (json
        ? JSON.stringify({ summary: 'A service agreement.', risk_score: 62, risk_level: 'high', parties: ['A', 'B'], key_terms: [{ label: 'Term', value: '12 months' }], issues: [{ severity: 'high', clause: '5', issue: 'Uncapped liability', recommendation: 'Add a cap' }], missing_clauses: ['Force majeure'], next_steps: ['Negotiate cap'] })
        : 'DRAFT AGREEMENT\n\n1. PARTIES\n[PARTY A NAME]')
      ai.nextReply = null
      return { text, model: 'test-model', promptTokens: 10, completionTokens: 20 }
    }
  }
  return ai
}

export type FakeTap = TapClient & { charges: Map<string, TapCharge>; created: Record<string, any>[] }

export function fakeTap(): FakeTap {
  let n = 0
  const tap: FakeTap = {
    configured: true,
    charges: new Map(),
    created: [],
    async createCharge(body: any) {
      tap.created.push(body)
      const charge: TapCharge = {
        id: `chg_TS${++n}${Date.now()}`, status: 'INITIATED', amount: body.amount, currency: body.currency,
        metadata: body.metadata, reference: body.reference, transaction: { url: `https://checkout.tap.test/${n}`, created: Date.now() }
      }
      tap.charges.set(charge.id, charge)
      return charge
    },
    async retrieveCharge(id) {
      const c = tap.charges.get(id)
      if (!c) throw new Error('unknown charge')
      return c
    },
    async verifyKey() { return true }
  }
  return tap
}

// A firm's own Tap account: one fake shared by every key, recording which keys were used.
// Keys containing "Rejected" fail verification.
export function fakeFirmTap() {
  const tap = fakeTap()
  const keys: string[] = []
  const forKey = (key: string): TapClient => {
    keys.push(key)
    return { ...tap, verifyKey: async () => !key.includes('Rejected') }
  }
  return { tap, keys, forKey }
}

// A fake Thawani Checkout: sessions are stored in memory; set a session's payment_status to simulate the client paying.
export function fakeFirmThawani() {
  const sessions = new Map<string, ThawaniSession & { products: any[]; success_url: string; cancel_url: string }>()
  const keys: ThawaniKeys[] = []
  const state = { fail: false }
  const forKeys = (k: ThawaniKeys): ThawaniClient => {
    keys.push(k)
    return {
      async createSession(body) {
        if (state.fail) throw new Error('Thawani POST checkout failed: 500')
        const id = `checkout_${crypto.randomUUID().replace(/-/g, '')}`
        const s = { session_id: id, payment_status: 'unpaid', currency: 'OMR', total_amount: body.products.reduce((n, p) => n + p.unit_amount * p.quantity, 0), ...body }
        sessions.set(id, s)
        return s
      },
      async retrieveSession(id) {
        const s = sessions.get(id)
        if (!s) throw new Error('Thawani GET checkout failed: 404')
        return s
      },
      payUrl: (id) => `https://${k.mode === 'live' ? '' : 'uat'}checkout.thawani.om/pay/${id}?key=${k.publishableKey}`,
      verifyKey: async () => !k.secretKey.includes('Rejected')
    }
  }
  return { sessions, keys, state, forKeys }
}

// A fake WhatsApp Cloud API: records requests; set `fail` to make the next calls return a Graph error.
export function fakeWhatsApp() {
  const wa = {
    requests: [] as { url: string; method: string; auth: string | null; body: any }[],
    fail: null as null | { status: number; message: string },
    async fetch(url: string | URL | Request, init?: RequestInit) {
      const body = init?.body ? JSON.parse(String(init.body)) : null
      wa.requests.push({ url: String(url), method: init?.method ?? 'GET', auth: new Headers(init?.headers).get('authorization'), body })
      if (wa.fail) return new Response(JSON.stringify({ error: { message: wa.fail.message, code: 132001 } }), { status: wa.fail.status })
      if (init?.method === 'POST') return Response.json({ messages: [{ id: `wamid.${wa.requests.length}` }] })
      return Response.json({ display_phone_number: '+968 2400 0000', verified_name: 'Al Noor Advocates', id: '1234567890' })
    }
  }
  return wa
}

// The migrated embedded database built once by test/global-setup.ts (read once per test file).
// Outside Vitest (evals/run.ts under tsx) each database is migrated from scratch as before.
let snapshot: Blob | undefined
async function migratedSnapshot() {
  if (!process.env.VITEST) return undefined
  const file = (await import('vitest')).inject('pgliteSnapshot')
  if (!file) return undefined
  return (snapshot ??= new Blob([readFileSync(file)]))
}

export async function setup(env: Record<string, string> = {}, opts: { googleFetch?: typeof fetch; hubFetch?: typeof fetch; embeddings?: EmbeddingService; reranker?: RerankService; ai?: AiService; files?: FileStore | null } = {}) {
  const config = loadConfig({
    NODE_ENV: 'test', APP_URL: 'http://localhost:8080', PLATFORM_ADMIN_EMAILS: 'ops@trustiq.test',
    ...(process.env.TEST_DATABASE_URL ? { DATABASE_URL: process.env.TEST_DATABASE_URL } : {}),
    ...env
  })
  const db: Db = await createDb(config, { pgliteSnapshot: config.databaseUrl || config.pgliteDataDir ? undefined : await migratedSnapshot() })
  const mails: Mail[] = []
  const mailer: Mailer = { configured: true, async send(m) { mails.push(m) } }
  const fake = fakeAi()
  // Evals pass a real (or counting) AI service; tests use the fake.
  const ai = (opts.ai ?? fake) as FakeAi
  const tap = fakeTap()
  const firmTap = fakeFirmTap()
  const firmThawani = fakeFirmThawani()
  const wa = fakeWhatsApp()
  const web = fakeWeb()
  // Background work is queued and only runs when a test calls runDeferred().
  const deferred: (() => Promise<unknown>)[] = []
  const runDeferred = async () => { while (deferred.length) await deferred.shift()!() }
  const log = createLogger('error', true)
  const app = createApp({
    config, db, ai, mailer, tap, firmTap: firmTap.forKey, firmThawani: firmThawani.forKeys, defer: (task) => { deferred.push(task) }, waFetch: wa.fetch as typeof fetch, webFetch: web.fetch, googleFetch: opts.googleFetch, hubFetch: opts.hubFetch, embeddings: opts.embeddings, reranker: opts.reranker, files: opts.files ?? null,
    log,
    limiters: { auth: new RateLimiter(1000, 60_000), api: new RateLimiter(10_000, 60_000), ai: new RateLimiter(1000, 60_000), webhook: new RateLimiter(1000, 60_000), apiKey: new RateLimiter(1000, 60_000) }
  })
  return { app, db, ai, mails, mailer, config, tap, firmTap, firmThawani, wa, web, log, runDeferred, deferred, runImports: () => runLibraryImports({ db, config, ai, log, webFetch: web.fetch }) }
}

type App = Awaited<ReturnType<typeof setup>>['app']

// Minimal cookie-jar HTTP client over app.request().
export function client(app: App) {
  let cookie = ''
  const request = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const init: RequestInit = { method, headers: { ...headers, ...(cookie ? { cookie } : {}) } }
    if (body instanceof FormData) init.body = body
    else if (body !== undefined) {
      init.body = JSON.stringify(body)
      ;(init.headers as Record<string, string>)['content-type'] = 'application/json'
    }
    const res = await app.request(path, init)
    const set = res.headers.get('set-cookie')
    if (set) {
      const m = set.match(/tq_session=([^;]*)/)
      if (m) cookie = m[1] ? `tq_session=${m[1]}` : ''
    }
    const type = res.headers.get('content-type') ?? ''
    const data: any = type.includes('json') ? await res.json() : await res.text()
    return { status: res.status, data, res }
  }
  return {
    get: (p: string) => request('GET', p),
    post: (p: string, b?: unknown, h?: Record<string, string>) => request('POST', p, b ?? {}, h),
    patch: (p: string, b: unknown) => request('PATCH', p, b),
    put: (p: string, b: unknown) => request('PUT', p, b),
    del: (p: string) => request('DELETE', p),
    raw: request,
    get cookie() { return cookie }
  }
}

let n = 0
export async function registered(app: App, overrides: Record<string, unknown> = {}) {
  const c = client(app)
  n++
  const email = (overrides.email as string) ?? `owner${n}-${crypto.randomUUID().slice(0, 8)}@firm.test`
  const r = await c.post('/api/auth/register', {
    name: 'Owner Person', email, password: 'Str0ngPassw0rd', firm_name: `Firm ${n}`, accept_terms: true, ...overrides
  })
  if (r.status !== 201) throw new Error(`register failed: ${JSON.stringify(r.data)}`)
  return { c, email, me: r.data }
}
