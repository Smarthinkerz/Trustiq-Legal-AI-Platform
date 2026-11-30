import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { firmBlogPage, firmPostPage, type PublicSite } from '../src/pages/firm-site'
import { blogIndexPage, blogPostPage, type BlogPost } from '../src/pages/platform-blog'

// Published 20:30 UTC on 30 November, which is already 1 December (00:30) in Muscat and Dubai
// and still 30 November (23:30) in Riyadh.
const PUBLISHED = '2026-11-30T20:30:00.000Z'
const hostZone = process.env.TZ
beforeAll(() => { process.env.TZ = 'UTC' })
afterAll(() => { if (hostZone === undefined) delete process.env.TZ; else process.env.TZ = hostZone })

const site = (jurisdiction: string | null): PublicSite => ({
  slug: 'example-firm', firm_name: 'Example Firm', firm_name_ar: null, primary_color: '#1a365d', accent_color: '#d69e2e', has_logo: false,
  tagline: null, tagline_ar: null, about: null, about_ar: null, practice_areas: [], contact_email: null, phone: null, whatsapp: null,
  address: null, address_ar: null, office_hours: null, office_hours_ar: null, chatbot_enabled: false, chatbot_greeting: null, chatbot_greeting_ar: null,
  default_jurisdiction: jurisdiction
})
const post = { slug: 'a-post', title: 'A post', title_ar: null, excerpt: 'Short', excerpt_ar: null, body: 'Body', body_ar: null, published_at: PUBLISHED, cover_media_id: null, cover_alt: null }
const common = { lang: 'en' as const, assetVersion: 'test', appUrl: 'https://app.example.com' }

describe('blog dates follow the publisher\'s calendar day, not the server zone', () => {
  it('a firm website shows the day in the firm\'s home jurisdiction', () => {
    const oman = firmPostPage({ ...common, site: site('oman'), post })
    expect(oman).toContain('1 December 2026')
    expect(oman).not.toContain('30 November 2026')
    expect(firmBlogPage({ ...common, site: site('uae'), posts: [post] })).toContain('1 December 2026')
    expect(firmBlogPage({ ...common, site: site('ksa'), posts: [post] })).toContain('30 November 2026')
  })

  it('the TrustiqLegal blog shows the Muscat day', () => {
    const p: BlogPost = post
    const shell = { ...common, salesEmail: 'sales@example.com', supportEmail: 'support@example.com' }
    expect(blogPostPage({ ...shell, post: p, media: () => undefined, more: [] })).toContain('1 December 2026')
    expect(blogIndexPage({ ...shell, posts: [p] })).toContain('December 2026')
  })
})
