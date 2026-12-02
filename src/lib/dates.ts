// Today in the Gulf (UTC+4 covers Oman and the UAE; the others are UTC+3, so the date rarely differs).
// Use this, not new Date().toISOString().slice(0, 10), wherever "today" is shown to people or given to the AI:
// the UTC date is still yesterday from midnight to 04:00 in Muscat.
export const gulfToday = (now = Date.now()) => new Date(now + 4 * 3600_000).toISOString().slice(0, 10)

// The Gulf calendar day of a stored timestamp (for example when an enquiry arrived or a brief was written).
export const gulfDate = (at: unknown) => gulfToday(at instanceof Date ? at.getTime() : Date.parse(String(at)))

// The calendar day of an all-day event. The calendar saves one at the browser's local midnight (midnight Gulf time is
// 20:00 UTC the day before), registers save it at midnight Muscat time and dictation at midnight UTC. Read in Gulf time,
// every one of these (any zone from UTC to UTC+4) lands on the day the user picked; read in UTC, most print a day early.
export const allDayDate = gulfDate
