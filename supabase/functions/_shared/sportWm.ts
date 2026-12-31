// Handball- und Eishockey-WM der Männer, nur die deutschen Spiele (Wunsch Jonathan 31.12.2026). Reine Rechnung, genutzt von der
// Function `sport` und den Tests.
//   Spielplan: Wikipedia (trägt Hauptrunde, K.-o.-Spiele und Ergebnisse nach); solange dort nichts steht, gilt `plan`
//   Am Spieltag: Sport1 (sport1.de/live/handball bzw. /eishockey zeigt nur heute, mit laufendem Stand)
import { berlinToIso, nationByName, type SportGame } from './sport.ts'

export type WmEvent = {
  key: string
  sport: 'handball' | 'icehockey'
  follow: 'hb-de' | 'eh-de'
  comp: string
  /** erster und letzter Turniertag (Berlin) */
  from: string
  to: string
  /** Seite in der deutschen Wikipedia */
  wiki: string
  sport1: string
  broadcasts: string[]
  /** gemeldete deutsche Spiele: Tag, Uhrzeit, Heim, Gast */
  plan: [string, string, string, string][]
}

/** Neue Turniere (EM 2028, WM 2028 …) hier ergänzen; alte dürfen stehen bleiben */
export const WM_EVENTS: WmEvent[] = [
  {
    key: 'handball-wm-2027',
    sport: 'handball',
    follow: 'hb-de',
    comp: 'Handball-WM',
    from: '2027-01-13',
    to: '2027-01-31',
    wiki: 'Handball-Weltmeisterschaft_der_Männer_2027',
    sport1: 'https://www.sport1.de/live/handball',
    broadcasts: ['prosieben'],
    plan: [
      ['2027-01-13', '20:30', 'Deutschland', 'Tunesien'],
      ['2027-01-15', '20:30', 'Uruguay', 'Deutschland'],
      ['2027-01-17', '20:30', 'Deutschland', 'Serbien'],
    ],
  },
  {
    key: 'eishockey-wm-2027',
    sport: 'icehockey',
    follow: 'eh-de',
    comp: 'Eishockey-WM',
    from: '2027-05-13',
    to: '2027-05-30',
    wiki: 'Eishockey-Weltmeisterschaft_der_Herren_2027',
    sport1: 'https://www.sport1.de/live/eishockey',
    broadcasts: ['prosieben'],
    plan: [
      ['2027-05-13', '20:20', 'Schweiz', 'Deutschland'],
      ['2027-05-15', '20:20', 'Österreich', 'Deutschland'],
      ['2027-05-16', '20:20', 'Deutschland', 'Ukraine'],
      ['2027-05-19', '16:20', 'Deutschland', 'Finnland'],
      ['2027-05-20', '20:20', 'Deutschland', 'Slowenien'],
      ['2027-05-22', '16:20', 'Lettland', 'Deutschland'],
      ['2027-05-25', '20:20', 'Deutschland', 'Schweden'],
    ],
  },
]

const GERMANY = 'Deutschland'

function wmGame(e: WmEvent, day: string, time: string | null, home: string, away: string, round: string | null): SportGame {
  return {
    // Deutschland spielt höchstens einmal am Tag
    id: `wm:${e.key}:${day}`,
    source: 'wm',
    league: e.key,
    sport: e.sport,
    comp: e.comp,
    round,
    start_at: berlinToIso(day, time ?? '12:00'),
    time_known: !!time,
    follows: [e.follow],
    home: nationByName(home),
    away: nationByName(away),
    home_score: null,
    away_score: null,
    status: 'pre',
    clock: null,
    details: {},
  }
}

export const plannedGames = (e: WmEvent): SportGame[] => e.plan.map(([day, time, home, away]) => wmGame(e, day, time, home, away, 'Vorrunde'))

// ── Wikipedia ─────────────────────────────────────────────────────────────────────────────────────
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']
const ROUNDS: [RegExp, string][] = [
  [/^(vorrunde|gruppenphase)/i, 'Vorrunde'],
  [/^(hauptrunde|zwischenrunde)/i, 'Hauptrunde'],
  [/^achtelfinale/i, 'Achtelfinale'],
  [/^viertelfinale/i, 'Viertelfinale'],
  [/^halbfinale/i, 'Halbfinale'],
  [/^spiele? um (den )?platz/i, 'Platzierungsspiel'],
  [/^platzierungsspiele/i, 'Platzierungsspiel'],
  [/^finale$/i, 'Finale'],
]

