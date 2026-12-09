import { beforeAll, describe, expect, it } from 'vitest'
import { setup } from './helpers'

// Customer facing English uses American spelling and no en or em dash characters.
const DASH = /[–—]/
const BRITISH = /\b(authoris\w*|organis\w*|summaris\w*|recognis\w*|analys(e|ed|ing)|favour\w*|licen[c]e|practise|cancell(ed|ing)|colour\w*|utilis\w*|realis(e|ed|ing|ation)|programme\w*|notaris\w*)\b/i

// The app bundle's locale file is plain JavaScript without type declarations.
const EN_LOCALE: string = '../public/static/app/locales/en.js'
let en: Record<string, string>
let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => {
  en = (await import(EN_LOCALE)).default
  ctx = await setup()
})

const visibleText = (html: string) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')

describe('public copy', () => {
  it('the English app strings have no dash characters or British spellings', () => {
    const bad = Object.entries(en).filter(([, v]) => DASH.test(v) || BRITISH.test(v))
    expect(bad).toEqual([])
  })

  it('the Arabic app strings have no dash characters', async () => {
    const ar: Record<string, string> = (await import('../public/static/app/locales/ar.js' as string)).default
    // Subscription payment messages are payments adjacent and wait for approval.
    const bad = Object.entries(ar).filter(([k, v]) => DASH.test(v) && v !== '—' && !k.startsWith('subscription.'))
    expect(bad).toEqual([])
  })

  it('the landing pages have no dash characters, and the English one uses American spelling', async () => {
    for (const path of ['/', '/ar']) {
      const res = await ctx.app.request(path)
      expect(res.status, path).toBe(200)
      const html = await res.text()
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''
      expect(title, path).toContain('TrustiqLegal | ')
      expect(visibleText(html).match(DASH), path).toBeNull()
      if (path === '/') expect(visibleText(html).match(BRITISH)).toBeNull()
    }
  })

  it('the API documentation and legal pages have no dash characters', async () => {
    for (const path of ['/developers', '/terms', '/privacy']) {
      const res = await ctx.app.request(path)
      expect(res.status, path).toBe(200)
      const html = await res.text()
      expect(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '', path).not.toMatch(DASH)
      expect(visibleText(html).match(DASH), path).toBeNull()
    }
  })

  it('server generated English labels and checklist steps use American spelling', async () => {
    const { CHECKLISTS } = await import('../src/services/reference')
    const steps = Object.values(CHECKLISTS).flat().map((s) => s.en)
    expect(steps.filter((t) => BRITISH.test(t))).toEqual([])
    const { readFileSync } = await import('node:fs')
    // English strings shown to people from these modules (import warnings, company roles, POA text, playbook).
    for (const f of ['src/services/bulk-import.ts', 'src/services/corporate.ts', 'src/services/poa.ts', 'src/services/playbook.ts', 'src/routes/compare.ts',
      // The assistant's product help, demo workspace data and the partner analytics CSV headers.
      'src/services/platform-help.ts', 'src/services/demo-seed.ts', 'src/routes/reports.ts',
      // Bilingual corporate resolutions generated for signature.
      'src/services/resolutions.ts']) {
      const strings = readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').match(/(['`])(?:(?!\1)[^\\]|\\.)*\1/g) ?? []
      expect(strings.filter((t) => /\s/.test(t) && BRITISH.test(t)), f).toEqual([])
    }
  })

  it('the assistant help names the compare button with its label in the app', async () => {
    const { platformKnowledge } = await import('../src/services/platform-help')
    const help = platformKnowledge({ salesEmail: 'sales@example.com', supportEmail: 'support@example.com', appUrl: 'https://app.example.com' })
    expect(help).toContain(`"${en['cmp.summarise']}"`)
    expect(help.match(BRITISH)).toBeNull()
  })

  it('emails, calendar titles and generated documents have no dash characters', async () => {
    const { readFileSync } = await import('node:fs')
    // Modules whose strings reach clients and firms as email subjects and bodies, calendar entries, file names or document text.
    const files = [
      'src/routes/document-requests.ts', 'src/services/document-requests.ts', 'src/routes/signatures.ts', 'src/services/signatures.ts',
      'src/services/hearings.ts', 'src/services/matter-finance.ts', 'src/routes/settlement.ts', 'src/routes/notices.ts', 'src/routes/judgments.ts',
      'src/services/experts.ts', 'src/services/leases.ts', 'src/services/cheques.ts', 'src/services/originals.ts', 'src/services/roll.ts',
      'src/services/jobs.ts', 'src/services/google-calendar.ts', 'src/services/corporate.ts', 'src/routes/closing.ts', 'src/routes/hearing-prep.ts',
      'src/routes/poa.ts', 'src/routes/client-updates.ts', 'src/routes/firm-site.ts', 'src/services/arbitration.ts', 'src/services/resolutions.ts',
      'src/services/time-capture.ts',
      // Case briefs, the AI log export and law import messages.
      'src/services/case-brief.ts', 'src/services/ai-log.ts', 'src/services/library-import.ts'
    ]
    for (const f of files) {
      // A lone '—' is the empty value marker in tables, kept until its replacement is decided.
      // The HTML entity table in the law importer decodes dashes found on government sites.
      const code = readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/ndash: '–', mdash: '—'/, '').replace(/'—'/g, "''")
      expect(code.split('\n').filter((l) => DASH.test(l)), f).toEqual([])
    }
  })
})
