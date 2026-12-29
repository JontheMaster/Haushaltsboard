// Dart: Stand einer Session und Texte (27.12.2026 aus src/modules/darts/dartsStore.ts herausgezogen). Reine Rechnung, genutzt von
// der App und von der Function `widget`, damit Board und Handy-Widget dasselbe zeigen.
import { playedInSets, toWin } from './dartsFormat.ts'

/** live = Satzstand des laufenden Spiels (16.12.2026, aus den Klammern der Quelle), sonst null/fehlt */
export type DartMatch = {
  n: number
  home: string
  away: string
  home_score: number | null
  away_score: number | null
  live?: { home: number; away: number } | null
  /** Zustand laut Sport1 (29.12.2026); fehlt er, gilt die Zeitgrenze in sessionState */
  status?: 'plan' | 'live' | 'done'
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
  // „Final“ steckt auch in „Quarter-Final“ und „Semi-Final“
  const text = description.replace(/\b(quarter|semi)[\s-]*finals?\b/gi, '$1')
  const found = ROUNDS.filter(([re]) => re.test(text)).map(([, name]) => name)
  // zwei Runden an einem Tag (29.12.2026: 3. und 4. Runde): welche Session was spielt, steht nirgends sicher, also weglassen
  return found.length === 1 ? found[0] : null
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
  // Sport1 weiß, was läuft: nichts schätzen, auch wenn ein Spiel sehr lange dauert (29.12.2026)
  if (s.matches.length && s.matches.every((m) => m.status)) {
    const running = s.matches.findIndex((m) => m.status === 'live' && m.home_score === null)
    if (running >= 0) return { ...idle, live: true, now: running }
    const next = s.matches.findIndex((m) => m.status === 'plan')
    // Pause zwischen zwei Spielen: die Session läuft weiter, dran ist das nächste
    const paused = next > 0 && s.matches.some((m) => m.home_score !== null)
    return paused ? { ...idle, live: true, now: next } : idle
  }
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

/** läuft gerade: begonnen, laut Quelle oder Zeitgrenze noch nicht vorbei, höchstens 6 Std */
export const isLive = (day: DartDay, s: DartSession, now: Date) => sessionState(day, s, now).live