/** „{{DEU|#}} '''Deutschland'''“ → „Deutschland“ */
const wikiText = (s: string) =>
  s
    .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(nbsp|thinsp);/g, ' ')
    .replace(/'{2,}/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Ende einer Vorlage ab `from` (verschachtelte Klammern zählen) */
function templateEnd(s: string, from: number): number {
  let depth = 0
  for (let i = from; i < s.length - 1; i++) {
    const two = s.slice(i, i + 2)
    if (two === '{{') (depth++, i++)
    else if (two === '}}') {
      i++
      if (--depth === 0) return i + 1
    }
  }
  return s.length
}

/** Deutsche Spiele aus dem Quelltext der Turnierseite (Vorlagen Handballbox und Eishockeybox) */
export function parseWiki(e: WmEvent, wiki: string): SportGame[] {
  const out = new Map<string, SportGame>()
  let round: string | null = null
  for (const m of wiki.matchAll(/^=+\s*(.+?)\s*=+\s*$|\{\{(?:Handball|Eishockey)box\b/gm)) {
    if (m[1]) {
      const title = wikiText(m[1])
      const hit = ROUNDS.find(([re]) => re.test(title))
      if (hit) round = /^spiel um (den )?platz (3|drei)/i.test(title) ? 'Spiel um Platz 3' : hit[1]
      continue
    }
    const box = wiki.slice(m.index, templateEnd(wiki, m.index))
    const field = (name: string) => box.match(new RegExp(`^\\s*\\|\\s*${name}\\s*=[^\\S\\n]*(.*)$`, 'm'))?.[1] ?? ''
    const [home, away] = [wikiText(field('team1')), wikiText(field('team2'))]
    if (!home || !away || (home !== GERMANY && away !== GERMANY)) continue
    const date = wikiText(field('datum')).match(/(\d{1,2})\.\s*(\p{L}+)\s*(\d{4})/u)
    const month = date ? MONTHS.indexOf(date[2].toLowerCase()) + 1 : 0
    if (!date || !month) continue
    const day = `${date[3]}-${String(month).padStart(2, '0')}-${date[1].padStart(2, '0')}`
    if (day < e.from || day > e.to) continue
    const time = field('zeit').match(/(\d{1,2})[:.](\d{2})/)
    const g = wmGame(e, day, time ? `${time[1].padStart(2, '0')}:${time[2]}` : null, home, away, round)
    const result = wikiText(field('ergebnis'))
    // Handball führt Verlängerung und Siebenmeterwerfen in eigenen Feldern, Eishockey schreibt „2:3 n. V.“
    const pick = (text: string) => wikiText(text).match(/^(\d+)\s*:\s*(\d+)/)
    const late: [string, string][] = [
      ['nach7m', 'n. 7m'],
      ['verlängerung2', 'n. V.'],
      ['verlängerung1', 'n. V.'],
    ]
    const extra = late.find(([name]) => pick(field(name)))
    const score = extra ? pick(field(extra[0])) : pick(result)
    if (score) {
      const short = result.match(/n\.\s*([VP])/)?.[1]
      g.home_score = Number(score[1])
      g.away_score = Number(score[2])
      g.status = 'post'
      g.clock = extra?.[1] ?? (short ? `n. ${short}.` : null)
    }
    out.set(g.id, g)
  }
  return [...out.values()]
}

// ── Sport1 (heute) ────────────────────────────────────────────────────────────────────────────────
export type Sport1Game = {
  start: string | null
  home: string
  away: string
  status: 'pre' | 'in' | 'post'
  score: [number, number] | null
  clock: string | null
}

const htmlText = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&#8217;/g, '’')
    .replace(/&nbsp;/g, ' ')
    .trim()

/** Spiele der Männer-Nationalmannschaft von heute; null = Seite nicht lesbar */
export function parseSport1Teams(html: string, team = GERMANY): Sport1Game[] | null {
  if (!html.includes('sport1-ergebnisse-root')) return null
  // den Beginn mit Datum gibt es nur in den strukturierten Daten
  const starts = new Map<string, string>()
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      for (const x of JSON.parse(json)['@graph'] ?? [])
        if (x['@type'] === 'SportsEvent' && !Number.isNaN(Date.parse(x.startDate)))
          starts.set(htmlText(String(x.name)), new Date(x.startDate).toISOString())
    } catch {
      // andere strukturierte Daten der Seite
    }
  }
  const out: Sport1Game[] = []
  let comp = ''
  for (const [i, part] of html.split('<div class="ui-match-card').entries()) {
    // „ui-match-card__match“ gehört noch zur selben Karte und wird unten wieder angehängt
    if (i > 0 && part.startsWith('__')) {
      const [home, away] = [...part.matchAll(/ui-team__name[^"]*">([^<]+)</g)].map((m) => htmlText(m[1]))
      if (home && away && (home === team || away === team) && !/frauen|damen|junior|u\s?-?\d\d/i.test(comp)) {
        const score = htmlText(part.match(/ui-match-info__score">([^<]+)</)?.[1] ?? '').match(/^(\d+)\s*:\s*(\d+)$/)
        const live = /class="ui-match-info[^"]*ui-match-info--live/.test(part)
        out.push({
          start: starts.get(`${home} - ${away}`) ?? null,
          home,
          away,
          status: live ? 'in' : score ? 'post' : 'pre',
          score: score ? [Number(score[1]), Number(score[2])] : null,
          // nur eine Spielminute; „LIVE“ steht bei uns schon als Abzeichen da
          clock: live ? (part.match(/>(\d{1,3}(?:\+\d+)?)(?:'|&#0?39;|&#x27;|’)</)?.[1] ?? null) : null,
        })
      }
    }
    const heads = [...part.matchAll(/ui-section-header__title">([^<]+)</g)]
    if (heads.length) comp = htmlText(heads[heads.length - 1][1])
  }
  return out
}

/** So lange dauert ein Spiel mindestens: steht vorher ein Stand ohne „live“ da, ist nur Pause */
const MIN_LENGTH_MIN = { handball: 75, icehockey: 115 }

/** Stand von Sport1 auf das Spiel übertragen (Heim und Gast können dort vertauscht sein) */
export function withSport1(g: SportGame, today: Sport1Game[], now: Date): SportGame {
  if (g.sport !== 'handball' && g.sport !== 'icehockey') return g
  const same = (a: string, b: string) => nationByName(a).name === b
  const hit = today.find((x) => (same(x.home, g.home.name) && same(x.away, g.away.name)) || (same(x.home, g.away.name) && same(x.away, g.home.name)))
  if (!hit || hit.status === 'pre' || (hit.start && Math.abs(Date.parse(hit.start) - Date.parse(g.start_at)) > 12 * 3600_000)) return g
  const swap = !same(hit.home, g.home.name)
  const [h, a] = hit.score ?? [0, 0]
  const minutes = (now.getTime() - Date.parse(g.start_at)) / 60_000
  const pause = hit.status === 'post' && minutes < MIN_LENGTH_MIN[g.sport]
  const status = hit.status === 'in' || pause ? 'in' : 'post'
  return {
    ...g,
    home_score: swap ? a : h,
    away_score: swap ? h : a,
    status,
    clock: status === 'post' ? (g.status === 'post' ? g.clock : null) : pause ? 'Pause' : hit.clock ? `${hit.clock}. Minute` : null,
  }
}

/** Spiel, das im Plan noch fehlt (z. B. Viertelfinale am selben Tag) */
export function fromSport1(e: WmEvent, x: Sport1Game): SportGame | null {
  if (!x.start) return null
  const [day, time] = new Date(x.start)
    .toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' })
    .split(' ')
    .map((p, i) => (i ? p.slice(0, 5) : p))
  return day < e.from || day > e.to ? null : wmGame(e, day, time, x.home, x.away, null)
}

/** Läuft das Turnier bald oder gerade? 120 Tage vorher bis 10 Tage danach */
export const wmActive = (e: WmEvent, now: Date) =>
  now.getTime() > Date.parse(e.from) - 120 * 86_400_000 && now.getTime() < Date.parse(e.to) + 10 * 86_400_000
export const wmPlaying = (e: WmEvent, now: Date) => {
  const day = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
  return day >= e.from && day <= e.to
}
