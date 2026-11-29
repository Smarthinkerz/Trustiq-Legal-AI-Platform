import { beforeAll, describe, expect, it } from 'vitest'
import { setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('static assets', () => {
  it('no longer serves the old prototype scripts and styles', async () => {
    for (const path of ['/static/app.js', '/static/style.css', '/static/test-navigation.js']) {
      expect((await ctx.app.request(path)).status, path).toBe(404)
    }
  })

  it('still serves the current app bundle and styles', async () => {
    expect((await ctx.app.request('/static/app.css')).status).toBe(200)
    expect((await ctx.app.request('/static/favicon.svg')).status).toBe(200)
  })
})
