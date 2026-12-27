import { useEffect, useSyncExternalStore } from 'react'
import { playedInSets, toWin } from '../../../supabase/functions/_shared/dartsFormat.ts'
import { addDays, berlinDay, berlinHHMM, berlinTime } from '../../lib/time'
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
export type DartSession = {
  name: 'afternoon' | 'evening'
  start: string | null
  matches: DartMatch[]
}
export type DartDay = {
  id: string
  day: string
  title: string
  venue: string | null
  description: string | null
  sessions: DartSession[]
}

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

/**
 * Die Quelle trägt Endergebnisse oft erst spät ein und schreibt ein fertiges Spiel noch als „v“ mit Satzstand
 * (16.12.2026: Humphries 3:0 Sätze stand noch als laufend da, Springer spielte schon). Wie viele Sätze zum Sieg
 * nötig sind, steht bei der WM über die Runde fest (`toWin`), sonst zeigen es die fertigen Spiele derselben Session (sonst desselben Tages); erreicht der Satzstand das,
 * gilt das Spiel als beendet.
 */
export function settleByLive(day: DartDay): DartDay {
  const format = toWin(day.title, day.description)
  const dayTarget = winTarget(day.sessions.flatMap((s) => s.matches))
  return {
    ...day,
    sessions: day.sessions.map((s) => {
      const need = format ?? winTarget(s.matches) ?? dayTarget
      if (!need) return s
      return {
        ...s,
        matches: s.matches.map((m) =>
          m.home_score === null && m.live && Math.max(m.live.home, m.live.away) >= need && m.live.home !== m.live.away
            ? {
                ...m,
                home_score: m.live.home,
                away_score: m.live.away,
                live: null,
              }
            : m,
        ),
      }
    }),
  }
}

