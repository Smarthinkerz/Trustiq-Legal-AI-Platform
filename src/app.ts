import { useFileStore } from './services/storage'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import { serveStatic } from '@hono/node-server/serve-static'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppEnv, Deps } from './context'
import { clientIp } from './context'
import { fileTooLarge, forbidden, HttpError, isBadValue, isUniqueViolation, tooMany, unauthorized } from './lib/errors'
import { apiKeyAuth, loadSession, requireActiveSubscription } from './middleware/session'
import authRoutes from './routes/auth'
import orgRoutes, { LOGO_MAX_BYTES } from './routes/org'
import clientsRoutes from './routes/clients'
import casesRoutes from './routes/cases'
import documentsRoutes from './routes/documents'
import glossaryRoutes from './routes/glossary'
import credentialsRoutes from './routes/credentials'
import kycRoutes from './routes/kyc'
import compareRoutes from './routes/compare'
import clauseRoutes from './routes/clauses'
import playbookRoutes from './routes/playbook'
import engagementRoutes from './routes/engagements'
import onboardingRoutes from './routes/onboarding'
import rollRoutes from './routes/roll'
import judgmentRoutes from './routes/judgments'
import timeCaptureRoutes from './routes/time-capture'
import clientUpdateRoutes from './routes/client-updates'
import noticeRoutes from './routes/notices'
import expertRoutes from './routes/experts'
import originalRoutes from './routes/originals'
import closingRoutes from './routes/closing'
import settlementRoutes from './routes/settlement'
import hearingPrepRoutes from './routes/hearing-prep'
import workloadRoutes from './routes/workload'
import corporateRoutes from './routes/corporate'
import arbitrationRoutes from './routes/arbitration'
import resolutionRoutes from './routes/resolutions'
import chequeRoutes from './routes/cheques'
import poaRoutes from './routes/poa'
import leaseRoutes from './routes/leases'
import fundsRoutes from './routes/funds'
import eventsRoutes from './routes/events'
import deadlinesRoutes from './routes/deadlines'
import importsRoutes, { IMPORT_MAX_BYTES } from './routes/imports'
import websiteRoutes from './routes/website'
import integrationsRoutes from './routes/integrations'
import signaturesRoutes from './routes/signatures'
import { signRoutes } from './routes/sign'
import { invoiceWebhookRoutes, payRoutes } from './routes/pay'
import whatsappRoutes from './routes/whatsapp'
import { markCalendarsDirty } from './services/google-calendar'
import { firmSiteRoutes } from './routes/firm-site'
import { firmRoutes, hubWebhookRoutes } from './routes/firms'
import { helpRoutes } from './routes/help'
import aiRoutes from './routes/ai'
import dashboardRoutes from './routes/dashboard'
import referenceRoutes from './routes/api'
import adminRoutes from './routes/admin'
import libraryRoutes from './routes/library'
import billingRoutes from './routes/billing'
import reportsRoutes from './routes/reports'
import tasksRoutes from './routes/tasks'
import workspaceRoutes from './routes/workspace'
import portalRoutes from './routes/portal'
import documentRequestsRoutes from './routes/document-requests'
import hearingsRoutes from './routes/hearings'
import { subscriptionRoutes, tapPublicRoutes } from './routes/subscription'
import { buildIcs } from './services/jobs'
import { landingPage } from './landing'
import { platformBlogRoutes } from './routes/platform-blog'
import { appShell } from './pages/app-shell'
import { THAWANI_HOSTS } from './services/thawani'
import { ADDIN_VERSION, addinManifest, addinTaskpane, OFFICE_FRAME_HOSTS, OFFICE_JS_HOST } from './pages/word-addin'
import { legalPage } from './pages/legal'
import { apiDocsPage } from './pages/api-docs'
import { demoRoutes } from './routes/demo'
import { MAX_AUDIO_BYTES } from './services/dictation'
import { demoGuard, INTERNAL_SEED_TOKEN } from './services/demo'

