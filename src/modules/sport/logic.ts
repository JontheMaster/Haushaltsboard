import { FOLLOW_KEYS, type FollowKey, type Goal, type SportGame, type SportTeam } from '../../../supabase/functions/_shared/sport.ts'
import { addDays, berlinDay, dayLabel } from '../../lib/time'

// Sport (27.12.2026): welche Spiele wann dastehen und in welcher Reihenfolge. Reine Rechnung (logic.test.ts).

export type { FollowKey, Goal, SportTeam }
export type Game = SportGame & {
  broadcasts: string[]
  tv_known: boolean
  stream_url: string | null
  /** am Handy gewählter Anbieter, „none“ = läuft nicht bei uns, null = automatisch */
  watch_choice: string | null
  ended_at: string | null
}

const MIN = 60_000
/** Wand: so lange vor dem ersten und nach dem letzten Spiel */
export const WALL_BEFORE_MIN = 120
export const WALL_AFTER_MIN = 90
/** Fernseher-Knopf ab so viel vor Beginn */
const WATCH_BEFORE_MIN = 30
/** Fällt die Quelle mitten im Spiel aus, gilt es danach nicht mehr als laufend */
const MAX_GAME_MIN = 5 * 60

/** Vorrang, wenn mehrere zugleich laufen: Deutschland und Bayern zuerst */
const priority = (g: Game) => Math.min(...g.follows.map((f) => FOLLOW_KEYS.indexOf(f)), 99)
const minutesTo = (g: Game, now: Date) => (Date.parse(g.start_at) - now.getTime()) / MIN

export const isRunning = (g: Game, now: Date) => g.status === 'in' && minutesTo(g, now) > -MAX_GAME_MIN
export const isOver = (g: Game, now: Date) => g.status === 'post' || (g.status !== 'off' && minutesTo(g, now) <= -MAX_GAME_MIN)
export const canWatch = (g: Game, now: Date) =>
  isRunning(g, now) || (g.status === 'pre' && g.time_known && minutesTo(g, now) <= WATCH_BEFORE_MIN && !isOver(g, now))

export const followed = (games: Game[], follow: string[]) => games.filter((g) => g.follows.some((f) => follow.includes(f)))

/** laufende zuerst (Vorrang), dann was kommt (Uhrzeit), dann Ergebnisse (neueste zuerst), Verlegtes am Ende */
export function sortGames(games: Game[], now: Date): Game[] {
  const group = (g: Game) => (isRunning(g, now) ? 0 : g.status === 'off' ? 3 : isOver(g, now) ? 2 : 1)
  return [...games].sort((a, b) => {
    const d = group(a) - group(b)
    if (d) return d
    const time = Date.parse(a.start_at) - Date.parse(b.start_at)
    if (group(a) === 0) return priority(a) - priority(b) || time
    return (group(a) === 2 ? -time : time) || priority(a) - priority(b)
  })
}

/** Spiele des Tages, dazu ein Abendspiel, das über Mitternacht läuft */
export const dayGames = (games: Game[], now: Date) =>
  sortGames(
    games.filter((g) => berlinDay(new Date(g.start_at)) === berlinDay(now) || isRunning(g, now)),
    now,
  )

/** Gehört das Spiel gerade an die Wand? 2 Std vorher bis 1½ Std nach dem Ende */
function inWindow(g: Game, now: Date): boolean {
  if (g.status === 'off' || !g.time_known) return false
  if (isRunning(g, now)) return true
  if (g.status === 'post') return !!g.ended_at && now.getTime() - Date.parse(g.ended_at) < WALL_AFTER_MIN * MIN
  return minutesTo(g, now) <= WALL_BEFORE_MIN && !isOver(g, now)
}

/** Wand: ist eins dran, stehen alle Spiele des Tages da; sonst keins */
export function wallGames(games: Game[], now: Date): Game[] {
  const active = games.filter((g) => inWindow(g, now))
  if (!active.length) return []
  return sortGames([...new Set([...active, ...dayGames(games, now)])], now)
}

/** nach heute: von jedem Team (bzw. jeder Gruppe) das nächste Spiel, sonst füllt die ProA mit ihren vielen Spielen alles */
export function nextGames(games: Game[], follow: string[], now: Date): Game[] {
  const coming = sortGames(
    games.filter((g) => g.status === 'pre' && berlinDay(new Date(g.start_at)) > berlinDay(now)),
    now,
  )
  const firsts = follow.flatMap((key) => coming.find((g) => (g.follows as string[]).includes(key)) ?? [])
  return sortGames([...new Set(firsts)], now)
}

/** die letzten Ergebnisse vor heute */
export const lastGames = (games: Game[], now: Date, n: number) =>
  sortGames(
    games.filter((g) => g.status === 'post' && berlinDay(new Date(g.start_at)) < berlinDay(now)),
    now,
  ).slice(0, n)

/** „Mi 20.“, ab einer Woche Abstand mit Monat: „Mi 20.1.“ */
export function shortDay(iso: string, now: Date): string {
  const day = berlinDay(new Date(iso))
  const today = berlinDay(now)
  return day < addDays(today, 7) && day > addDays(today, -7) ? dayLabel(day) : `${dayLabel(day)}${Number(day.slice(5, 7))}.`
}

/** ProA: die Vereinsnamen mit Sponsor sind für die Kachel zu lang, dort steht die Stadt */
const PROA_CITY: Record<string, string> = {
  '421': 'Gießen',
  '425': 'Bayreuth',
  '432': 'Tübingen',
  '435': 'Artland',
  '436': 'Bochum',
  '439': 'Bremerhaven',
  '444': 'Essen',
  '446': 'Crailsheim',
  '447': 'Nürnberg',
  '475': 'Paderborn',
  '477': 'Göttingen',
  '488': 'Heidelberg',
  '527': 'Kirchheim',
  '537': 'Ulm',
  '556': 'Köln',
  '557': 'Karlsruhe',
  '569': 'Koblenz',
  '570': 'Börde',
}
export const teamName = (g: Pick<Game, 'source'>, t: SportTeam) => (g.source === 'proa' ? (PROA_CITY[t.id] ?? t.name) : t.name)
export const gameTitle = (g: Game) => `${teamName(g, g.home)} – ${teamName(g, g.away)}`

/** wer gewonnen hat (nach Elfmeterschießen zählt das), sonst null */
export function winner(g: Game): 'home' | 'away' | null {
  if (g.status !== 'post' || g.home_score === null || g.away_score === null) return null
  const s = g.details.shootout
  const d = g.home_score - g.away_score || (s ? s.home - s.away : 0)
  return d > 0 ? 'home' : d < 0 ? 'away' : null
}

/** Tore einer Seite, pro Person zusammengefasst: „Kane 23', 67' (E)“ */
export function goalLines(goals: Goal[] | undefined, side: 'home' | 'away'): string[] {
  const by = new Map<string, string[]>()
  for (const g of goals ?? [])
    if (g.side === side) by.set(g.player, [...(by.get(g.player) ?? []), `${g.minute}${g.pen ? '\u00a0(E)' : ''}${g.own ? '\u00a0(ET)' : ''}`])
  return [...by].map(([player, minutes]) => `${player} ${minutes.join(', ')}`)
}
