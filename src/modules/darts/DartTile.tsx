import type { ReactNode } from 'react'
import { ScrollList } from '../../components/ScrollList'
import { dayLabel, useNow, useToday } from '../../lib/time'
import { WatchPill } from '../tv/WatchPill'
import type { TileProps } from '../types'
import {
  eventName,
  sessionState,
  nextSession,
  roundName,
  sessionLabel,
  sessionStart,
  useDarts,
  venueName,
  wallSession,
  type CurrentSession,
  type DartMatch,
} from './dartsStore'
import { Flag } from './Flag'

/** Ob Dart gerade an die Wand gehört (Abend ab 16 Uhr, Sa/So auch nachmittags) */
export function useDartShow(): boolean {
  const { days } = useDarts()
  const now = useNow(60_000)
  return !!wallSession(days, now)
}

/** Wand: Karte im Modul Sport (zeitweise, auf dem Stapel Todos/Einkauf); `top` = Umschalter, wenn auch Spiele laufen */
export function DartWallTile({ delay, top }: TileProps & { top?: ReactNode }) {
  const { days } = useDarts()
  const now = useNow(60_000)
  const current = wallSession(days, now)
  if (!current) return null
  return <DartCard current={current} now={now} delay={delay} wall top={top} />
}

/** Handy-Startseite: laufende oder nächste Session */
export function DartPhoneTile({ delay }: TileProps) {
  const { days, loaded } = useDarts()
  const now = useNow(60_000)
  const current = nextSession(days, now)
  if (!loaded) return null
  if (!current)
    return (
      <section className="hb-tile hb-dart" style={{ animationDelay: `${delay}ms` }} aria-label="Dart">
        <DartHead title="Dart" sub="Gerade kein Turnier im Spielplan" />
      </section>
    )
  return <DartCard current={current} now={now} delay={delay} />
}

function DartCard({ current, now, delay, wall, top }: { current: CurrentSession; now: Date; delay: number; wall?: boolean; top?: ReactNode }) {
  const today = useToday()
  const { flags } = useDarts()
  const { day, session } = current
  const state = sessionState(day, session, now)
  const live = state.live
  const when =
    day.day === today || live ? (session.name === 'afternoon' ? 'Heute Nachmittag' : 'Heute Abend') : `${dayLabel(day.day)} · ${sessionLabel(session)}`
  // Beginn steht einmal oben (16.12.2026, Wunsch Jonathan: nur beim ersten Spiel eine Uhrzeit sah komisch aus)
  // solange es läuft, zählt der Beginn nicht mehr (die Wand-Kachel ist schmal)
  const start = live ? null : sessionStart(session)
  // die Runde steht ab Runde 2 schon im Titel („WM · 3. Runde“)
  const round = /Runde|finale/i.test(eventName(day.title)) ? null : roundName(day.description)
  const sub = [start ? `${when} ab ${start}` : when, round, venueName(day.venue)].filter(Boolean).join(' · ')
  const nowIndex = state.now
  const canWatch = live || (day.day === today && startsSoon(session.start, now))
  return (
    <section className={`hb-tile hb-dart ${wall ? 'is-wall' : ''}`} style={{ animationDelay: `${delay}ms` }} aria-label="Dart">
      <DartHead
        title={eventName(day.title)}
        sub={
          <>
            {live ? (
              <span className="hb-dart-live">
                <span className="hb-dart-live-dot" aria-hidden="true" />
                Live
              </span>
            ) : null}
            <span className="truncate">{sub}</span>
          </>
        }
        action={
          canWatch ? (
            <WatchPill
              type="watch_live"
              payload={{ provider: 'joyn', channel: 'sport1', title: eventName(day.title), topic: 'dart' }}
              app="Joyn"
              what="Sport1"
            />
          ) : null
        }
      />
      {top}
      <ScrollList className="min-h-0 flex-1">
        <ol className="hb-dart-matches">
          {session.matches.map((m, i) => (
            <MatchRow key={`${m.n}-${m.home}`} m={m} index={i} isNow={i === nowIndex} pending={state.over.has(i)} flags={flags} />
          ))}
        </ol>
      </ScrollList>
    </section>
  )
}

/** Knopf erst ab 30 Min vor Beginn */
const startsSoon = (start: string | null, now: Date) =>
  !!start && Date.parse(start) - now.getTime() <= 30 * 60_000 && Date.parse(start) > now.getTime() - 6 * 3600_000

/** Eine Paarung. Läuft sie gerade: Akzent-Kante und Satzstand (soweit die Quelle ihn kennt), sonst Endergebnis. */
function MatchRow({
  m,
  index,
  isNow,
  pending,
  flags,
}: {
  m: DartMatch
  index: number
  isNow: boolean
  /** nach der Zeit vorbei, die Quelle hat das Ergebnis noch nicht */
  pending: boolean
  flags: Record<string, string>
}) {
  const done = m.home_score !== null && m.away_score !== null
  const homeWins = done && m.home_score! > m.away_score!
  const awayWins = done && m.away_score! > m.home_score!
  const live = isNow && m.live ? m.live : null
  const score = (side: 'home' | 'away') => (done ? m[`${side}_score`] : live ? live[side] : null)
  return (
    <li
      className={`hb-dart-match ${done ? 'is-done' : pending ? 'is-pending' : ''} ${isNow ? 'is-now' : ''}`}
      style={{ animationDelay: `${200 + index * 70}ms` }}
      aria-label={isNow ? `Läuft gerade: ${m.home} gegen ${m.away}${live ? `, ${live.home}:${live.away} Sätze` : ''}` : undefined}
    >
      <span className="hb-dart-players">
        {(['home', 'away'] as const).map((side) => {
          const wins = side === 'home' ? homeWins : awayWins
          const loses = side === 'home' ? awayWins : homeWins
          const value = score(side)
          return (
            <span key={side} className={`hb-dart-player ${wins ? 'is-winner' : ''} ${loses ? 'is-loser' : ''}`}>
              <Flag code={flags[m[side]]} />
              <span className="hb-dart-name">{m[side]}</span>
              {value !== null && <span className={`hb-dart-score ${live ? 'is-live' : ''}`}>{value}</span>}
            </span>
          )
        })}
      </span>
      {isNow && <span className="hb-dart-now">jetzt</span>}
      {pending && <span className="hb-dart-pending">Ergebnis folgt</span>}
    </li>
  )
}

function DartHead({ title, sub, action }: { title: string; sub: ReactNode; action?: ReactNode }) {
  return (
    <header className="hb-tile-head">
      <Dartboard />
      <span className="flex min-w-0 flex-1 flex-col">
        <h2 className="hb-tile-title truncate">{title}</h2>
        <span className="hb-dart-sub">{sub}</span>
      </span>
      {action}
    </header>
  )
}

/** Kleine Dartscheibe, in die beim Erscheinen einmal ein Pfeil fliegt */
function Dartboard() {
  return (
    <span className="hb-dart-board" aria-hidden="true">
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="17" className="hb-db-ring1" />
        <circle cx="20" cy="20" r="12.5" className="hb-db-ring2" />
        <circle cx="20" cy="20" r="8" className="hb-db-ring1" />
        <circle cx="20" cy="20" r="3.5" className="hb-db-bull" />
        <g className="hb-db-dart">
          <line x1="20" y1="20" x2="33" y2="7" />
          <path d="M33 7 l4 -1 l-1 4 z" />
        </g>
      </svg>
    </span>
  )
}
