import { Tv } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { ScrollList } from '../../components/ScrollList'
import { dayLabel, useNow, useToday } from '../../lib/time'
import { sendTv, usePlaystationSince, useTvCommand } from '../tv/Playstation'
import type { TileProps } from '../types'
import { useEnabledModules } from '../useModules'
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
      {day.day === today && (live || startsSoon(session.start, now)) && <WatchButton title={`${eventName(day.title)}`} wall={wall} />}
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

/** Knopf erst ab 30 Min vor Beginn */
const startsSoon = (start: string | null, now: Date) =>
  !!start && Date.parse(start) - now.getTime() <= 30 * 60_000 && Date.parse(start) > now.getTime() - 6 * 3600_000

/**
 * „Jetzt schauen“: Fernseher an, Joyn mit dem Sport1-Livestream (Befehl watch_live an den Fernseh-Launcher).
 * Der Launcher meldet sich erst, wenn der Stream läuft (bei geschlossenem Joyn ca. 37 s), darum zählt der Knopf mit.
 * Läuft die PS4, holt sie sich per HDMI-CEC den Bildschirm zurück: dann vorher ein Hinweis.
 */
function WatchButton({ title, wall }: { title: string; wall?: boolean }) {
  const enabled = useEnabledModules()
  const psSince = usePlaystationSince()
  const [id, setId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const cmd = useTvCommand(id)
  const done = cmd?.status === 'ok' || cmd?.status === 'error' || cmd?.status === 'expired' || cmd?.status === 'timeout' || failed
  // Rückmeldung 10 s stehen lassen, dann wieder der Knopf
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => {
      setId(null)
      setFailed(false)
    }, 10_000)
    return () => clearTimeout(t)
  }, [done])
  if (!enabled?.has('fernseher')) return null
  const label = failed
    ? 'Hat nicht geklappt'
    : !cmd
      ? 'Jetzt schauen'
      : cmd.status === 'ok'
        ? 'Läuft auf dem Fernseher'
        : cmd.status === 'error'
          ? `Fernseher: ${cmd.error ?? 'Fehler'}`
          : cmd.status === 'expired'
            ? 'Fernseher antwortet nicht'
            : cmd.status === 'timeout'
              ? 'Keine Rückmeldung vom Fernseher'
              : cmd.status === 'delivered'
                ? `Sport1 startet … ${cmd.waitedS ?? 0} s`
                : 'Fernseher wird geweckt …'
  return (
    <div className="flex shrink-0 flex-col gap-1">
      <Button
        variant={cmd || failed ? 'ghost' : 'primary'}
        size={wall ? 'lg' : 'md'}
        className="hb-dart-watch"
        icon={<Icon icon={Tv} size={20} />}
        disabled={!!cmd && !done}
        onClick={async () => {
          if (cmd && !done) return
          setFailed(false)
          const next = await sendTv('watch_live', { provider: 'joyn', channel: 'sport1', title })
          if (next) setId(next)
          else setFailed(true)
        }}
      >
        {label}
      </Button>
      {cmd?.status === 'delivered' && <span className="hb-dart-watch-note">Startet Joyn erst, dauert bis zu einer Minute.</span>}
      {psSince && !cmd && <span className="hb-dart-watch-note">Die PlayStation ist an und holt sich den Fernseher zurück. Schalte sie vorher aus.</span>}
    </div>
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