/** Sätze (bzw. Legs) zum Sieg, abgelesen an den fertigen Spielen; null = noch keins fertig */
function winTarget(matches: DartMatch[]): number | null {
  const wins = matches.filter((m) => m.home_score !== null && m.away_score !== null).map((m) => Math.max(m.home_score!, m.away_score!))
  return wins.length ? Math.min(...wins) : null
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
const ROUNDS: [RegExp, string][] = [
  [/round one/i, '1. Runde'],
  [/round two/i, '2. Runde'],
  [/round three/i, '3. Runde'],
  [/round four/i, '4. Runde'],
  [/quarter/i, 'Viertelfinale'],
  [/semi/i, 'Halbfinale'],
  [/final/i, 'Finale'],
]

/**
 * „Paddy Power World Darts Championship Day 4“ → „WM · Tag 4“. Ab Runde 2 zählt die Quelle pro Runde neu
 * („Round 2 Day 1“, 20.12.2026) → „WM · 2. Runde“ (kurz, passt in die Kachel; „Tag 1“ allein wäre falsch).
 */
export function eventName(title: string): string {
  const dayNo = title.match(/\bday\s+(\d+)/i)?.[1]
  const round = title.match(/\bround\s+(\d+)/i)?.[1]
  const name = /world darts championship/i.test(title)
    ? 'WM'
    : /premier league/i.test(title)
      ? 'Premier League'
      : title
          .replace(/^(paddy power|bet365|betfred|cazoo|mr vegas|boylesports|ladbrokes|unibet)\s+/i, '')
          .replace(/\s*\b(round\s+\d+\s*)?day\s+\d+.*$/i, '')
          .trim()
  const late = /\bsemi[\s-]*final/i.test(title)
    ? 'Halbfinale'
    : /\bquarter[\s-]*final/i.test(title)
      ? 'Viertelfinale'
      : name === 'WM' && /\bfinals?\b/i.test(title)
        ? 'Finale'
        : null
  if (late) return `${name.replace(/\s*\b(quarter|semi)[\s-]*finals?\b/i, '').trim()} · ${late}`
  return round ? `${name} · ${round}. Runde` : dayNo ? `${name} · Tag ${dayNo}` : name
}

export function roundName(description: string | null): string | null {
  if (!description) return null
  return ROUNDS.find(([re]) => re.test(description))?.[1] ?? null
}

/**
 * Das Spiel, das laut Quelle gerade läuft (16.12.2026): eins mit Zwischenstand, sonst das erste ohne Ergebnis.
 * Uhrzeiten pro Spiel gibt es nicht: die PDC nennt nur den Beginn der Session, jedes Spiel startet nach dem vorigen.
 */
export function currentMatch(s: DartSession): number {
  const withScore = s.matches.findIndex((m) => m.home_score === null && m.live)
  return withScore >= 0 ? withScore : s.matches.findIndex((m) => m.home_score === null)
}

/**
 * Höchstdauer eines Spiels: bei der WM (Sätze) 18 Min pro nötigem Satz (1. Runde, 3 Sätze → 54 Min; ein WM-Spiel dauert meist 35–50 Min), sonst
 * (Legs) 5 Min pro nötigem Leg + 10. Bewusst großzügig: nur eine Grenze, keine Uhrzeit, die angezeigt wird.
 */
const MIN_PER_SET = 18
/** ab Runde 3 (4+ Sätze zum Sieg) mehr Zeit pro Satz und Reserve: am 27.12.2026 lief Spiel 1 nach 90 Min noch */
const LONG_MIN_PER_SET = 20
const LONG_BUFFER = 15
const MIN_PER_LEG = 5
/** ohne fertiges Spiel: so viele Sätze zum Sieg (WM-Auftakt) bzw. Legs */
const DEFAULT_SETS = 3
const DEFAULT_LEGS = 10
const PREMIER_LEAGUE_LEGS = 6

export type SessionState = {
  /** läuft gerade (Live-Abzeichen, „Jetzt schauen“) */
  live: boolean
  /** Index des laufenden Spiels, -1 = keins */
  now: number
  /** Spiele ohne Ergebnis, die nach der Zeit schon vorbei sein müssen („Ergebnis folgt“) */
  over: Set<number>
}

/**
 * Stand einer Session (19.12.2026, Wunsch Jonathan): TheSportsDB trägt Ergebnisse von Hand und oft über eine Stunde
 * zu spät ein (19.12.: letztes Nachmittagsspiel gegen 17 Uhr vorbei, Ergebnis erst gegen 18:50). Darum zusätzlich
 * eine Zeitgrenze: Spiel i kann frühestens nach i × Höchstdauer beginnen, umgekehrt muss nach i × Höchstdauer
 * mindestens Spiel i laufen. Was laut Quelle offen, nach der Zeit aber vorbei ist, steht als „Ergebnis folgt“ da.
 */
export function sessionState(day: DartDay, s: DartSession, now: Date): SessionState {
  const idle: SessionState = { live: false, now: -1, over: new Set() }
  if (!s.start) return idle
  const elapsedMin = (now.getTime() - Date.parse(s.start)) / 60_000
  const first = currentMatch(s)
  if (elapsedMin < 0 || first < 0) return idle
  const sets = playedInSets(day.title)
  const fallback = sets ? DEFAULT_SETS : /premier league/i.test(day.title) ? PREMIER_LEAGUE_LEGS : DEFAULT_LEGS
  const need = toWin(day.title, day.description) ?? winTarget(s.matches) ?? winTarget(day.sessions.flatMap((x) => x.matches)) ?? fallback
  const long = sets && need > 3
  const maxMatch = long ? need * LONG_MIN_PER_SET : sets ? need * MIN_PER_SET : need * MIN_PER_LEG + 10
  const byTime = Math.max(0, Math.floor((elapsedMin - (long ? LONG_BUFFER : 0)) / maxMatch))
  const current = Math.max(first, byTime)
  const over = new Set(s.matches.map((m, i) => (i < current && m.home_score === null ? i : -1)).filter((i) => i >= 0))
  if (current >= s.matches.length) return { live: false, now: -1, over }
  return { live: elapsedMin < 6 * 60, now: current, over }
}

export const venueName = (venue: string | null) => (venue && /alexandra palace/i.test(venue) ? 'Ally Pally' : venue)

export const sessionLabel = (s: DartSession) => (s.name === 'afternoon' ? 'Nachmittag' : 'Abend')
export const sessionStart = (s: DartSession) => (s.start ? berlinHHMM(s.start) : null)

/** läuft gerade: begonnen, laut Quelle oder Zeitgrenze noch nicht vorbei, höchstens 6 Std */
export const isLive = (day: DartDay, s: DartSession, now: Date) => sessionState(day, s, now).live