// Endpoints reachable without a session.
const PUBLIC_API = new Set([
  'POST /api/auth/register', 'POST /api/auth/login', 'POST /api/auth/logout', 'POST /api/auth/forgot-password',
  'POST /api/auth/reset-password', 'POST /api/auth/accept-invite', 'POST /api/auth/login/mfa', 'GET /api/reference',
  'POST /api/demo/access'
])
// Client-portal users may only reach these API prefixes.
const CLIENT_API = ['/api/portal', '/api/auth', '/api/reference']
const clientAllowed = (path: string) => CLIENT_API.some((p) => path === p || path.startsWith(`${p}/`))
const isPublicApi = (method: string, path: string) =>
  PUBLIC_API.has(`${method} ${path}`) || (method === 'GET' && path.startsWith('/api/auth/invite/'))

export function createApp(deps: Deps) {
  const { config, log } = deps
  useFileStore(deps.files ?? null)
  const assetVersion = Date.now().toString(36)
  const app = new Hono<AppEnv>()

  app.use(async (c, next) => {
    c.set('deps', deps)
    const requestId = c.req.header('x-request-id')?.slice(0, 64) || randomUUID()
    c.set('requestId', requestId)
    c.header('x-request-id', requestId)
    const started = performance.now()
    await next()
    if (c.req.path !== '/health') {
      log.info('request', {
        requestId, method: c.req.method, path: c.req.path, status: c.res.status,
        ms: Math.round(performance.now() - started), user: c.get('user')?.id
      })
    }
  })

  // The Word add-in pane is shown inside Office (a frame on Office on the web) and loads Office.js
  // from Microsoft. Registered before secureHeaders so its policy replaces the default one.
  app.use('/addin/*', async (c, next) => {
    await next()
    c.res.headers.delete('X-Frame-Options')
    c.res.headers.set('Content-Security-Policy', [
      "default-src 'self'", `script-src 'self' ${OFFICE_JS_HOST}`, "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:", `connect-src 'self' ${OFFICE_JS_HOST}`, "object-src 'none'", "base-uri 'self'", "form-action 'self'",
      `frame-ancestors 'self' ${OFFICE_FRAME_HOSTS.join(' ')}`
    ].join('; '))
  })

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      // The invoice payment form redirects to Tap's or Thawani's hosted checkout, which form-action also governs.
      // YouTube and Vimeo videos placed in blog articles.
      frameSrc: ["'self'", 'https://www.youtube-nocookie.com', 'https://player.vimeo.com'],
      mediaSrc: ["'self'", 'blob:'],
      formAction: ["'self'", (c) => (/^\/pay\/[\w-]+$/.test(c.req.path) ? `https://*.tap.company ${THAWANI_HOSTS.join(' ')}` : '')]
    },
    strictTransportSecurity: config.isProduction ? 'max-age=31536000; includeSubDomains' : false,
    referrerPolicy: 'strict-origin-when-cross-origin',
    permissionsPolicy: { camera: [], microphone: ['self'], geolocation: [] }
  }))

  app.onError((err, c) => {
    const requestId = c.get('requestId')
    if (err instanceof HttpError) {
      return c.json({ error: { code: err.code, message: err.message, details: err.details }, requestId }, err.status)
    }
    if (err instanceof HTTPException) {
      const status = err.status
      const message = status === 413 ? 'The request is too large.' : status === 400 ? 'The request could not be understood.' : err.message
      return c.json({ error: { code: status === 413 ? 'payload_too_large' : 'bad_request', message }, requestId }, status)
    }
    // Two identical requests at once (a double click, a retry) can both pass a "does it exist" check; the database's
    // unique index then refuses the second. Nothing was saved by it, so answer like the check would have.
    if (isUniqueViolation(err)) {
      log.warn('duplicate request refused by a unique index', { requestId, path: c.req.path, method: c.req.method, constraint: (err as { constraint?: string }).constraint })
      return c.json({ error: { code: 'conflict', message: 'This was already saved. Refresh the page to see the latest.' }, requestId }, 409)
    }
    // Only for the app and API; payment webhooks keep answering 500 so the provider's retry behavior is unchanged.
    if (isBadValue(err) && c.req.path.startsWith('/api/')) {
      log.warn('value refused by the database', { requestId, path: c.req.path, method: c.req.method, code: (err as { code?: string }).code, constraint: (err as { constraint?: string }).constraint })
      return c.json({ error: { code: 'unsupported_value', message: 'One of the values could not be saved. Check the text, dates and numbers, then try again.' }, requestId }, 400)
    }
    log.error('unhandled error', { requestId, path: c.req.path, method: c.req.method, err })
    return c.json({ error: { code: 'internal_error', message: 'Something went wrong on our side. Please try again; if it persists, contact support with the request ID.' }, requestId }, 500)
  })

  // ---------- API ----------
  app.use('/api/*', async (c, next) => {
    c.header('cache-control', 'no-store')
    // Cookie-authenticated API: reject cross-site state-changing requests.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin')
      const allowed = new URL(config.appUrl).origin
      const self = new URL(c.req.url).origin
      if (origin && origin !== allowed && origin !== self) throw forbidden('Cross-origin request blocked.')
      if (!origin && c.req.header('sec-fetch-site') === 'cross-site') throw forbidden('Cross-origin request blocked.')
    }
    // The app's own demo seeding requests do not count against anyone's limit.
    const r = c.req.header('x-tq-internal') === INTERNAL_SEED_TOKEN ? { ok: true, retryAfterSec: 0 } : deps.limiters.api.take(clientIp(c))
    if (!r.ok) {
      c.header('Retry-After', String(r.retryAfterSec))
      throw tooMany()
    }
    await next()
  })

  // 1 MB is left for the form around the file. A refusal names the file's own limit.
  const fileLimit = (maxBytes: number) => bodyLimit({ maxSize: maxBytes + 1024 * 1024, onError: () => { throw fileTooLarge(maxBytes) } })
  const uploadLimit = fileLimit(config.maxUploadBytes)
  const importLimit = fileLimit(IMPORT_MAX_BYTES)
  const logoLimit = fileLimit(LOGO_MAX_BYTES)
  const jsonLimit = bodyLimit({ maxSize: 3 * 1024 * 1024 })
  const audioLimit = fileLimit(MAX_AUDIO_BYTES)
  const mediaLimit = fileLimit(Math.max(config.maxUploadBytes, config.maxVideoBytes))
  app.use('/api/*', async (c, next) => {
    const p = c.req.path
    const isUpload = p === '/api/documents/upload' || p === '/api/v1/documents/upload' || p === '/api/library/sources' || p === '/api/portal/documents'
      // A client's answer to a document request (often a phone photo or a scan) takes the same size limit as any other upload.
      || /^\/api\/portal\/document-requests\/[^/]+\/items\/[^/]+$/.test(p)
    if (p === '/api/website/media') return mediaLimit(c, next)
    if (p === '/api/org/branding/logo') return logoLimit(c, next)
    if (p === '/api/import' || p === '/api/import/preview') return importLimit(c, next)
    if (/^\/api\/ai\/cases\/[^/]+\/dictation$/.test(p)) return audioLimit(c, next)
    return (isUpload ? uploadLimit : jsonLimit)(c, next)
  })

  app.use('/api/*', loadSession)
  app.use('/api/v1/*', apiKeyAuth)
  app.use('/api/v1', apiKeyAuth)
  app.use('/api/*', async (c, next) => {
    const user = c.get('user')
    if (!user && !isPublicApi(c.req.method, c.req.path)) throw unauthorized()
    if (user?.role === 'client' && !clientAllowed(c.req.path)) throw forbidden('This area is only available to the law firm.')
    await next()
  })
  // Demo workspaces (Hub access codes): ends revoked sessions and refuses what a demo may not do.
  app.use('/api/*', demoGuard)

  // Changes to the firm calendar, tasks or cases queue a Google Calendar sync for the firm's connected users.
  const CALENDAR_SOURCES = /^\/api\/(v1\/)?(events|tasks|cases)(\/|$)/
  app.use('/api/*', async (c, next) => {
    await next()
    const org = c.get('org')
    if (org && !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.res.status < 400 && CALENDAR_SOURCES.test(c.req.path)) {
      await markCalendarsDirty(deps.db, org.id).catch((err) => log.warn('calendar dirty flag failed', { err }))
    }
  })

  app.route('/api/auth', authRoutes)
  app.route('/api/integrations', integrationsRoutes)
  app.route('/api/reference', referenceRoutes)
  app.route('/api/org', orgRoutes)
  app.route('/api/admin', adminRoutes)
  app.route('/api/subscription', subscriptionRoutes)
  for (const [path, routes] of [
    ['/api/dashboard', dashboardRoutes], ['/api/clients', clientsRoutes], ['/api/cases', casesRoutes],
    ['/api/documents', documentsRoutes], ['/api/events', eventsRoutes], ['/api/ai', aiRoutes],
    ['/api/library', libraryRoutes], ['/api/billing', billingRoutes], ['/api/reports', reportsRoutes],
    ['/api/tasks', tasksRoutes], ['/api/workspace', workspaceRoutes], ['/api/portal', portalRoutes],
    ['/api/deadlines', deadlinesRoutes], ['/api/import', importsRoutes], ['/api/website', websiteRoutes], ['/api/signatures', signaturesRoutes], ['/api/document-requests', documentRequestsRoutes], ['/api/hearings', hearingsRoutes], ['/api/whatsapp', whatsappRoutes], ['/api/glossary', glossaryRoutes], ['/api/credentials', credentialsRoutes], ['/api/kyc', kycRoutes], ['/api/compare', compareRoutes], ['/api/funds', fundsRoutes], ['/api/clauses', clauseRoutes], ['/api/playbook', playbookRoutes], ['/api/engagements', engagementRoutes], ['/api/onboarding', onboardingRoutes], ['/api/roll', rollRoutes], ['/api/judgments', judgmentRoutes], ['/api/time-suggestions', timeCaptureRoutes], ['/api/client-updates', clientUpdateRoutes], ['/api/notices', noticeRoutes], ['/api/experts', expertRoutes], ['/api/originals', originalRoutes], ['/api/closing', closingRoutes], ['/api/settlement', settlementRoutes], ['/api/hearing-prep', hearingPrepRoutes], ['/api/workload', workloadRoutes], ['/api/corporate', corporateRoutes], ['/api/arbitration', arbitrationRoutes], ['/api/resolutions', resolutionRoutes], ['/api/cheques', chequeRoutes], ['/api/poa', poaRoutes], ['/api/leases', leaseRoutes]
  ] as const) {
    app.use(`${path}/*`, requireActiveSubscription)
    app.use(path, requireActiveSubscription)
    app.route(path, routes)
  }
  // ---------- Public API v1 (API keys; same handlers and rules as the app) ----------
  const whoAmI = (c: any) => {
    const { user, org } = c.var
    return c.json({ organization: { id: org.id, name: org.name, plan: org.plan }, acting_as: { id: user.id, name: user.name, role: user.role }, api_key: c.var.apiKey })
  }
  app.get('/api/v1', whoAmI)
  app.get('/api/v1/me', whoAmI)
  for (const [path, routes] of [
    ['/api/v1/clients', clientsRoutes], ['/api/v1/cases', casesRoutes], ['/api/v1/documents', documentsRoutes],
    ['/api/v1/billing', billingRoutes], ['/api/v1/tasks', tasksRoutes], ['/api/v1/events', eventsRoutes],
    ['/api/v1/clauses', clauseRoutes]
  ] as const) {
    app.use(`${path}/*`, requireActiveSubscription)
    app.use(path, requireActiveSubscription)
    app.route(path, routes)
  }
  app.route('/api/demo', demoRoutes(deps, (method, path, body, headers) =>
    Promise.resolve(app.request(path, { method, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) }))))
  app.all('/api/*', (c) => c.json({ error: { code: 'not_found', message: 'API endpoint not found' } }, 404))

  // ---------- Payments (public, verified by signature / re-fetch from Tap) ----------
  app.use('/webhooks/*', bodyLimit({ maxSize: 256 * 1024 }))
  app.route('/', tapPublicRoutes)
  app.route('/', invoiceWebhookRoutes(deps))

  // ---------- Calendar feed (token in URL, read-only) ----------
  app.get('/calendar/:file', async (c) => {
    const m = c.req.param('file').match(/^([A-Za-z0-9_-]{20,100})\.ics$/)
    const r = deps.limiters.api.take(`ics:${clientIp(c)}`)
    if (!m || !r.ok) return c.text('Not found', 404)
    const ics = await buildIcs(deps.db, m[1]!, config.appUrl)
    if (!ics) return c.text('Not found', 404)
    c.header('content-type', 'text/calendar; charset=utf-8')
    c.header('cache-control', 'private, max-age=300')
    return c.body(ics)
  })

  // ---------- Health ----------
  app.get('/health', (c) => c.json({ status: 'ok' }))
  app.get('/ready', async (c) => {
    const dbOk = await deps.db.ping()
    return c.json({ status: dbOk ? 'ready' : 'degraded', db: dbOk, ai: deps.ai.configured, email: deps.mailer.configured }, dbOk ? 200 : 503)
  })

  // ---------- Static assets ----------
  const longCache = async (c: any, next: any) => {
    await next()
    if (c.res.status === 200) c.header('cache-control', c.req.query('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600')
  }
  app.use('/static/*', longCache, serveStatic({ root: './public' }))
  app.use('/vendor/fa/*', longCache, serveStatic({
    root: './node_modules/@fortawesome/fontawesome-free',
    rewriteRequestPath: (p) => p.replace(/^\/vendor\/fa/, '')
  }))
  app.get('/favicon.ico', (c) => c.redirect(`/static/favicon.svg?v=${assetVersion}`, 301))
  app.get('/manifest.webmanifest', (c) => {
    c.header('content-type', 'application/manifest+json')
    c.header('cache-control', 'public, max-age=3600')
    return c.body(JSON.stringify({
      name: 'TrustiqLegal', short_name: 'TrustiqLegal', description: 'Legal practice management and AI for GCC law firms',
      start_url: '/app', scope: '/', display: 'standalone', background_color: '#f8fafc', theme_color: '#1a365d', dir: 'auto',
      icons: [
        { src: '/static/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/static/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/static/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
      ]
    }))
  })
  const swSource = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8')
  app.get('/sw.js', (c) => {
    c.header('content-type', 'text/javascript; charset=utf-8')
    c.header('cache-control', 'no-cache')
    return c.body(swSource)
  })
  app.get('/robots.txt', (c) => c.text('User-agent: *\nAllow: /\nDisallow: /app\nDisallow: /api\n'))

  // ---------- Pages ----------
  const html = (body: string) => (c: any) => {
    c.header('cache-control', 'no-cache')
    return c.html(body)
  }
  app.get('/', html(landingPage({ assetVersion, salesEmail: config.salesEmail, supportEmail: config.supportEmail })))
  app.get('/ar', html(landingPage({ assetVersion, salesEmail: config.salesEmail, supportEmail: config.supportEmail, lang: 'ar' })))
  // TrustiqLegal's own blog.
  app.route('/', platformBlogRoutes(deps, assetVersion))
  app.get('/app', html(appShell({ assetVersion })))
  app.get('/app/', (c) => c.redirect('/app'))
  app.get('/addin/taskpane', html(addinTaskpane(assetVersion)))
  app.get('/addin/manifest.xml', (c) => {
    c.header('content-type', 'application/xml; charset=utf-8')
    c.header('content-disposition', 'attachment; filename="trustiqlegal-word-addin.xml"')
    c.header('cache-control', 'no-cache')
    return c.body(addinManifest(config.appUrl, ADDIN_VERSION))
  })
  app.get('/developers', html(apiDocsPage({ assetVersion, appUrl: config.appUrl })))
  app.get('/terms', html(legalPage('terms', { assetVersion, supportEmail: config.supportEmail })))
  app.get('/privacy', html(legalPage('privacy', { assetVersion, supportEmail: config.supportEmail })))

  // Public firm websites (blog, consultation form, chatbot).
  app.route('/f', firmSiteRoutes(deps, assetVersion))
  // Homepage assistant about the platform itself.
  app.route('/help', helpRoutes(deps))
  app.route('/firms', firmRoutes(deps))
  app.route('/', hubWebhookRoutes(deps))
  // Public e-signature pages (the link token is the signer's credential).
  app.route('/sign', signRoutes(deps, assetVersion))
  // Public invoice payment pages (the link token only allows paying that invoice).
  app.route('/pay', payRoutes(deps, assetVersion))

  app.notFound((c) => c.html(legalPage('404', { assetVersion, supportEmail: config.supportEmail }), 404))

  return app
}
