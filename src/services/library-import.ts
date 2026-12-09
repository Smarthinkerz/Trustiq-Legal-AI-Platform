import { fileStore, storeFile } from './storage'
import { X509Certificate } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import tls from 'node:tls'
import { Agent, fetch as undiciFetch } from 'undici'
import { isIP } from 'node:net'
import type { Config } from '../config'
import type { Db } from '../db'
import type { Logger } from '../lib/logger'
import type { AiService } from './ai'
import { ACCEPTED_TYPES, cleanText, detectKind, extractWithOcr, looksGarbled, type FileKind } from './extract'
import { indexSource, lawReferences } from './library'
import { recordAiUsage } from './usage'

// ---------------------------------------------------------------------------
// Import laws into the library straight from official websites.
// Only government legislation sites are reachable (plus any extra domains the
// operator configures), every redirect is re-checked, private network addresses
// are refused, and downloads are size- and time-limited.
// ---------------------------------------------------------------------------

// Government domains across the GCC and wider Arab region, plus official free-zone and legal portals.
export const DEFAULT_IMPORT_DOMAINS = [
  'gov.om', 'gov.ae', 'gov.sa', 'gov.qa', 'gov.bh', 'gov.kw',
  'gov.eg', 'gov.jo', 'gov.lb', 'gov.iq', 'gov.ma', 'gov.tn', 'gov.dz', 'gov.ly',
  // Algeria's Official Gazette (Journal officiel) is published on joradp.dz.
  'joradp.dz',
  'almeezan.qa', 'difc.ae', 'adgm.com', 'qcb.gov.qa',
  // Qanoon.om hosts the Omani Official Gazette PDFs that legislation pages link to.
  'qanoon.om'
]

export type WebFetcher = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<Response>

export type ImportDeps = { db: Db; config: Config; ai: AiService; log: Logger; webFetch?: WebFetcher }

export class ImportError extends Error {}

const MAX_REDIRECTS = 5
const FETCH_TIMEOUT_MS = 60_000
const MAX_HTML_BYTES = 5 * 1024 * 1024
const MAX_TEXT = 3_000_000
const USER_AGENT = 'Mozilla/5.0 (compatible; TrustiqLegal-LibraryImporter/1.1; legal research)'

export function importDomains(config: Config): string[] {
  return [...DEFAULT_IMPORT_DOMAINS, ...config.libraryImportDomains]
}

// Returns the parsed URL when it may be fetched, otherwise null.
export function allowedUrl(raw: string, domains: string[]): URL | null {
  let url: URL
  try { url = new URL(raw.trim()) } catch { return null }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password) return null
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (isIP(host)) return null
  if (url.port && url.port !== '443' && url.port !== '80') return null
  if (!domains.some((d) => host === d || host.endsWith(`.${d}`))) return null
  url.hash = ''
  return url
}

