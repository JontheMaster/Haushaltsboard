import { Check, Tv } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { ScrollList } from '../../components/ScrollList'
import { dayLabel, useNow, useToday } from '../../lib/time'
import { sendTv, usePlaystationSince, useTvCommand } from '../tv/Playstation'
import type { TileProps } from '../types'
import { useEnabledModules } from '../useModules'
import {
  eventName,
  isLive,
  matchTimes,
  nextSession,
  roundName,
  sessionLabel,
  useDarts,
  venueName,
  wallSession,
  type CurrentSession,
  type DartMatch,
} from './dartsStore'
import { Flag } from './Flag'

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
  const { flags } = useDarts()
  const { day, session } = current
  const live = isLive(session, now)
  const when = day.day === today ? (session.name === 'afternoon' ? 'Heute Nachmittag' : 'Heute Abend') : `${dayLabel(day.day)} · ${sessionLabel(session)}`
  const sub = [when, roundName(day.description), venueName(day.venue)].filter(Boolean).join(' · ')
  const times = matchTimes(session, day.description)
  // das Spiel, das gerade läuft: erstes ohne Ergebnis
  const nowIndex = live ? session.matches.findIndex((m) => m.home_score === null) : -1
  const canWatch = day.day === today && (live || startsSoon(session.start, now))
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
        action={canWatch ? <WatchPill title={eventName(day.title)} /> : null}
      />
      <ScrollList className="min-h-0 flex-1">
        <ol className="hb-dart-matches">
          {session.matches.map((m, i) => (
            <MatchRow key={`${m.n}-${m.home}`} m={m} index={i} time={times[i]} isNow={i === nowIndex} flags={flags} />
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
 * „Schauen“ oben rechts in der Kachel (15.12.2026, Wunsch Jonathan: wenig Platz, schick): Fernseher an, Joyn mit dem
 * Sport1-Livestream (Befehl watch_live). Der Launcher meldet sich erst, wenn der Stream läuft (ca. 37 s), darum zählt die Pille mit.
 * Läuft die PS4, holt sie sich per HDMI-CEC den Bildschirm zurück: dann ein Hinweis statt des Befehls.
 */
function WatchPill({ title }: { title: string }) {
  const enabled = useEnabledModules()
  const psSince = usePlaystationSince()
  const [id, setId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [psWarn, setPsWarn] = useState(false)
  const cmd = useTvCommand(id)
  const ok = cmd?.status === 'ok'
  const bad = failed || cmd?.status === 'error' || cmd?.status === 'expired' || cmd?.status === 'timeout'
  const done = ok || bad
  // Rückmeldung 10 s stehen lassen, dann wieder der Knopf
  useEffect(() => {
    if (!done && !psWarn) return
    const t = setTimeout(() => {
      setId(null)
      setFailed(false)
      setPsWarn(false)
    }, 10_000)
    return () => clearTimeout(t)
  }, [done, psWarn])
  if (!enabled?.has('fernseher')) return null
  const busy = !!cmd && !done
  const label = psWarn ? 'Erst PS aus' : ok ? 'Läuft' : bad ? 'Klappt nicht' : cmd?.status === 'delivered' ? `${cmd.waitedS ?? 0} s` : cmd ? 'Weckt …' : null
  const hint = psWarn
    ? 'Die PlayStation ist an und holt sich den Fernseher zurück.'
    : bad
      ? cmd?.status === 'error'
        ? `Fernseher: ${cmd.error ?? 'Fehler'}`
        : 'Keine Rückmeldung vom Fernseher.'
      : cmd?.status === 'delivered'
        ? 'Joyn startet, dauert bis zu einer Minute.'
        : undefined
  return (
    <button
      type="button"
      className={`hb-dart-watch ${label ? '' : 'is-idle'} ${busy ? 'is-busy' : ''} ${ok ? 'is-ok' : ''} ${bad || psWarn ? 'is-bad' : ''}`}
      title={hint}
      aria-label={hint ? `${label}. ${hint}` : (label ?? 'Schau Sport1 auf dem Fernseher')}
      disabled={busy}
      onClick={async () => {
        if (busy) return
        if (psSince && !psWarn) return setPsWarn(true)
        setPsWarn(false)
        setFailed(false)
        const next = await sendTv('watch_live', { provider: 'joyn', channel: 'sport1', title })
        if (next) setId(next)
        else setFailed(true)
      }}
    >
      <span className="hb-dart-watch-icon">
        <Icon icon={ok ? Check : Tv} size={label ? 15 : 18} />
      </span>
      {label && <span>{label}</span>}
    </button>
  )
}

function MatchRow({
  m,
  index,
  time,
  isNow,
  flags,
}: {
  m: DartMatch
  index: number
  time?: { at: string; estimated: boolean }
  isNow: boolean
  flags: Record<string, string>
}) {
  const done = m.home_score !== null && m.away_score !== null
  const homeWins = done && m.home_score! > m.away_score!
  const awayWins = done && m.away_score! > m.home_score!
  return (
    <li className={`hb-dart-match ${done ? 'is-done' : ''} ${isNow ? 'is-now' : ''}`} style={{ animationDelay: `${200 + index * 70}ms` }}>
      <span className="hb-dart-time">
        {isNow ? <span className="hb-dart-time-now">jetzt</span> : time?.estimated ? <span className="hb-dart-time-ca">ca.</span> : null}
        <span>{time?.at ?? m.n}</span>
      </span>
      <span className="hb-dart-players">
        <span className={`hb-dart-player ${homeWins ? 'is-winner' : ''} ${awayWins ? 'is-loser' : ''}`}>
          <Flag code={flags[m.home]} />
          <span className="hb-dart-name">{m.home}</span>
          {done && <span className="hb-dart-score">{m.home_score}</span>}
        </span>
        <span className={`hb-dart-player ${awayWins ? 'is-winner' : ''} ${homeWins ? 'is-loser' : ''}`}>
          <Flag code={flags[m.away]} />
          <span className="hb-dart-name">{m.away}</span>
          {done && <span className="hb-dart-score">{m.away_score}</span>}
        </span>
      </span>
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
