import { useEffect, useSyncExternalStore } from 'react'
import { berlinDay, berlinHHMM, berlinTime } from '../../lib/time'
import { supabase } from '../../lib/supabase'

// Dart (Wunsch Jonathan 14.12.2026): Spielplan aus darts_days (füllt die Edge Function `darts` von TheSportsDB).
// Ein gemeinsamer Stand pro Gerät, live per Realtime, keine eigene Abfrage an TheSportsDB aus dem Browser.

/** live = Satzstand des laufenden Spiels (16.12.2026, aus den Klammern der Quelle), sonst null/fehlt */
export type DartMatch = {
  n: number
  home: string
  away: string
  home_score: number | null
  away_score: number | null
  live?: { home: number; away: number } | null
}
export type DartSession = { name: 'afternoon' | 'evening'; start: string | null; matches: DartMatch[] }
export type DartDay = { id: string; day: string; title: string; venue: string | null; description: string | null; sessions: DartSession[] }

/** flags = Spielername → Flaggen-Code (flag-icons), aus darts_players (15.12.2026) */
type State = { days: DartDay[]; loaded: boolean; flags: Record<string, string> }
let state: State = { days: [], loaded: false, flags: {} }
const listeners = new Set<() => void>()
let started = false

function load() {
  supabase
    .from('darts_days')
    .select('id, day, title, venue, description, sessions')
    .gte('day', berlinDay())
    .order('day')
    .then(({ data }) => {
      state = { ...state, days: ((data ?? []) as unknown as DartDay[]).map(settleByLive), loaded: true }
      listeners.forEach((l) => l())
    })
}

/**
 * Die Quelle trägt Endergebnisse oft erst spät ein und schreibt ein fertiges Spiel noch als „v“ mit Satzstand
 * (16.12.2026: Humphries 3:0 Sätze stand noch als laufend da, Springer spielte schon). Wie viele Sätze zum Sieg
 * nötig sind, zeigen die fertigen Spiele derselben Session (sonst desselben Tages); erreicht der Satzstand das,
 * gilt das Spiel als beendet.
 */
export function settleByLive(day: DartDay): DartDay {
  const target = (matches: DartMatch[]) => {
    const wins = matches.filter((m) => m.home_score !== null && m.away_score !== null).map((m) => Math.max(m.home_score!, m.away_score!))
    return wins.length ? Math.min(...wins) : null
  }
  const dayTarget = target(day.sessions.flatMap((s) => s.matches))
  return {
    ...day,
    sessions: day.sessions.map((s) => {
      const need = target(s.matches) ?? dayTarget
      if (!need) return s
      return {
        ...s,
        matches: s.matches.map((m) =>
          m.home_score === null && m.live && Math.max(m.live.home, m.live.away) >= need && m.live.home !== m.live.away
            ? { ...m, home_score: m.live.home, away_score: m.live.away, live: null }
            : m,
        ),
      }
    }),
  }
}

function loadFlags() {
  supabase
    .from('darts_players')
    .select('name, flag')
    .not('flag', 'is', null)
    .then(({ data }) => {
      state = { ...state, flags: Object.fromEntries((data ?? []).map((p) => [p.name, p.flag as string])) }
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
/** Abend-Session: von 16 bis 23 Uhr */
export const EVENING_FROM = 16
export const EVENING_TO = 23
/** Nachmittags-Session nur Samstag und Sonntag (Wunsch Jonathan): von 12 bis 17 Uhr, danach übernimmt der Abend */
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
  for (const day of days.filter((d) => d.day === today)) {
    const afternoon = day.sessions.find((s) => s.name === 'afternoon' && s.matches.length)
    const evening = day.sessions.find((s) => s.name === 'evening' && s.matches.length)
    if (afternoon && isWeekend(today) && hour >= AFTERNOON_FROM && hour < AFTERNOON_TO) return { day, session: afternoon }
    const eveningFrom = afternoon && isWeekend(today) ? AFTERNOON_TO : EVENING_FROM
    if (evening && hour >= eveningFrom && hour < EVENING_TO) return { day, session: evening }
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
      const finished = session.matches.every((m) => m.home_score !== null)
      if (start > cutoff && !(finished && start < now.getTime())) return { day, session }
    }
  }
  return null
}

// ── Texte ─────────────────────────────────────────────────────────────────────────────────────────
const ROUNDS: [RegExp, string][] = [
  [/round one/i, '1. Runde'],
  [/round two/i, '2. Runde'],
  [/round three/i, '3. Runde'],
  [/round four/i, '4. Runde'],
  [/quarter/i, 'Viertelfinale'],
  [/semi/i, 'Halbfinale'],
  [/final/i, 'Finale'],
]

/** „Paddy Power World Darts Championship Day 4“ → „WM · Tag 4“ */
export function eventName(title: string): string {
  const dayNo = title.match(/\bday\s+(\d+)/i)?.[1]
  const name = /world darts championship/i.test(title)
    ? 'WM'
    : /premier league/i.test(title)
      ? 'Premier League'
      : title
          .replace(/^(paddy power|bet365|betfred|cazoo|mr vegas|boylesports|ladbrokes|unibet)\s+/i, '')
          .replace(/\s*\bday\s+\d+.*$/i, '')
          .trim()
  return dayNo ? `${name} · Tag ${dayNo}` : name
}

export function roundName(description: string | null): string | null {
  if (!description) return null
  return ROUNDS.find(([re]) => re.test(description))?.[1] ?? null
}

/**
 * Das Spiel, das gerade läuft (16.12.2026): eins mit Zwischenstand, sonst das erste ohne Ergebnis.
 * Uhrzeiten pro Spiel gibt es nicht: die PDC nennt nur den Beginn der Session, jedes Spiel startet nach dem vorigen.
 */
export function currentMatch(s: DartSession): number {
  const withScore = s.matches.findIndex((m) => m.home_score === null && m.live)
  return withScore >= 0 ? withScore : s.matches.findIndex((m) => m.home_score === null)
}

export const venueName = (venue: string | null) => (venue && /alexandra palace/i.test(venue) ? 'Ally Pally' : venue)

export const sessionLabel = (s: DartSession) => (s.name === 'afternoon' ? 'Nachmittag' : 'Abend')
export const sessionStart = (s: DartSession) => (s.start ? berlinHHMM(s.start) : null)

/** läuft gerade: begonnen, noch nicht alle Spiele mit Ergebnis, höchstens 6 Std */
export function isLive(s: DartSession, now: Date): boolean {
  if (!s.start) return false
  const t = Date.parse(s.start)
  return t <= now.getTime() && now.getTime() - t < 6 * 3600_000 && s.matches.some((m) => m.home_score === null)
}