function isPrivateAddress(ip: string): boolean {
  if (ip.includes(':')) {
    const v = ip.toLowerCase()
    if (v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')) return true
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    return mapped ? isPrivateAddress(mapped[1]!) : false
  }
  const [a, b] = ip.split('.').map(Number) as [number, number]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
}

// Finds the low-level reason a request failed (Node wraps it in "fetch failed").
export function failureCode(err: unknown): string {
  let e: any = err
  for (let i = 0; i < 4 && e; i++) {
    if (typeof e.code === 'string' && e.code !== 'ERR_INVALID_ARG_TYPE') return e.code
    if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'TIMEOUT'
    e = e.cause
  }
  return 'UNKNOWN'
}

const TLS_CHAIN_CODES = new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT'])

// Plain-language explanation of a connection failure, including the code for support.
export function describeFailure(code: string, host: string): string {
  if (code === 'TIMEOUT' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT' || code === 'UND_ERR_HEADERS_TIMEOUT')
    return `${host} did not answer in time (${code}). Government websites sometimes block or slow down visitors from outside their country.`
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || code === 'EPIPE')
    return `${host} refused or dropped the connection from our server (${code}). Government websites sometimes block visitors from outside their country.`
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `The website ${host} could not be found (${code}).`
  if (TLS_CHAIN_CODES.has(code) || code.startsWith('CERT_') || code.includes('SELF_SIGNED') || code === 'ERR_TLS_CERT_ALTNAME_INVALID')
    return `The security certificate of ${host} could not be verified (${code}).`
  return `${host} could not be reached (${code}).`
}

async function assertPublicHost(host: string) {
  const addrs = await lookup(host, { all: true }).catch((err) => { throw new ImportError(describeFailure(failureCode(err) === 'UNKNOWN' ? 'ENOTFOUND' : failureCode(err), host)) })
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new ImportError(`The website ${host} is not reachable.`)
}

// Some government sites send an incomplete certificate chain. Browsers repair this by downloading the
// missing intermediate certificate named in the site's certificate ("AIA"); we do the same, then verify
// the connection fully against trusted roots. Verification is never switched off. Operators can also
// trust extra CA certificates for imports only (LIBRARY_IMPORT_EXTRA_CA), e.g. a national PKI root.
type Repair = { agent: Agent | null; note: string }
const repairs = new Map<string, Repair>()

async function peerCertificate(host: string): Promise<X509Certificate> {
  return new Promise((resolve, reject) => {
    // Only reads the certificate the site presents; no request is sent on this connection.
    const socket = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 15_000 }, () => {
      const raw = socket.getPeerCertificate(false)?.raw
      socket.end()
      raw ? resolve(new X509Certificate(raw)) : reject(new Error('no certificate'))
    })
    socket.on('timeout', () => { socket.destroy(); reject(new Error('timeout')) })
    socket.on('error', reject)
  })
}

const subjectCN = (c: X509Certificate) => c.subject.match(/CN=([^\n]+)/)?.[1]?.trim() ?? c.subject.split('\n')[0] ?? 'unknown'
const issuerCN = (c: X509Certificate) => c.issuer.match(/CN=([^\n]+)/)?.[1]?.trim() ?? c.issuer.split('\n')[0] ?? 'unknown'

// Parses a certificate file in any common format: PEM, DER, or a PKCS#7 bundle (.p7c/.p7b).
export function parseCertificates(bytes: Uint8Array): X509Certificate[] {
  const text = new TextDecoder('latin1').decode(bytes)
  if (text.includes('-----BEGIN CERTIFICATE-----')) {
    return [...text.matchAll(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)].flatMap((m) => {
      try { return [new X509Certificate(m[0])] } catch { return [] }
    })
  }
  try { return [new X509Certificate(Buffer.from(bytes))] } catch { /* not a single DER certificate */ }
  // PKCS#7 holds certificates as embedded DER SEQUENCEs; find each one that parses.
  const out: X509Certificate[] = []
  for (let i = 0; i + 4 < bytes.length; i++) {
    if (bytes[i] !== 0x30 || bytes[i + 1] !== 0x82) continue
    const len = (bytes[i + 2]! << 8) | bytes[i + 3]!
    if (len < 200 || i + 4 + len > bytes.length) continue
    try {
      const cert = new X509Certificate(Buffer.from(bytes.subarray(i, i + 4 + len)))
      out.push(cert)
      i += 3 + len
    } catch { /* not a certificate at this offset */ }
  }
  return out
}

