import { ExternalLink, Tv } from 'lucide-react'
import type { ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { useDevice } from '../../lib/device'
import { berlinDay, berlinHHMM } from '../../lib/time'
import { Flag } from '../darts/Flag'
import { WatchPill } from '../tv/WatchPill'
import { canWatch, gameTitle, goalLines, isOver, isRunning, shortDay, teamName, winner, type Game, type SportTeam } from './logic'
import { bestProvider, costText, phoneStream, tvOrder, tvProvider } from './providers'

// Bausteine für ein Spiel: groß (Kachel oben, Fenster) und als Zeile (Listen)

export function TeamMark({ team, size }: { team: SportTeam; size: 's' | 'l' }) {
  return (
    <span className={`hb-sp-mark is-${size}`} aria-hidden="true">
      {team.flag ? <Flag code={team.flag} /> : team.logo ? <img src={team.logo} alt="" loading="lazy" /> : null}
    </span>
  )
}

export function LiveBadge() {
  return (
    <span className="hb-dart-live">
      <span className="hb-dart-live-dot" aria-hidden="true" />
      Live
    </span>
  )
}

/** „Heute ab 21:00“, „Mi 20. um 21:00“, „Beendet“ … */
export function whenText(g: Game, now: Date): string {
  if (g.status === 'off') return 'Verlegt'
  const day = berlinDay(new Date(g.start_at))
  const name = day === berlinDay(now) ? 'Heute' : shortDay(g.start_at, now)
  if (isOver(g, now)) return g.status === 'post' ? (name === 'Heute' ? 'Beendet' : name) : 'Ergebnis folgt'
  return g.time_known ? `${name} um ${berlinHHMM(g.start_at)}` : `${name}, Uhrzeit offen`
}

/** Fernseher-Knopf, ab 30 Min vor Beginn und solange das Spiel läuft; geht es nur am Handy, dort der Link zum Stream */
export function GameWatch({ g, now }: { g: Game; now: Date }) {
  const { device } = useDevice()
  if (!canWatch(g, now)) return null
  const p = tvProvider(g)
  const order = p && tvOrder(p, gameTitle(g))
  const stream = device === 'phone' ? phoneStream(g) : null
  if (stream) {
    return (
      <a className="hb-dart-watch" href={stream} target="_blank" rel="noreferrer" aria-label={`Schau ${gameTitle(g)} am Handy`}>
        <span className="hb-dart-watch-icon">
          <Icon icon={ExternalLink} size={14} />
        </span>
        <span>Am Handy</span>
      </a>
    )
  }
  if (!order) return null
  return <WatchPill key={`${g.id}-${p.id}`} type={order.type} payload={order.payload} app={order.app} what={gameTitle(g)} />
}

/** Wo es läuft: kostenlos bzw. bei euch dabei ist hervorgehoben */
export function Channel({ g, now, short }: { g: Game; now: Date; short?: boolean }) {
  if (g.status === 'off' || isOver(g, now)) return null
  const p = bestProvider(g)
  if (!p) {
    if (short) return null
    return <span className="hb-sp-channel is-none">{g.tv_known || g.watch_choice === 'none' ? 'Kein Sender bei euch' : 'Sender noch offen'}</span>
  }
  if (short) return p.cost === 'extra' ? null : <span className="hb-sp-channel">{p.name}</span>
  return (
    <span className={`hb-sp-channel ${p.cost === 'extra' ? 'is-extra' : ''}`}>
      <Icon icon={Tv} size={14} />
      <span className="truncate">
        {p.name} · {costText(p)}
      </span>
    </span>
  )
}

/** Ein Spiel groß: Wappen, Stand, Spielzeit, Tore bzw. Topscorer, Sender */
export function BigGame({ g, now, full }: { g: Game; now: Date; full?: boolean }) {
  const live = isRunning(g, now)
  const scored = g.home_score !== null && g.away_score !== null && (live || g.status === 'post')
  const win = winner(g)
  const so = g.details.shootout
  const side = (s: 'home' | 'away') => (
    <span className={`hb-sp-team ${win && win !== s ? 'is-loser' : ''}`}>
      <TeamMark team={g[s]} size="l" />
      <span className="hb-sp-team-name">{full ? g[s].name : teamName(g, g[s])}</span>
    </span>
  )
  const label = `${gameTitle(g)}${scored ? `, ${g.home_score} zu ${g.away_score}` : ''}, ${live ? (g.clock ?? 'läuft') : whenText(g, now)}`
  return (
    <div className={`hb-sp-big ${live ? 'is-live' : ''}`}>
      <div className="hb-sp-board" role="img" aria-label={label}>
        {side('home')}
        <span className="hb-sp-mid">
          {scored ? (
            <span className={`hb-sp-score ${g.sport === 'basketball' || g.sport === 'handball' ? 'is-long' : ''}`}>
              {/* neuer Stand springt kurz auf */}
              <b key={`h${g.home_score}`}>{g.home_score}</b>
              <i>:</i>
              <b key={`a${g.away_score}`}>{g.away_score}</b>
            </span>
          ) : (
            <span className="hb-sp-score is-time">{g.status === 'off' ? '–' : g.time_known ? berlinHHMM(g.start_at) : 'offen'}</span>
          )}
        </span>
        {side('away')}
      </div>
      {((live || g.status === 'post') && g.clock) || so ? (
        <span className="hb-sp-clock">
          {[live || g.status === 'post' ? g.clock : null, so ? `Elfmeter ${so.home}:${so.away}` : null].filter(Boolean).join(' · ')}
        </span>
      ) : null}
      <GameFacts g={g} />
      <Channel g={g} now={now} />
    </div>
  )
}

function GameFacts({ g }: { g: Game }) {
  const home = goalLines(g.details.goals, 'home')
  const away = goalLines(g.details.goals, 'away')
  const top = g.details.top ?? []
  if (home.length || away.length)
    return (
      <div className="hb-sp-facts" aria-label="Tore">
        <span>
          {home.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </span>
        <span>
          {away.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </span>
      </div>
    )
  if (!top.length) return null
  const of = (s: 'home' | 'away') => top.find((t) => t.side === s)
  return (
    <div className="hb-sp-facts" aria-label="Beste Werfer">
      {(['home', 'away'] as const).map((s) => (
        <span key={s}>
          {of(s) && (
            <span>
              {of(s)!.name} <b>{of(s)!.points}</b> Pkt.
            </span>
          )}
        </span>
      ))}
    </div>
  )
}

/** Ein Spiel als Zeile; antippen öffnet das Fenster */
export function GameRow({ g, now, index, comp, onOpen }: { g: Game; now: Date; index: number; comp?: boolean; onOpen: () => void }) {
  const live = isRunning(g, now)
  const scored = g.home_score !== null && g.away_score !== null && (live || g.status === 'post')
  const win = winner(g)
  const today = berlinDay(new Date(g.start_at)) === berlinDay(now)
  let note: ReactNode = null
  if (live) note = <span className="hb-dart-now">{g.clock ?? 'läuft'}</span>
  else if (g.status === 'off') note = <span className="hb-dart-pending">verlegt</span>
  else if (isOver(g, now)) note = today ? null : <span className="hb-sp-when">{shortDay(g.start_at, now)}</span>
  else
    note = (
      <span className="hb-sp-when">
        {!today && <span>{shortDay(g.start_at, now)}</span>}
        <b>{g.time_known ? berlinHHMM(g.start_at) : 'offen'}</b>
      </span>
    )
  return (
    <li style={{ animationDelay: `${200 + index * 70}ms` }} className="hb-sp-li">
      <button type="button" className={`hb-dart-match hb-sp-row ${live ? 'is-now' : ''}`} onClick={onOpen}>
        <span className="hb-dart-players">
          {comp && (
            <span className="hb-sp-comp">
              <span className="truncate">{g.comp}</span>
              <Channel g={g} now={now} short />
            </span>
          )}
          {(['home', 'away'] as const).map((s) => (
            <span key={s} className={`hb-dart-player ${win === s ? 'is-winner' : win ? 'is-loser' : ''}`}>
              <TeamMark team={g[s]} size="s" />
              <span className="hb-dart-name">{teamName(g, g[s])}</span>
              {scored && <span className={`hb-dart-score ${live ? 'is-live' : ''}`}>{g[`${s}_score`]}</span>}
            </span>
          ))}
        </span>
        {note}
      </button>
    </li>
  )
}

/** Kleiner gezeichneter Ball, hüpft beim Erscheinen einmal herein */
export function Ball({ sport }: { sport: Game['sport'] }) {
  return (
    <span className={`hb-sp-ball is-${sport}`} aria-hidden="true">
      <svg viewBox="0 0 40 40">
        {sport === 'icehockey' ? (
          <path className="hb-sp-ball-body" d="M4 15.5 V25 C4 29.5, 11 32.5, 20 32.5 S36 29.5, 36 25 V15.5" />
        ) : (
          <circle cx="20" cy="20" r="16" className="hb-sp-ball-body" />
        )}
        {sport === 'icehockey' ? (
          <ellipse cx="20" cy="15.5" rx="16" ry="7.5" className="hb-sp-ball-body" />
        ) : sport === 'handball' ? (
          <path
            className="hb-sp-ball-line"
            d="M20 20 V4 M20 20 L33.5 28.5 M20 20 L6.5 28.5 M27.5 6 C27.5 12, 29.5 15.5, 35.5 17.5 M29.5 32.5 C24.5 29.5, 20.5 30, 16 35.5 M4.5 23.5 C10 20.5, 12.5 16.5, 11 7"
          />
        ) : sport === 'basketball' ? (
          <path className="hb-sp-ball-line" d="M4 20 H36 M20 4 V36 M8.5 9 C15 15, 15 25, 8.5 31 M31.5 9 C25 15, 25 25, 31.5 31" />
        ) : (
          <>
            <path className="hb-sp-ball-patch" d="M20 13.2 L26.5 17.9 L24 25.5 H16 L13.5 17.9 Z" />
            <path className="hb-sp-ball-line" d="M20 13.2 V5 M26.5 17.9 L34 14.5 M24 25.5 L29 32 M16 25.5 L11 32 M13.5 17.9 L6 14.5" />
          </>
        )}
      </svg>
    </span>
  )
}
