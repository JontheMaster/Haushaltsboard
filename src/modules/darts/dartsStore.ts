import { useEffect, useSyncExternalStore } from 'react'
import { isLive, sessionState, settleByLive, type DartDay, type DartSession } from '../../../supabase/functions/_shared/dartsLogic.ts'
import { addDays, berlinDay, berlinHHMM, berlinTime } from '../../lib/time'
import { supabase } from '../../lib/supabase'

// Dart (Wunsch Jonathan 14.12.2026): Spielplan aus darts_days (füllt die Edge Function `darts`: heute von Sport1, sonst TheSportsDB).
// Ein gemeinsamer Stand pro Gerät, live per Realtime, keine eigene Abfrage aus dem Browser.

// Stand einer Session und Texte liegen in der gemeinsamen Datei (auch fürs Handy-Widget)
export * from '../../../supabase/functions/_shared/dartsLogic.ts'

/** flags = Spielername → Flaggen-Code (flag-icons), aus darts_players (15.12.2026) */
type State = {
  days: DartDay[]
  loaded: boolean
  flags: Record<string, string>
}
let state: State = { days: [], loaded: false, flags: {} }
const listeners = new Set<() => void>()
let started = false

function load() {
  supabase
    .from('darts_days')
    .select('id, day, title, venue, description, sessions')
    // ab gestern: lange Abende laufen über Mitternacht
    .gte('day', addDays(berlinDay(), -1))
    .order('day')
    .then(({ data }) => {
      state = {
        ...state,
        days: ((data ?? []) as unknown as DartDay[]).map(settleByLive),
        loaded: true,
      }
      listeners.forEach((l) => l())
    })
}

function loadFlags() {
  supabase
    .from('darts_players')
    .select('name, flag')
    .not('flag', 'is', null)
    .then(({ data }) => {
      state = {
        ...state,
        flags: Object.fromEntries((data ?? []).map((p) => [p.name, p.flag as string])),
      }
      listeners.forEach((l) => l())
    })
}

function start() {
  if (started) return
  started = true
  load()
  loadFlags()
  supabase
    .channel('darts-days')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'darts_days' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'darts_players' }, loadFlags)
    .subscribe()
}

export function useDarts(): State {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

// ── Wann die Kachel an der Wand dasteht ───────────────────────────────────────────────────────────
/** Abend-Session: von 16 bis 23 Uhr, länger, solange noch gespielt wird (27.12.2026: ab Runde 3 oft bis nach 23 Uhr) */
export const EVENING_FROM = 16
export const EVENING_TO = 23
/** Nachmittags-Session nur Samstag und Sonntag (Wunsch Jonathan): von 12 bis 17 Uhr (bzw. bis sie vorbei ist), danach übernimmt der Abend */
export const AFTERNOON_FROM = 12
export const AFTERNOON_TO = 17

// Stunde in Berlin als Zahl. Nicht über Intl mit nur hour: de-DE liefert dann „22 Uhr“, Number() daraus ist NaN,
// und die Wand-Kachel erschien nie (14.12.2026).
const hourOf = (d: Date) => Number(berlinTime(d).hh)
const isWeekend = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return wd === 0 || wd === 6
}

export type CurrentSession = { day: DartDay; session: DartSession }

/** Welche Session gerade an die Wand gehört (oder keine) */
export function wallSession(days: DartDay[], now: Date): CurrentSession | null {
  const today = berlinDay(now)
  const hour = hourOf(now)
  // nach Mitternacht: der Abend von gestern, solange er läuft
  if (hour < 3)
    for (const day of days.filter((d) => d.day === addDays(today, -1))) {
      const evening = day.sessions.find((s) => s.name === 'evening' && s.matches.length)
      if (evening && isLive(day, evening, now)) return { day, session: evening }
    }
  for (const day of days.filter((d) => d.day === today)) {
    const afternoon = day.sessions.find((s) => s.name === 'afternoon' && s.matches.length)
    const evening = day.sessions.find((s) => s.name === 'evening' && s.matches.length)
    const eveningStarted = !!evening?.start && now.getTime() >= Date.parse(evening.start)
    if (afternoon && isWeekend(today) && hour >= AFTERNOON_FROM && (hour < AFTERNOON_TO || (!eveningStarted && isLive(day, afternoon, now))))
      return { day, session: afternoon }
    // Werktags kommt die Kachel ab 16 Uhr: läuft der Nachmittag noch, steht erst er da, dann der Abend (29.12.2026)
    if (afternoon && hour >= EVENING_FROM && !eveningStarted && isLive(day, afternoon, now)) return { day, session: afternoon }
    const eveningFrom = afternoon && isWeekend(today) ? AFTERNOON_TO : EVENING_FROM
    if (evening && hour >= eveningFrom && (hour < EVENING_TO || isLive(day, evening, now))) return { day, session: evening }
  }
  return null
}

/** Handy: die laufende oder nächste Session (heute oder in den nächsten Tagen) */
export function nextSession(days: DartDay[], now: Date): CurrentSession | null {
  const cutoff = now.getTime() - 5 * 3600_000
  for (const day of days) {
    for (const session of day.sessions) {
      if (!session.matches.length) continue
      const start = session.start ? Date.parse(session.start) : Date.parse(`${day.day}T20:00:00`)
      // vorbei: alle mit Ergebnis oder nach der Zeitgrenze (Ergebnisse kommen oft spät)
      const st = sessionState(day, session, now)
      const finished = session.matches.every((m, i) => m.home_score !== null || st.over.has(i))
      if (start > cutoff && !(finished && start < now.getTime())) return { day, session }
    }
  }
  return null
}

// ── Texte ─────────────────────────────────────────────────────────────────────────────────────────
export const venueName = (venue: string | null) => (venue && /alexandra palace/i.test(venue) ? 'Ally Pally' : venue)

export const sessionLabel = (s: DartSession) => (s.name === 'afternoon' ? 'Nachmittag' : 'Abend')
export const sessionStart = (s: DartSession) => (s.start ? berlinHHMM(s.start) : null)