async function downloadIssuer(cert: X509Certificate): Promise<{ issuer: X509Certificate | null; note: string }> {
  const uri = cert.infoAccess?.match(/CA Issuers - URI:(\S+)/)?.[1]
  if (!uri || !/^https?:\/\//i.test(uri)) return { issuer: null, note: `certificate issued by "${issuerCN(cert)}" names no download address for its issuer` }
  try {
    await assertPublicHost(new URL(uri).hostname)
    const res = await fetch(uri, { signal: AbortSignal.timeout(15_000), redirect: 'follow' })
    if (!res.ok) return { issuer: null, note: `issuer download from ${uri} returned HTTP ${res.status}` }
    const certs = parseCertificates(await readCapped(res as any, 256 * 1024))
    const issuer = certs.find((c) => c.ca && cert.checkIssued(c)) ?? null
    return issuer ? { issuer, note: '' } : { issuer: null, note: `file at ${uri} did not contain the issuer "${issuerCN(cert)}" (${certs.length} certificate(s) found)` }
  } catch (err) {
    return { issuer: null, note: `issuer download from ${uri} failed (${err instanceof ImportError ? err.message : failureCode(err)})` }
  }
}

async function repairChain(host: string, extraCa: string[]): Promise<Repair> {
  const key = `${host}|${extraCa.length}`
  if (repairs.has(key)) return repairs.get(key)!
  let result: Repair
  try {
    const chain: X509Certificate[] = []
    let cert = await peerCertificate(host)
    let note = ''
    for (let i = 0; i < 4; i++) {
      if (cert.checkIssued(cert)) break // Reached a self-signed root.
      const step = await downloadIssuer(cert)
      if (!step.issuer) { note = step.note; break }
      chain.push(step.issuer)
      cert = step.issuer
    }
    if (!chain.length) result = { agent: null, note: note || 'no intermediate certificate could be found' }
    else {
      const top = chain[chain.length - 1]!
      result = {
        agent: new Agent({ connect: { ca: [...tls.rootCertificates, ...extraCa, ...chain.map((c) => c.toString())] } }),
        note: `downloaded ${chain.map(subjectCN).join(' → ')}; top issuer "${issuerCN(top)}"${note ? `; ${note}` : ''}`
      }
    }
  } catch (err) {
    result = { agent: null, note: `could not read the site's certificate (${failureCode(err)})` }
  }
  // Keep successful repairs; retry failed ones next time (the cause may be temporary).
  if (result.agent) repairs.set(key, result)
  return result
}

const extraCaCache = new Map<string, string[]>()
function extraCaList(pem: string): string[] {
  if (!pem) return []
  if (!extraCaCache.has(pem)) extraCaCache.set(pem, parseCertificates(new TextEncoder().encode(pem.replace(/\\n/g, '\n'))).map((c) => c.toString()))
  return extraCaCache.get(pem)!
}
const extraAgents = new Map<string, Agent>()

// Default fetcher: refuses hosts that resolve to private or internal addresses.
export function createSafeWebFetch(config: Pick<Config, 'libraryImportExtraCa'>): WebFetcher {
  const extraCa = extraCaList(config.libraryImportExtraCa)
  return async (url, init) => {
    const host = new URL(url).hostname
    await assertPublicHost(host)
    const go = (dispatcher?: Agent) => dispatcher
      ? undiciFetch(url, { ...init, redirect: 'manual', dispatcher }) as unknown as Promise<Response>
      : fetch(url, { ...init, redirect: 'manual' })
    let base: Agent | undefined
    if (extraCa.length) {
      const k = extraCa.join('')
      if (!extraAgents.has(k)) extraAgents.set(k, new Agent({ connect: { ca: [...tls.rootCertificates, ...extraCa] } }))
      base = extraAgents.get(k)
    }
    try {
      return await go(base)
    } catch (err) {
      const code = failureCode(err)
      if (!TLS_CHAIN_CODES.has(code)) throw new ImportError(describeFailure(code, host))
      const repair = await repairChain(host, extraCa)
      if (!repair.agent) throw new ImportError(`${describeFailure(code, host)} Repair attempt: ${repair.note}.`)
      try {
        return await go(repair.agent)
      } catch (retryErr) {
        throw new ImportError(`${describeFailure(failureCode(retryErr), host)} Repair attempt: ${repair.note}. The certificate is still not trusted. An administrator can add the top issuer's certificate in LIBRARY_IMPORT_EXTRA_CA.`)
      }
    }
  }
}

export const safeWebFetch = createSafeWebFetch({ libraryImportExtraCa: '' })

async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length') ?? 0)
  if (declared > max) throw new ImportError(`The file is larger than ${Math.round(max / 1048576)} MB.`)
  if (!res.body) return new Uint8Array(await res.arrayBuffer())
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > max) { await reader.cancel().catch(() => {}); throw new ImportError(`The file is larger than ${Math.round(max / 1048576)} MB.`) }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let pos = 0
  for (const c of chunks) { out.set(c, pos); pos += c.length }
  return out
}

