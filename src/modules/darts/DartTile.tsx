import type { ReactNode } from 'react'
import { ScrollList } from '../../components/ScrollList'
import { dayLabel, useNow, useToday } from '../../lib/time'
import type { TileProps } from '../types'
import {
  eventName,
  isLive,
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

/** Ob die Dart-Kachel an der Wand gerade vorn im Stapel liegt (Abend ab 16 Uhr, Sa/So auch nachmittags) */
export function useDartShow(): boolean {
  const { days } = useDarts()
  const now = useNow(60_000)
  return !!wallSession(days, now)
}

/** Wand: zeitweise Kachel auf dem Stapel Todos/Einkauf */
export function DartWallTile({ delay }: TileProps) {
  const { days } = useDarts()
  const now = useNow(60_000)
  const current = wallSession(days, now)
  if (!current) return null
  return <DartCard current={current} now={now} delay={delay} wall />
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

function DartCard({ current, now, delay, wall }: { current: CurrentSession; now: Date; delay: number; wall?: boolean }) {
  const today = useToday()
  const { day, session } = current
  const live = isLive(session, now)
  const start = sessionStart(session)
  const when = day.day === today ? (session.name === 'afternoon' ? 'Heute Nachmittag' : 'Heute Abend') : `${dayLabel(day.day)} · ${sessionLabel(session)}`
  const meta = [roundName(day.description), venueName(day.venue)].filter(Boolean).join(' · ')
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
            <span>
              {when}
              {start ? ` · ab ${start}` : ''}
            </span>
          </>
        }
      />
      {meta && <p className="hb-dart-meta">{meta}</p>}
      <ScrollList className="min-h-0 flex-1">
        <ol className="hb-dart-matches">
          {session.matches.map((m, i) => (
            <MatchRow key={`${m.n}-${m.home}`} m={m} index={i} />
          ))}
        </ol>
      </ScrollList>
    </section>
  )
}

function MatchRow({ m, index }: { m: DartMatch; index: number }) {
  const done = m.home_score !== null && m.away_score !== null
  const homeWins = done && m.home_score! > m.away_score!
  const awayWins = done && m.away_score! > m.home_score!
  return (
    <li className={`hb-dart-match ${done ? 'is-done' : ''}`} style={{ animationDelay: `${200 + index * 70}ms` }}>
      <span className="hb-dart-n">{m.n}</span>
      <span className="hb-dart-players">
        <span className={`hb-dart-player ${homeWins ? 'is-winner' : ''} ${awayWins ? 'is-loser' : ''}`}>
          <span className="truncate">{m.home}</span>
          {done && <span className="hb-dart-score">{m.home_score}</span>}
        </span>
        <span className={`hb-dart-player ${awayWins ? 'is-winner' : ''} ${homeWins ? 'is-loser' : ''}`}>
          <span className="truncate">{m.away}</span>
          {done && <span className="hb-dart-score">{m.away_score}</span>}
        </span>
      </span>
    </li>
  )
}

function DartHead({ title, sub }: { title: string; sub: ReactNode }) {
  return (
    <header className="hb-tile-head">
      <Dartboard />
      <span className="flex min-w-0 flex-1 flex-col">
        <h2 className="hb-tile-title truncate">{title}</h2>
        <span className="hb-dart-sub">{sub}</span>
      </span>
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
