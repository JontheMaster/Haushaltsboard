// Sport im Handy-Widget (27.12.2026): die Spiele von heute als kurze Zeilen, laufende zuerst, dann was kommt, dann Ergebnisse.
// Reine Rechnung (Tests: src/modules/sport/widgetSport.test.ts), genutzt von der Function `widget`.
import { currentMatch, eventName, sessionState, settleByLive, type DartDay } from './dartsLogic.ts'
import { FOLLOW_KEYS, teamName, type FollowKey } from './sportNames.ts'

export type WidgetGame = {
  kind: 'football' | 'basketball' | 'handball' | 'icehockey' | 'darts'
  state: 'live' | 'next' | 'done'
  startIso: string
  /** Beginn „18:30“ */
  time: string
  /** „Nürnberg – Heidelberg“ */
  title: string
  /** „57:58“; null, solange es keinen Stand gibt */
  score: string | null
  /** „ProA“, „WM · 3. Runde“ */
  comp: string
  /** eure Mannschaft (Farben im gezeichneten Widget); null bei Dart und fremden Spielen */
  team: 'de' | 'bayern' | 'nuernberg' | 'bayreuth' | null
  /** Ergebnis bzw. Zwischenstand aus Sicht eurer Mannschaft */
  result: 'won' | 'lost' | 'draw' | null
}

const TEAMS: Partial<Record<FollowKey, { team: NonNullable<WidgetGame['team']>; name: RegExp }>> = {
  'fb-de': { team: 'de', name: /^deutschland/i },
  'hb-de': { team: 'de', name: /^deutschland/i },
  'eh-de': { team: 'de', name: /^deutschland/i },
  'bb-de': { team: 'de', name: /^deutschland/i },
  'fb-bayern': { team: 'bayern', name: /bayern/i },
  'bb-nuernberg': { team: 'nuernberg', name: /nürnberg/i },
  'bb-bayreuth': { team: 'bayreuth', name: /bayreuth/i },
}

/** Für wen seid ihr, und wie steht es für die Mannschaft? */
function ourSide(g: Row, follow: string[]): Pick<WidgetGame, 'team' | 'result'> {
  const key = FOLLOW_KEYS.find((k) => TEAMS[k] && follow.includes(k) && g.follows.includes(k))
  const ours = key && TEAMS[key]
  if (!ours) return { team: null, result: null }
  const home = ours.name.test(teamName(g, g.home))
  if (g.status === 'pre' || g.home_score === null || g.away_score === null) return { team: ours.team, result: null }
  const lead = (g.home_score - g.away_score) * (home ? 1 : -1)
  return { team: ours.team, result: lead > 0 ? 'won' : lead < 0 ? 'lost' : 'draw' }
}

/** Spalten aus sport_games, die hier gebraucht werden */
type Row = {
  source: string
  sport: 'football' | 'basketball' | 'handball' | 'icehockey'
  comp: string
  home: { id: string; name: string }
  away: { id: string; name: string }
  home_score: number | null
  away_score: number | null
  status: 'pre' | 'in' | 'post' | 'off'
  start_at: string
  time_known: boolean
  follows: FollowKey[]
}

const HOUR = 3600_000
/** Fällt die Quelle mitten im Spiel aus, gilt es danach nicht mehr als laufend (wie am Board) */
const MAX_GAME = 5 * HOUR

const parts = (d: Date) => {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d)
  const v = (type: string) => p.find((x) => x.type === type)!.value
  return { day: `${v('year')}-${v('month')}-${v('day')}`, time: `${v('hour')}:${v('minute')}` }
}

/** Nachname; „van Barneveld“ und „de Decker“ bleiben zusammen */
export const lastName = (name: string) => name.match(/\s((?:(?:van|von|de|den|der)\s+)*\S+)$/i)?.[1] ?? name

export function widgetGames(games: Row[], follow: string[], darts: DartDay[], now: Date): WidgetGame[] {
  const today = parts(now).day
  const out: (WidgetGame & { rank: number })[] = []

  for (const g of games) {
    if (g.status === 'off' || !g.time_known || !g.follows.some((f: string) => follow.includes(f))) continue
    const start = new Date(g.start_at)
    const old = now.getTime() - start.getTime() > MAX_GAME
    const live = g.status === 'in' && !old
    // ein Abendspiel darf über Mitternacht laufen; eins, das hängen blieb, steht nicht mehr da
    if (!live && (parts(start).day !== today || (old && g.status !== 'post'))) continue
    out.push({
      kind: g.sport,
      state: live ? 'live' : g.status === 'post' ? 'done' : 'next',
      startIso: g.start_at,
      time: parts(start).time,
      title: `${teamName(g, g.home)} – ${teamName(g, g.away)}`,
      score: g.status === 'pre' || g.home_score === null || g.away_score === null ? null : `${g.home_score}:${g.away_score}`,
      comp: g.comp,
      ...ourSide(g, follow),
      rank: Math.min(...g.follows.map((f) => FOLLOW_KEYS.indexOf(f)), 98),
    })
  }

  for (const raw of darts) {
    const day = settleByLive(raw)
    for (const s of day.sessions) {
      if (!s.start || !s.matches.length) continue
      const st = sessionState(day, s, now)
      const start = new Date(s.start)
      const coming = start.getTime() > now.getTime() && parts(start).day === today && currentMatch(s) >= 0
      if (!st.live && !coming) continue
      const m = st.live ? s.matches[st.now] : null
      out.push({
        kind: 'darts',
        state: st.live ? 'live' : 'next',
        startIso: s.start,
        time: parts(start).time,
        title: m ? `${lastName(m.home)} – ${lastName(m.away)}` : `Dart-${eventName(day.title).replace(' · ', ', ')}`,
        score: m?.live ? `${m.live.home}:${m.live.away}` : null,
        comp: eventName(day.title),
        team: null,
        result: null,
        rank: 99,
      })
    }
  }

  const order = { live: 0, next: 1, done: 2 }
  return out
    .sort((a, b) => {
      const time = Date.parse(a.startIso) - Date.parse(b.startIso)
      return order[a.state] - order[b.state] || (a.state === 'live' ? a.rank - b.rank || time : (a.state === 'done' ? -time : time) || a.rank - b.rank)
    })
    .slice(0, 5)
    .map(({ rank: _rank, ...g }) => g)
}
