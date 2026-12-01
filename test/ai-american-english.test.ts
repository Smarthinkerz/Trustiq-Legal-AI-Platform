import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AMERICAN_SPELLING } from '../src/lib/style'
import { updateMessages } from '../src/services/client-updates'
import { chatSystemPrompt } from '../src/services/legal-prompts'

const servicesDir = join(__dirname, '..', 'src', 'services')
const sources = readdirSync(servicesDir).filter((f) => f.endsWith('.ts')).map((f) => ({ f, s: readFileSync(join(servicesDir, f), 'utf8') }))

describe('AI writes English with American spelling', () => {
  it('client updates in English ask for American spelling, never British English', () => {
    const [system] = updateMessages('en', '- hearing held', null, 'Example Law')
    expect(system.content).toContain(AMERICAN_SPELLING)
    expect(system.content).not.toMatch(/British/)
    const [arSystem] = updateMessages('ar', '- hearing held', null, 'Example Law')
    expect(arSystem.content).not.toContain(AMERICAN_SPELLING)
  })

  it('the assistant asks for American spelling in English only', () => {
    expect(chatSystemPrompt({ lang: 'en' })).toContain(AMERICAN_SPELLING)
    expect(chatSystemPrompt({ lang: 'ar' })).not.toContain(AMERICAN_SPELLING)
  })

  it('every English output instruction in the AI prompts carries the spelling rule', () => {
    const steers = /(?:Respond|Write)[^'`\n]*\b(?:professional|legal) English\./
    for (const { f, s } of sources) {
      for (const line of s.split('\n').filter((l) => steers.test(l))) {
        if (f === 'translation.ts') continue // faithful translation keeps the register of GCC legal English
        expect(line, `${f}: ${line.trim()}`).toContain('AMERICAN_SPELLING')
      }
    }
  })

  it('prompt instructions do not use British spellings themselves', () => {
    for (const { f, s } of sources) {
      for (const word of ['Summarise', 'summarise', 'organised', 'notarisation']) {
        expect(s.includes(word), `${f} contains "${word}"`).toBe(false)
      }
    }
  })
})
