import { useEffect, useState, type ReactNode } from 'react'
import { ScrollList } from '../../components/ScrollList'
import { useNow } from '../../lib/time'
import { DartPhoneTile, DartWallTile, useDartShow } from '../darts/DartTile'
import { isLive, useDarts, wallSession } from '../darts/dartsStore'
import type { TileProps } from '../types'
import { useEnabledModules } from '../useModules'
import { GameSheet } from './GameSheet'
import { Ball, BigGame, GameRow, GameWatch, LiveBadge, whenText } from './GameView'
import { dayGames, isRunning, lastGames, nextGames, wallGames, type Game } from './logic'
import { useSport } from './sportStore'

// Sport (Wunsch Jonathan 27.12.2026): Dart wie bisher, dazu die Spiele eurer Teams. An der Wand zeitweise vorn auf dem
// Stapel Todos/Einkauf, am Handy als Kacheln.

/** Dart lässt sich in den Einstellungen von Sport einzeln ausschalten (Zeile „dart“ in modules) */
const useDartOn = () => useEnabledModules()?.has('dart') ?? false

export function useSportShow(): boolean {
  const { games } = useSport()
  const now = useNow(60_000)
  const dart = useDartShow()
  const dartOn = useDartOn()
  return (dart && dartOn) || wallGames(games, now).length > 0
}

type View = 'spiele' | 'dart'
/** Handwahl an der Wand gilt so lange, dann wieder das, was gerade läuft */
const PICK_MS = 2 * 60_000
/** Handy: so viele kommende Spiele stehen gleich da, der Rest nach dem Antippen */
const NEXT_SHOWN = 4

export function SportWallTile(props: TileProps) {
  const { games } = useSport()
  const { days } = useDarts()
  const now = useNow(30_000)
  const session = wallSession(days, now)
  const dartOn = useDartOn()
  const dart = dartOn ? session : null
  const shown = wallGames(games, now)
  const [pick, setPick] = useState<View | null>(null)
  useEffect(() => {
    if (!pick) return
    const t = setTimeout(() => setPick(null), PICK_MS)
    return () => clearTimeout(t)
  }, [pick])
  if (!shown.length) return dart ? <DartWallTile {...props} /> : null
  if (!dart) return <GamesCard games={shown} now={now} delay={props.delay} wall />
  // beides: ein laufendes Spiel geht vor, sonst laufendes Dart
  const auto: View = shown.some((g) => isRunning(g, now)) || !isLive(dart.day, dart.session, now) ? 'spiele' : 'dart'
  const view = pick ?? auto
  const top = (
    <div className="hb-seg is-small hb-sp-seg" role="group" aria-label="Was zeigen?">
      {(['spiele', 'dart'] as const).map((v) => (
        <button key={v} type="button" className={view === v ? 'is-on' : ''} aria-pressed={view === v} onClick={() => setPick(v)}>
          {v === 'spiele' ? 'Spiele' : 'Dart'}
        </button>
      ))}
    </div>
  )
  return view === 'dart' ? <DartWallTile {...props} top={top} /> : <GamesCard games={shown} now={now} delay={props.delay} wall top={top} />
}

/** Handy: heute groß, darunter die nächsten Spiele und die letzten Ergebnisse */
export function SportPhoneTile({ delay }: TileProps) {
  const { games, follow, loaded } = useSport()
  const now = useNow(30_000)
  if (!loaded) return null
  return <GamesCard games={dayGames(games, now)} next={nextGames(games, follow, now)} last={lastGames(games, now, 2)} now={now} delay={delay} />
}

/** Handy: Dart wie bisher, weg, wenn Dart ausgeschaltet ist */
export function SportDartTile(props: TileProps) {
  return useDartOn() ? <DartPhoneTile {...props} /> : null
}

function GamesCard({
  games,
  next = [],
  last = [],
  now,
  delay,
  wall,
  top,
}: {
  games: Game[]
  next?: Game[]
  last?: Game[]
  now: Date
  delay: number
  wall?: boolean
  top?: ReactNode
}) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [allNext, setAllNext] = useState(false)
  const open = [...games, ...next, ...last].find((g) => g.id === openId)
  const first = games[0]
  const rest = games.slice(1)
  const row = (g: Game, i: number) => (
    <GameRow key={g.id} g={g} now={now} index={i} comp={!wall || g.comp !== first?.comp || !isRunning(g, now)} onOpen={() => setOpenId(g.id)} />
  )
  const live = !!first && isRunning(first, now)
  const sub = first
    ? [live ? null : whenText(first, now), first.round ?? (first.sport === 'basketball' ? 'Basketball' : null)].filter(Boolean).join(' · ')
    : null
  return (
    <section className={`hb-tile hb-dart hb-sport ${wall ? 'is-wall' : ''}`} style={{ animationDelay: `${delay}ms` }} aria-label="Sport">
      <header className="hb-tile-head">
        <Ball sport={(first ?? next[0] ?? last[0])?.sport ?? 'football'} />
        <span className="flex min-w-0 flex-1 flex-col">
          <h2 className="hb-tile-title truncate">{first ? first.comp.replace(/^(Basketball|Fußball)-/, '') : 'Sport'}</h2>
          <span className="hb-dart-sub">
            {live && <LiveBadge />}
            <span className="truncate">{first ? sub : 'Heute kein Spiel'}</span>
          </span>
        </span>
        {first && <GameWatch g={first} now={now} />}
      </header>
      {top}
      {first && (
        <button type="button" className="hb-sp-open" onClick={() => setOpenId(first.id)}>
          <BigGame g={first} now={now} />
        </button>
      )}
      {wall ? (
        rest.length > 0 && (
          <ScrollList className="min-h-0 flex-1">
            <ol className="hb-dart-matches">{rest.map(row)}</ol>
          </ScrollList>
        )
      ) : (
        <>
          {rest.length > 0 && <ol className="hb-dart-matches">{rest.map(row)}</ol>}
          {next.length > 0 && (
            <div>
              <h3 className="hb-sp-head">Als Nächstes</h3>
              <ol className="hb-dart-matches">{(allNext ? next : next.slice(0, NEXT_SHOWN)).map(row)}</ol>
              {next.length > NEXT_SHOWN && (
                <button type="button" className="hb-sp-link" onClick={() => setAllNext(!allNext)}>
                  {allNext ? 'Weniger zeigen' : `Zeig ${next.length - NEXT_SHOWN} weitere`}
                </button>
              )}
            </div>
          )}
          {last.length > 0 && (
            <div>
              <h3 className="hb-sp-head">Zuletzt</h3>
              <ol className="hb-dart-matches">{last.map(row)}</ol>
            </div>
          )}
        </>
      )}
      {open && <GameSheet g={open} now={now} onClose={() => setOpenId(null)} />}
    </section>
  )
}