export type Fetched = { url: string; contentType: string; bytes: Uint8Array }

// Fetches an allowed URL, following redirects only to other allowed URLs.
export async function fetchAllowed(deps: ImportDeps, raw: string, maxBytes: number): Promise<Fetched> {
  const domains = importDomains(deps.config)
  const fetcher = deps.webFetch ?? createSafeWebFetch(deps.config)
  const start = allowedUrl(raw, domains)
  if (!start) throw new ImportError('Only links to official government legislation websites can be imported.')
  let current: URL = start
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let res: Response
    try {
      res = await fetcher(current.toString(), { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/pdf,*/*;q=0.8' } })
    } catch (err) {
      if (err instanceof ImportError) throw err
      throw new ImportError(describeFailure(failureCode(err), current.hostname))
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      const next: URL | null = location ? allowedUrl(new URL(location, current).toString(), domains) : null
      if (!next) throw new ImportError('The website redirected to a location that cannot be imported.')
      current = next
      continue
    }
    if (!res.ok) throw new ImportError(`The website returned an error (HTTP ${res.status}).`)
    return { url: current.toString(), contentType: (res.headers.get('content-type') ?? '').toLowerCase(), bytes: await readCapped(res, maxBytes) }
  }
  throw new ImportError('Too many redirects.')
}

// ---------------- HTML helpers ----------------

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…' }
const decodeEntities = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === '#') {
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m
  }
  return ENTITIES[e.toLowerCase()] ?? m
})

export function decodeHtml(bytes: Uint8Array, contentType: string): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 4096))
  const charset = (contentType.match(/charset=([\w-]+)/i)?.[1] ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8').toLowerCase()
  try { return new TextDecoder(charset).decode(bytes) } catch { return new TextDecoder('utf-8').decode(bytes) }
}

const stripTags = (html: string) => decodeEntities(html
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|div|li|tr|h[1-6]|section|article|table|blockquote)>/gi, '\n')
  .replace(/<(td|th)[^>]*>/gi, ' ')
  .replace(/<[^>]+>/g, ''))
  .replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim()

export function htmlTitle(html: string): string | null {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  const pick = (h1 && stripTags(h1)) || (title && stripTags(title))
  return pick ? pick.replace(/\s+/g, ' ').slice(0, 400) : null
}

// Main readable text: prefers <main>/<article>/content containers and drops navigation.
export function htmlToText(html: string): string {
  let body = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|template|iframe|form|select)[\s\S]*?<\/\1>/gi, '')
  const containers = [
    ...body.matchAll(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1>/gi),
    ...body.matchAll(/<div\b[^>]*(?:id|class)=["'][^"']*\b(content|law-body|law-text|article-body|page-content)\b[^"']*["'][^>]*>([\s\S]*)/gi)
  ].map((m) => m[2]!)
  if (containers.length) body = containers.sort((a, b) => stripTags(b).length - stripTags(a).length)[0]!
  body = body.replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, '')
  return stripTags(body)
}

// pdf: the address names a document file. download: a download button or embedded viewer whose
// address does not show the file type (e.g. "تحميل" on mjla.gov.om law pages).
export type FoundLink = { url: string; text: string; pdf: boolean; download?: boolean }

const DOWNLOAD_TEXT = /تحميل|تنزيل|النص الكامل|ملف|download|full text|\bpdf\b/i
const DOWNLOAD_PATH = /\/(download|downloads|storage|uploads|files?|attachments?|media|docs?)\/|[?&](download|file)=/i

export function extractLinks(html: string, pageUrl: string, domains: string[]): FoundLink[] {
  const out = new Map<string, FoundLink>()
  // Relative links resolve against <base href> when the page sets one, as in a browser.
  let base = pageUrl
  const baseHref = html.match(/<base\b[^>]*href\s*=\s*["']([^"']+)["']/i)?.[1]
  if (baseHref) { try { base = new URL(decodeEntities(baseHref.trim()), pageUrl).toString() } catch { /* keep the page address */ } }
  const add = (rawHref: string, text: string, tag: string, embedded: boolean) => {
    const href = decodeEntities(rawHref.trim())
    if (/^(mailto|tel|javascript|data):/i.test(href)) return
    let abs: string
    try { abs = new URL(href, base).toString() } catch { return }
    const url = allowedUrl(abs, domains)
    if (!url) return
    const key = url.toString()
    // A link to a document file (official PDFs, Word files or plain text).
    const pdf = /\.(pdf|docx|txt)(\?|$)/i.test(url.pathname + url.search)
    const download = !pdf && (embedded || /\sdownload\b/i.test(tag) || DOWNLOAD_TEXT.test(text) || DOWNLOAD_PATH.test(url.pathname + url.search))
    const prev = out.get(key)
    if (!prev || text.length > prev.text.length) out.set(key, { url: key, text: text.slice(0, 300), pdf, ...(download ? { download } : {}) })
  }
  for (const m of html.matchAll(/(<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["'][^>]*>)([\s\S]*?)<\/a>/gi)) {
    add(m[2]!, stripTags(m[3]!).replace(/\s+/g, ' ').trim(), m[1]!, false)
  }
  // PDFs shown in an embedded viewer.
  for (const m of html.matchAll(/<(?:iframe|embed|object|source)\b[^>]*?\b(?:src|data)\s*=\s*["']([^"'#][^"']*)["']/gi)) {
    add(m[1]!, '', '', true)
  }
  return [...out.values()]
}

// ---------------- Metadata guessing ----------------

const arabicShare = (s: string) => {
  const letters = s.replace(/[^\p{L}]/gu, '')
  return letters ? (letters.match(/[؀-ۿ]/g)?.length ?? 0) / letters.length : 0
}

const asciiDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))

export function guessMeta(rawTitle: string, rawText: string) {
  // Omani sources often write numbers in Arabic-Indic digits (٤٨ / ٢٠٠٩) and older years with two digits (32/97).
  const title = asciiDigits(rawTitle)
  const sample = `${title} ${asciiDigits(rawText.slice(0, 1500))}`
  const ref = lawReferences(title)[0]
  const nm = ref ? [ref.number, ref.number, ref.years[0]] : sample.match(/(\d{1,4})\s*[/\\]\s*((?:19|20)\d{2})/)
  const year = nm ? Number(nm[2]) : Number(sample.match(/\b(19[5-9]\d|20[0-4]\d)\b/)?.[1] ?? 0) || null
  const t = title.toLowerCase()
  const kind = /مرسوم|royal decree|sultani decree/.test(t) ? 'royal_decree'
    : /قرار وزاري|ministerial (decision|resolution)/.test(t) ? 'ministerial_decision'
      : /لائحة|اللائحة|regulation/.test(t) ? 'regulation'
        : /تعميم|circular/.test(t) ? 'circular'
          : /حكم|judgment|ruling/.test(t) ? 'judgment'
            : /اتفاقية|treaty|convention/.test(t) ? 'treaty' : 'law'
  return { number: nm ? `${nm[1]}/${nm[2]}` : null, year: year && year >= 1800 && year <= 2100 ? year : null, kind, language: arabicShare(sample) >= 0.3 ? 'ar' : 'en' }
}

// ---------------- Discovering law links on a listing page ----------------

const NAV_WORDS = /^(home|login|log in|sign in|register|contact|about|search|privacy|terms|sitemap|faq|english|arabic|عربي|english version|الرئيسية|تسجيل|دخول|اتصل|اتصل بنا|تواصل معنا|من نحن|بحث|الخصوصية|الشروط|خريطة الموقع|next|previous|التالي|السابق|more|المزيد)$/i
// Blog-style archive pages (categories, tags, authors, feeds) list laws; they are not laws themselves.
const ARCHIVE_PATH = /\/(category|tag|author|feed|search|wp-admin|wp-login\.php)(\/|$)/i
const PAGINATION = /([/?&](?:page|p)[/=])(\d{1,4})/i

export function pageUrls(start: string, pages: number): string[] {
  if (pages <= 1) return [start]
  const m = start.match(PAGINATION)
  if (!m) {
    // The first page of a listing often has no page number (e.g. WordPress categories): later pages are …/page/2/.
    const u = new URL(start)
    if (u.search) return [start]
    const dir = u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`
    return [start, ...Array.from({ length: pages - 1 }, (_, i) => `${u.origin}${dir}page/${i + 2}${u.pathname.endsWith('/') ? '/' : ''}`)]
  }
  const first = Number(m[2])
  return Array.from({ length: pages }, (_, i) => start.replace(PAGINATION, `${m[1]}${first + i}`))
}

export async function discoverLinks(deps: ImportDeps, startUrl: string, pages: number) {
  const domains = importDomains(deps.config)
  const urls = pageUrls(startUrl, Math.min(Math.max(pages, 1), 50))
  const scanned = new Set(urls.map((u) => allowedUrl(u, domains)?.toString()).filter(Boolean) as string[])
  const found = new Map<string, FoundLink>()
  let pagesRead = 0
  for (const u of urls) {
    let page: Fetched
    try { page = await fetchAllowed(deps, u, MAX_HTML_BYTES) } catch (err) {
      if (pagesRead === 0) throw err
      break // Ran past the last page.
    }
    pagesRead++
    if (!page.contentType.includes('html')) continue
    // Menus, headers and footers hold site navigation, not laws.
    const html = decodeHtml(page.bytes, page.contentType).replace(/<(nav|header|footer|aside)\b[\s\S]*?<\/\1>/gi, '')
    let added = 0
    for (const link of extractLinks(html, page.url, domains)) {
      if (scanned.has(link.url) || PAGINATION.test(new URL(link.url).pathname + new URL(link.url).search) && sameListing(link.url, startUrl)) continue
      if (!link.pdf && (link.text.length < 6 || NAV_WORDS.test(link.text) || ARCHIVE_PATH.test(new URL(link.url).pathname))) continue
      if (!found.has(link.url)) { found.set(link.url, link); added++ }
    }
    // A page with nothing new means we have passed the end of the list.
    if (pagesRead > 1 && added === 0) break
  }
  return { pages_scanned: pagesRead, links: [...found.values()].slice(0, 3000) }
}

const sameListing = (a: string, b: string) => a.replace(PAGINATION, '$1') === b.replace(PAGINATION, '$1')

// ---------------- Processing one queued import ----------------

type ImportRow = {
  id: string; org_id: string; scope: 'org' | 'platform'; created_by: string | null; url: string; title: string | null
  jurisdiction: string; kind: string | null; language: string | null; status_hint: string | null
}

// Government sites publish the official text; other portals (e.g. qanoon.om) are convenience copies.
function importNote(url: string, ocr: boolean): string {
  const host = new URL(url).hostname.replace(/^www\./, '')
  const official = /(^|\.)gov\.[a-z]{2}$/i.test(host)
  const from = official ? 'Imported automatically from the official source.' : `Imported automatically from ${host} (not an official source; check against the Official Gazette).`
  return ocr ? `${from} Text read from a scan (OCR). Please check it against the original.` : from
}

async function processImport(deps: ImportDeps, row: ImportRow): Promise<{ status: 'done' | 'skipped'; sourceId: string | null; detail: string | null }> {
  const { db, config, ai, log } = deps
  const ownerOrg = row.scope === 'platform' ? null : row.org_id
  const dup = await db.one(
    `SELECT s.id, s.file_name, s.notes, (SELECT coalesce(sum(length(k.text)), 0) FROM library_chunks k WHERE k.source_id = s.id)::int AS chars,
            (SELECT count(*) FROM library_chunks k WHERE k.source_id = s.id)::int AS chunks
       FROM library_sources s WHERE s.source_url = $1 AND ${ownerOrg ? 's.org_id = $2' : 's.org_id IS NULL'} LIMIT 1`,
    ownerOrg ? [row.url, ownerOrg] : [row.url])
  // An earlier automatic import that kept only the page title (before download buttons were followed)
  // is replaced; anything else already in the library is left alone.
  const replaces: string | null = dup && !dup.file_name && /^Imported automatically/.test(dup.notes ?? '') && dup.chunks <= 1 && dup.chars < 1500 ? dup.id : null
  if (dup && !replaces) return { status: 'skipped', sourceId: dup.id, detail: 'Already in the library' }

  const maxFile = Math.max(config.maxUploadBytes, 25 * 1024 * 1024)
  let page = await fetchAllowed(deps, row.url, maxFile)
  let title = row.title?.trim() || null
  let text = ''
  let file: { name: string; mime: string; bytes: Uint8Array } | null = null
  let ocr = false
  // Why a scanned file could not be read (for example a busy AI service), to report instead of "no text".
  let unread: string | null = null
  const onAiUsage = row.created_by ? (r: any) => recordAiUsage(db, row.org_id, row.created_by!, 'ocr', r) : undefined
  // Long scans are read in batches; keep the row fresh so crash recovery does not restart it.
  const onProgress = async () => { await db.query(`UPDATE library_imports SET started_at = now() WHERE id = $1`, [row.id]) }

  const asFile = async (p: Fetched): Promise<boolean> => {
    const name = decodeURIComponent(new URL(p.url).pathname.split('/').pop() || 'law') || 'law'
    // Download buttons often serve files as application/octet-stream without an extension: sniff the bytes.
    const isPdf = p.bytes[0] === 0x25 && p.bytes[1] === 0x50 && p.bytes[2] === 0x44 && p.bytes[3] === 0x46
    const ext = isPdf || p.contentType.includes('pdf') ? 'pdf' : p.contentType.includes('word') ? 'docx' : 'txt'
    const guessName = /\.(pdf|docx|txt)$/i.test(name) ? name : `${name}.${ext}`
    const kind: FileKind | null = detectKind(p.bytes, guessName)
    if (!kind || (kind === 'txt' && p.contentType.includes('html'))) return false
    const extracted = await extractWithOcr({ ai, log, onAiUsage, onProgress }, p.bytes, kind, guessName)
    text = extracted.text
    ocr = extracted.ocr
    if (extracted.unread) unread = extracted.unread
    file = { name: guessName.slice(0, 255), mime: ACCEPTED_TYPES[kind], bytes: p.bytes }
    return true
  }

  if (!(await asFile(page))) {
    if (!page.contentType.includes('html') && !page.contentType.includes('text/plain')) throw new ImportError('This link is not a web page, PDF or Word file.')
    const html = decodeHtml(page.bytes, page.contentType)
    title = title || htmlTitle(html)
    text = page.contentType.includes('html') ? htmlToText(html) : cleanText(html)
    // Many legislation pages show only a title or summary and link to the official PDF or Word file
    // (sometimes through a "download" button whose address has no file extension); prefer that file.
    const candidates = extractLinks(html, page.url, importDomains(config))
      .filter((l) => (l.pdf || l.download) && l.url !== page.url && l.url !== row.url)
      .sort((a, b) => Number(b.pdf) - Number(a.pdf))
      .slice(0, 4)
    if (candidates.length && text.replace(/\s/g, '').length < 6000) {
      const htmlText = text
      for (const link of candidates) {
        try {
          const linked = await fetchAllowed(deps, link.url, maxFile)
          if (await asFile(linked)) {
            if (text.replace(/\s/g, '').length >= 200 || text.length > htmlText.length) break
            file = null
          }
        } catch (err) {
          log.warn('linked law file download failed', { err, url: link.url })
        }
        text = htmlText
        ocr = false
      }
    }
  }
  text = cleanText(text).slice(0, MAX_TEXT)
  if (looksGarbled(text)) {
    throw new ImportError(ai.configured
      ? 'The PDF uses an old font encoding and the AI could not read it. Try again later.'
      : 'The PDF uses an old font encoding; set OPENAI_API_KEY so it can be read with OCR.')
  }
  if (unread && text.replace(/\s/g, '').length < 100) throw new ImportError(`The law is a scanned file and its text could not be read. ${unread}`)
  if (text.replace(/\s/g, '').length < 100) throw new ImportError('No law text was found at this link. Try the link to the law itself or its PDF.')
  title = (title || new URL(row.url).pathname.split('/').filter(Boolean).pop() || 'Imported law').replace(/\s+/g, ' ').trim().slice(0, 400)
  const meta = guessMeta(title, text)
  const original = file as { name: string; mime: string; bytes: Uint8Array } | null
  const stored = await storeFile(fileStore(), 'library_sources', ownerOrg, original?.bytes ?? null, original?.mime ?? 'application/octet-stream')
  const sourceId = await db.tx(async (q) => {
    if (replaces) await q.query('DELETE FROM library_sources WHERE id = $1', [replaces])
    const src = await q.one(
      `INSERT INTO library_sources (org_id, jurisdiction, kind, title, number, year, status, language, source_url, notes, file_name, mime_type, file_data, created_by, ocr, file_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING id`,
      [ownerOrg, row.jurisdiction, row.kind || meta.kind, title, meta.number, meta.year, row.status_hint || 'in_force', row.language || meta.language,
       row.url, importNote(row.url, ocr),
       file?.name ?? null, file?.mime ?? null, stored.data, row.created_by, ocr, stored.key])
    await indexSource(q, src!.id, ownerOrg, text)
    return src!.id as string
  })
  return { status: 'done', sourceId, detail: [replaces ? 'Replaced the earlier title-only copy' : null, ocr ? 'Read with OCR' : null].filter(Boolean).join('; ') || null }
}

// Processes queued imports one at a time; safe with several app instances.
export async function runLibraryImports(deps: ImportDeps, opts: { max?: number } = {}) {
  const { db, log } = deps
  // Recover items left running by a crashed or restarted instance.
  await db.query(`UPDATE library_imports SET status = 'queued' WHERE status = 'running' AND started_at < now() - interval '15 minutes' AND attempts < 3`)
  await db.query(`UPDATE library_imports SET status = 'failed', detail = 'Stopped repeatedly while importing.', finished_at = now() WHERE status = 'running' AND started_at < now() - interval '15 minutes'`)
  let processed = 0
  while (processed < (opts.max ?? 10)) {
    const [row] = await db.query<ImportRow>(
      `UPDATE library_imports SET status = 'running', started_at = now(), attempts = attempts + 1
        WHERE id = (SELECT id FROM library_imports WHERE status = 'queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING id, org_id, scope, created_by, url, title, jurisdiction, kind, language, status_hint`)
    if (!row) break
    processed++
    try {
      const r = await processImport(deps, row)
      await db.query(`UPDATE library_imports SET status = $2, source_id = $3, detail = $4, finished_at = now() WHERE id = $1`, [row.id, r.status, r.sourceId, r.detail])
    } catch (err) {
      const message = err instanceof ImportError ? err.message : 'The import failed unexpectedly. Try again later.'
      if (!(err instanceof ImportError)) log.error('library import failed', { err, url: row.url })
      await db.query(`UPDATE library_imports SET status = 'failed', detail = $2, finished_at = now() WHERE id = $1`, [row.id, message.slice(0, 500)])
    }
  }
  return processed
}
