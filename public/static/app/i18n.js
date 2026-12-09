import en from './locales/en.js'
import ar from './locales/ar.js'

const dicts = { en, ar }
let lang = 'en'

export const getLang = () => lang

// When on, dates are shown with their Hijri (Umm al-Qura) equivalent.
let hijri = false
export const setHijri = (on) => { hijri = !!on }
export const showHijri = () => hijri

export function setLang(next) {
  lang = next === 'ar' ? 'ar' : 'en'
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  try { localStorage.setItem('tq_lang', lang) } catch {}
}

export function initialLang() {
  const fromUrl = new URLSearchParams(location.hash.split('?')[1] || '').get('lang')
  if (fromUrl) return fromUrl
  try { const saved = localStorage.getItem('tq_lang'); if (saved) return saved } catch {}
  return (navigator.language || '').startsWith('ar') ? 'ar' : 'en'
}

// `inLang` renders one string in another language (e.g. an Arabic document shown in the English UI).
export function t(key, vars, inLang) {
  let s = dicts[inLang === 'ar' || inLang === 'en' ? inLang : lang][key] ?? dicts.en[key]
  if (s === undefined) {
    console.warn('[i18n] missing key', key)
    s = key
  }
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')) : s
}

// Arabic UI uses Latin digits, which is the norm in GCC legal software and court filings.
const locale = () => (lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB')

const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
// Calendar day of a value: 'YYYY-MM-DD' strings as-is, timestamps in the viewer's time zone.
const dayOf = (v) => {
  if (isDay(v)) return v
  const d = new Date(v)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const hijriFormat = (month) => new Intl.DateTimeFormat(`${lang === 'ar' ? 'ar' : 'en-GB'}-u-ca-islamic-umalqura-nu-latn`, { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' })

// Pass { hijri: false } where the Hijri date is already shown separately.
export function fmtDate(v, { hijri: withHijri = true } = {}) {
  if (!v) return ''
  const d = isDay(v) ? new Date(v + 'T00:00:00') : new Date(v)
  const g = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(d)
  return hijri && withHijri ? `${g} · ${hijriFormat('short').format(new Date(dayOf(v) + 'T00:00:00Z'))}` : g
}

// A date in the Hijri (Umm al-Qura) calendar.
export function fmtHijri(v) {
  if (!v) return ''
  return hijriFormat('long').format(new Date(dayOf(v) + 'T00:00:00Z'))
}

// The Hijri month(s) covering a range of days, e.g. "Rabiʻ II to Jumada I 1448 AH".
export function fmtHijriMonths(fromDay, toDay) {
  const f = hijriFormat('long')
  const part = (d, type) => f.formatToParts(new Date(d + 'T00:00:00Z')).find((p) => p.type === type)?.value
  const a = { m: part(fromDay, 'month'), y: part(fromDay, 'year') }, b = { m: part(toDay, 'month'), y: part(toDay, 'year') }
  const era = part(toDay, 'era') ?? ''
  if (a.m === b.m && a.y === b.y) return `${b.m} ${b.y} ${era}`.trim()
  return t('common.range', { from: `${a.m}${a.y !== b.y ? ` ${a.y}` : ''}`, to: `${b.m} ${b.y} ${era}`.trim() })
}

// Day of the Hijri month, for calendar grids.
export function hijriDay(v) {
  return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', timeZone: 'UTC' }).format(new Date(dayOf(v) + 'T00:00:00Z'))
}

// A 'YYYY-MM-DD' date with its weekday, e.g. "Tuesday, 3 November 2026".
export function fmtDateLong(v, { hijri: withHijri = true } = {}) {
  if (!v) return ''
  const g = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(v + 'T00:00:00Z'))
  return hijri && withHijri ? `${g} · ${fmtHijri(v)}` : g
}

export function fmtDateTime(v, { hijri: withHijri = true } = {}) {
  if (!v) return ''
  const g = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(v))
  return hijri && withHijri ? `${g} · ${hijriFormat('short').format(new Date(dayOf(v) + 'T00:00:00Z'))}` : g
}

// The calendar day of an all-day event, the same for every viewer. The calendar saves one at the browser's local
// midnight, registers at midnight Muscat time and dictation at midnight UTC; read in Gulf time (UTC+4), as the server's
// allDayDate does, each lands on the day picked. Read in the viewer's own zone, a client in London saw the day before.
export const allDayOf = (v) => (isDay(v) ? v : new Date(Date.parse(v) + 4 * 3600_000).toISOString().slice(0, 10))

// The moment an all-day event is saved at: midnight Gulf time on the picked day, as the registers save it. Saved at
// the browser's own midnight instead, a lawyer east of the Gulf (Asia, Australia) stored the day before.
export const allDayStart = (day) => new Date(`${day}T00:00:00+04:00`).toISOString()

const pad2 = (n) => String(n).padStart(2, '0')
const localDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

// The calendar day an event falls on: the Gulf day for an all-day event, the viewer's local day for a timed one.
export const eventDay = (startsAt, allDay) => (allDay ? allDayOf(startsAt) : localDay(new Date(startsAt)))

// A deadline or filing not yet done is overdue once its time has passed; an all-day one only once its Gulf day is over.
export function eventOverdue(e, now = new Date()) {
  if (e.completed_at || !['deadline', 'filing'].includes(e.kind)) return false
  return e.all_day ? allDayOf(e.starts_at) < allDayOf(now.toISOString()) : new Date(e.starts_at) < now
}

// When an event happens: the day alone for an all-day event, otherwise the date and time in the viewer's zone.
export function fmtEventDate(v, allDay, opts) {
  if (!v) return ''
  return allDay ? fmtDate(allDayOf(v), opts) : fmtDateTime(v, opts)
}

export function fmtTime(v) {
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(v))
}

export function fmtMonth(d) {
  return new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(d)
}

export function weekdayNames(style = 'short') {
  const base = new Date(2024, 0, 7) // a Sunday
  return Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale(), { weekday: style }).format(new Date(base.getTime() + i * 86400000)))
}

export function fmtNumber(n) {
  return new Intl.NumberFormat(locale()).format(n)
}

export function fmtMoney(n, currency) {
  if (n == null) return ''
  try {
    const whole = Number.isInteger(Number(n))
    return new Intl.NumberFormat(locale(), { style: 'currency', currency, minimumFractionDigits: whole ? 0 : undefined, maximumFractionDigits: whole ? 0 : 3 }).format(n)
  } catch {
    return `${fmtNumber(n)} ${currency}`
  }
}

export function fmtRelative(v) {
  const diff = (new Date(v).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day')
  return fmtDate(v)
}

export function fmtBytes(n) {
  if (n == null) return ''
  if (n < 1024) return `${n} B`
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1048576).toFixed(1)} MB`
}
