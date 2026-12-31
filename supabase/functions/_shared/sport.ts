// Sport (27.12.2026): Spiele aus den Quellen in eine gemeinsame Form bringen. Reine Rechnung (nur sportNames.ts),
// genutzt von der Function `sport` und von den Tests im Browser-Teil.
//   Fußball: ESPN (inoffiziell, live) · ProA: 2basketballbundesliga.de (live) · Basketball-Länderspiele: fiba.basketball
//   Handball- und Eishockey-WM: sportWm.ts · Sender (Fußball): fussballgucken.info

export * from './sportNames.ts'
import type { FollowKey } from './sportNames.ts'

export type SportTeam = { id: string; name: string; logo: string | null; flag: string | null }
export type Goal = { side: 'home' | 'away'; player: string; minute: string; own?: boolean; pen?: boolean }
export type TopScorer = { side: 'home' | 'away'; name: string; points: number }
export type SportDetails = { goals?: Goal[]; top?: TopScorer[]; shootout?: { home: number; away: number }; url?: string }

/** pre = kommt noch, in = läuft, post = vorbei, off = verlegt oder abgesagt */
export type SportGame = {
  id: string
  source: 'espn' | 'proa' | 'fiba' | 'wm'
  /** Kennung bei der Quelle zum Nachladen (ESPN-Liga bzw. FIBA-Turnier) */
  league: string
  sport: 'football' | 'basketball' | 'handball' | 'icehockey'
  comp: string
  round: string | null
  start_at: string
  time_known: boolean
  follows: FollowKey[]
  home: SportTeam
  away: SportTeam
  home_score: number | null
  away_score: number | null
  status: 'pre' | 'in' | 'post' | 'off'
  clock: string | null
  details: SportDetails
}

// ── Namen ─────────────────────────────────────────────────────────────────────────────────────────
/** Länderkürzel (FIFA bzw. FIBA) → deutscher Name und Flagge (flag-icons) */
// prettier-ignore
const NATIONS: Record<string, [string, string]> = {
  GER: ['Deutschland', 'de'], AUT: ['Österreich', 'at'], SUI: ['Schweiz', 'ch'], BEL: ['Belgien', 'be'], NED: ['Niederlande', 'nl'],
  FRA: ['Frankreich', 'fr'], ESP: ['Spanien', 'es'], POR: ['Portugal', 'pt'], ITA: ['Italien', 'it'], ENG: ['England', 'gb-eng'],
  SCO: ['Schottland', 'gb-sct'], WAL: ['Wales', 'gb-wls'], NIR: ['Nordirland', 'gb-nir'], IRL: ['Irland', 'ie'], GBR: ['Großbritannien', 'gb'],
  DEN: ['Dänemark', 'dk'], SWE: ['Schweden', 'se'], NOR: ['Norwegen', 'no'], FIN: ['Finnland', 'fi'], ISL: ['Island', 'is'],
  EST: ['Estland', 'ee'], LVA: ['Lettland', 'lv'], LAT: ['Lettland', 'lv'], LTU: ['Litauen', 'lt'], POL: ['Polen', 'pl'],
  CZE: ['Tschechien', 'cz'], SVK: ['Slowakei', 'sk'], HUN: ['Ungarn', 'hu'], SVN: ['Slowenien', 'si'], SLO: ['Slowenien', 'si'],
  CRO: ['Kroatien', 'hr'], SRB: ['Serbien', 'rs'], BIH: ['Bosnien', 'ba'], MNE: ['Montenegro', 'me'], MKD: ['Nordmazedonien', 'mk'],
  ALB: ['Albanien', 'al'], KOS: ['Kosovo', 'xk'], GRE: ['Griechenland', 'gr'], BUL: ['Bulgarien', 'bg'], ROU: ['Rumänien', 'ro'],
  MDA: ['Moldau', 'md'], UKR: ['Ukraine', 'ua'], BLR: ['Belarus', 'by'], RUS: ['Russland', 'ru'], TUR: ['Türkei', 'tr'],
  GEO: ['Georgien', 'ge'], ARM: ['Armenien', 'am'], AZE: ['Aserbaidschan', 'az'], KAZ: ['Kasachstan', 'kz'], ISR: ['Israel', 'il'],
  CYP: ['Zypern', 'cy'], MLT: ['Malta', 'mt'], LUX: ['Luxemburg', 'lu'], LIE: ['Liechtenstein', 'li'], AND: ['Andorra', 'ad'],
  SMR: ['San Marino', 'sm'], GIB: ['Gibraltar', 'gi'], FRO: ['Färöer', 'fo'], USA: ['USA', 'us'], CAN: ['Kanada', 'ca'],
  MEX: ['Mexiko', 'mx'], BRA: ['Brasilien', 'br'], ARG: ['Argentinien', 'ar'], URU: ['Uruguay', 'uy'], PAR: ['Paraguay', 'py'],
  COL: ['Kolumbien', 'co'], ECU: ['Ecuador', 'ec'], PER: ['Peru', 'pe'], CHI: ['Chile', 'cl'], VEN: ['Venezuela', 've'],
  BOL: ['Bolivien', 'bo'], PAN: ['Panama', 'pa'], CRC: ['Costa Rica', 'cr'], HON: ['Honduras', 'hn'], JAM: ['Jamaika', 'jm'],
  HAI: ['Haiti', 'ht'], CUW: ['Curaçao', 'cw'], DOM: ['Dominikanische Rep.', 'do'], PUR: ['Puerto Rico', 'pr'], BAH: ['Bahamas', 'bs'],
  MAR: ['Marokko', 'ma'], ALG: ['Algerien', 'dz'], TUN: ['Tunesien', 'tn'], EGY: ['Ägypten', 'eg'], SEN: ['Senegal', 'sn'],
  CIV: ['Elfenbeinküste', 'ci'], GHA: ['Ghana', 'gh'], NGA: ['Nigeria', 'ng'], NGR: ['Nigeria', 'ng'], CMR: ['Kamerun', 'cm'],
  RSA: ['Südafrika', 'za'], CPV: ['Kap Verde', 'cv'], COD: ['DR Kongo', 'cd'], ANG: ['Angola', 'ao'], SSD: ['Südsudan', 'ss'], MLI: ['Mali', 'ml'],
  JPN: ['Japan', 'jp'], KOR: ['Südkorea', 'kr'], CHN: ['China', 'cn'], PHI: ['Philippinen', 'ph'], IRN: ['Iran', 'ir'], IRI: ['Iran', 'ir'],
  IRQ: ['Irak', 'iq'], KSA: ['Saudi-Arabien', 'sa'], QAT: ['Katar', 'qa'], JOR: ['Jordanien', 'jo'], LBN: ['Libanon', 'lb'],
  UZB: ['Usbekistan', 'uz'], AUS: ['Australien', 'au'], NZL: ['Neuseeland', 'nz'],
  KUW: ['Kuwait', 'kw'], BHR: ['Bahrain', 'bh'], CUB: ['Kuba', 'cu'], GUI: ['Guinea', 'gn'], GRL: ['Grönland', 'gl'],
}

/** Vereinsnamen von ESPN (englisch) → wie man sie hier nennt */
const CLUBS: Record<string, string> = {
  'Bayern Munich': 'FC Bayern',
  Mainz: 'Mainz 05',
  'FC Cologne': '1. FC Köln',
  Internazionale: 'Inter Mailand',
  'AC Milan': 'AC Mailand',
  Napoli: 'SSC Neapel',
  Juventus: 'Juventus Turin',
  'AS Roma': 'AS Rom',
  'AEK Athens': 'AEK Athen',
  Olympiacos: 'Olympiakos Piräus',
  'Slavia Prague': 'Slavia Prag',
  'Sparta Prague': 'Sparta Prag',
  'Club Brugge': 'Club Brügge',
  'Shakhtar Donetsk': 'Schachtar Donezk',
  'Dynamo Kyiv': 'Dynamo Kiew',
  'Sporting CP': 'Sporting Lissabon',
  Benfica: 'Benfica Lissabon',
  'FC Copenhagen': 'FC Kopenhagen',
  'Bodo/Glimt': 'Bodø/Glimt',
  'Red Star Belgrade': 'Roter Stern Belgrad',
  Fenerbahce: 'Fenerbahçe',
  Barcelona: 'FC Barcelona',
  Liverpool: 'FC Liverpool',
  Arsenal: 'FC Arsenal',
  Chelsea: 'FC Chelsea',
  Lille: 'OSC Lille',
  Lens: 'RC Lens',
  Monaco: 'AS Monaco',
}

const nation = (code: string, fallback: string): SportTeam => {
  const n = NATIONS[code]
  return { id: code, name: n?.[0] ?? fallback, logo: null, flag: n?.[1] ?? null }
}

/** andere deutsche Schreibweisen (Wikipedia, Sport1) */
const NATION_ALIAS: Record<string, string> = {
  'Vereinigte Staaten': 'USA',
  'Tschechische Republik': 'Tschechien',
  'Bosnien und Herzegowina': 'Bosnien',
  Weißrussland: 'Belarus',
  'Republik Korea': 'Südkorea',
  Holland: 'Niederlande',
  'Färöer-Inseln': 'Färöer',
}
/** „Tunesien“ → Land mit Flagge; unbekannte Namen (auch „Sieger VF 1“) bleiben, wie sie sind */
export function nationByName(name: string): SportTeam {
  const wanted = NATION_ALIAS[name] ?? name
  const code = Object.keys(NATIONS).find((k) => NATIONS[k][0] === wanted)
  return code ? nation(code, wanted) : { id: wanted, name: wanted, logo: null, flag: null }
}

// ── Fußball (ESPN) ────────────────────────────────────────────────────────────────────────────────
export const BAYERN = '132'
/** Vereine der 1. und 2. Bundesliga bei ESPN (26/27); wer in die Champions League kommt, steht hier drin */
// prettier-ignore
const GERMAN_CLUBS = new Set(['598', '131', '132', '124', '268', '125', '3841', '122', '127', '2950', '11420', '126', '3307', '10388', '133', '7911',
  '134', '137', '6418', '10382', '269', '2506', '7017', '123', '2428', '129', '7884', '130', '4471', '3812', '3070', '270', '3067', '121', '7013', '138'])

/** ESPN-Liga → Name; `nations` = Länderspiele, `cup` = Endrunde (alle Spiele wählbar) */
export const ESPN_LEAGUES: Record<string, { comp: string; nations: boolean; cup?: boolean }> = {
  'uefa.champions': { comp: 'Champions League', nations: false },
  'uefa.nations': { comp: 'Nations League', nations: true },
  'uefa.euro': { comp: 'Fußball-EM', nations: true, cup: true },
  'uefa.euroq': { comp: 'EM-Qualifikation', nations: true },
  'fifa.world': { comp: 'Fußball-WM', nations: true, cup: true },
  'fifa.worldq.uefa': { comp: 'WM-Qualifikation', nations: true },
}

const ESPN_ROUNDS: [RegExp, string][] = [
  [/league-phase/, 'Ligaphase'],
  [/group/, 'Gruppenphase'],
  [/playoff/, 'Play-offs'],
  [/round-of-32/, 'Sechzehntelfinale'],
  [/round-of-16/, 'Achtelfinale'],
  [/quarter/, 'Viertelfinale'],
  [/semi/, 'Halbfinale'],
  [/3rd|third/, 'Spiel um Platz 3'],
  [/^finals?$/, 'Finale'],
]

// deno-lint-ignore no-explicit-any
type Json = any

function espnClock(status: Json): string | null {
  const name = String(status?.type?.name ?? '')
  if (/HALFTIME/.test(name)) return 'Halbzeit'
  if (/SHOOTOUT/.test(name)) return 'Elfmeterschießen'
  if (/END_OF_REGULATION|END_OF_EXTRA/.test(name)) return 'Pause'
  const clock = String(status?.displayClock ?? '').trim()
  return clock && clock !== "0'" ? clock : null
}

export function parseEspn(league: string, data: Json): SportGame[] {
  const info = ESPN_LEAGUES[league]
  if (!info) return []
  return ((data?.events ?? []) as Json[]).flatMap((e): SportGame[] => {
    const c = e?.competitions?.[0]
    const side = (s: string) => ((c?.competitors ?? []) as Json[]).find((x) => x.homeAway === s)
    const h = side('home')
    const a = side('away')
    if (!e?.id || !e?.date || !h?.team || !a?.team) return []
    const ids = [String(h.team.id), String(a.team.id)]
    const codes = [h.team.abbreviation, a.team.abbreviation]
    const follows: FollowKey[] = []
    if (info.nations) {
      if (codes.includes('GER')) follows.push('fb-de')
      if (info.cup) follows.push('turnier')
    } else {
      if (ids.includes(BAYERN)) follows.push('fb-bayern')
      if (ids.some((id) => id !== BAYERN && GERMAN_CLUBS.has(id))) follows.push('fb-cl-de')
    }
    if (!follows.length) return []
    const team = (x: Json): SportTeam =>
      info.nations
        ? nation(String(x.team.abbreviation), String(x.team.displayName))
        : {
            id: String(x.team.id),
            name: CLUBS[x.team.displayName] ?? String(x.team.displayName),
            logo: `https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${x.team.id}.png&h=96&w=96`,
            flag: null,
          }
    const st = c.status ?? e.status
    const typeName = String(st?.type?.name ?? '')
    const status = /POSTPONED|CANCEL|ABANDON|SUSPEND/.test(typeName)
      ? 'off'
      : st?.type?.state === 'in'
        ? 'in'
        : st?.type?.state === 'post'
          ? 'post'
          : 'pre'
    const scored = status === 'in' || status === 'post'
    const goals = ((c.details ?? []) as Json[])
      .filter((d) => d.scoringPlay && !d.shootout)
      .map((d): Goal => {
        const forHome = String(d.team?.id) === ids[0]
        return {
          side: forHome ? 'home' : 'away',
          player:
            String(d.athletesInvolved?.[0]?.displayName ?? '')
              .split(' ')
              .slice(-1)[0] || 'Tor',
          minute: String(d.clock?.displayValue ?? ''),
          ...(d.ownGoal ? { own: true } : {}),
          ...(d.penaltyKick ? { pen: true } : {}),
        }
      })
    const pens = [h.shootoutScore, a.shootoutScore].map((x) => (x === undefined || x === null ? null : Number(x)))
    const slug = String(e.season?.slug ?? '')
    return [
      {
        id: `espn:${e.id}`,
        source: 'espn',
        league,
        sport: 'football',
        comp: info.comp,
        round: ESPN_ROUNDS.find(([re]) => re.test(slug))?.[1] ?? null,
        start_at: new Date(e.date).toISOString(),
        time_known: c.timeValid !== false,
        follows,
        home: team(h),
        away: team(a),
        home_score: scored ? Number(h.score ?? 0) : null,
        away_score: scored ? Number(a.score ?? 0) : null,
        status,
        clock:
          status === 'in'
            ? espnClock(st)
            : status === 'post' && /AET/.test(typeName)
              ? 'n. V.'
              : status === 'post' && /PEN/.test(typeName)
                ? 'n. E.'
                : null,
        details: {
          ...(goals.length ? { goals } : {}),
          ...(pens[0] !== null && pens[1] !== null ? { shootout: { home: pens[0], away: pens[1] } } : {}),
        },
      },
    ]
  })
}

// ── Zeit ──────────────────────────────────────────────────────────────────────────────────────────
/** Uhrzeit in Berlin → UTC (Sommerzeit über Intl) */
export function berlinToIso(day: string, hhmm: string): string {
  const guess = new Date(`${day}T${hhmm}:00Z`)
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(guess)
      .map((p) => [p.type, p.value]),
  )
  const shown = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`)
  return new Date(guess.getTime() - (shown - guess.getTime())).toISOString()
}

const isoDay = (de: string) => de.split('.').reverse().join('-')

// ── Basketball ProA ───────────────────────────────────────────────────────────────────────────────
export const NUERNBERG = '447'
export const BAYREUTH = '425'

const proaTeam = (id: string, name: string): SportTeam => ({
  id,
  // der volle Vereinsname ist für die Kachel zu lang
  name: id === BAYREUTH ? 'Bayreuth' : name,
  logo: `https://api.2basketballbundesliga.de/pics/ll/${id}`,
  flag: null,
})
const proaFollows = (ids: string[]): FollowKey[] => [
  ...(ids.includes(NUERNBERG) ? (['bb-nuernberg'] as const) : []),
  ...(ids.includes(BAYREUTH) ? (['bb-bayreuth'] as const) : []),
]
/** Saison + Paarung (ohne Tag, damit ein verlegtes Spiel dasselbe bleibt); Play-off-Wiederholungen bekommen in der Function den Tag dazu */
const proaId = (day: string, home: string, away: string) =>
  `proa:${Number(day.slice(5, 7)) >= 8 ? day.slice(0, 4) : Number(day.slice(0, 4)) - 1}:${home}-${away}`
const proaLink = (game: string) => `https://live.2basketballbundesliga.de/g/${game}?s=boxscore`
const clean = (s: string) =>
  s
    .replace(/<span[^>]*>[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&nbsp;/g, ' ')
    .trim()

/**
 * Spielplan der ganzen Saison (HTML-Tabelle der Liga-Seite). Nur für scripts/proa-spielplan.mjs am eigenen Rechner:
 * die Hauptseite lehnt den Supabase-Server ab (403, 27.12.2026), das wird nicht umgangen.
 */
export function parseProaPlan(html: string): SportGame[] {
  const out = new Map<string, SportGame>()
  for (const m of html.matchAll(/<tr class="myteam-table myteam-(\d+) myteam-(\d+)[^"]*">([\s\S]*?)<\/tr>/g)) {
    const [, home, away, row] = m
    const follows = proaFollows([home, away])
    if (!follows.length) continue
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1])
    if (cells.length < 5) continue
    const date = clean(cells[0]).match(/\d{2}\.\d{2}\.\d{4}/)?.[0]
    if (!date) continue
    const day = isoDay(date)
    const time = clean(cells[1]).match(/\d{2}:\d{2}/)?.[0]
    const score = clean(cells[4]).match(/^(\d+):(\d+)$/)
    const game = cells[4].match(/\/g\/(\d+)/)?.[1]
    const id = proaId(day, home, away)
    out.set(id, {
      id,
      source: 'proa',
      league: 'proa',
      sport: 'basketball',
      comp: 'ProA',
      round: null,
      start_at: berlinToIso(day, time ?? '12:00'),
      time_known: !!time && time !== '00:00',
      follows,
      home: proaTeam(home, clean(cells[2])),
      away: proaTeam(away, clean(cells[3])),
      home_score: score ? Number(score[1]) : null,
      away_score: score ? Number(score[2]) : null,
      status: score ? 'post' : 'pre',
      clock: null,
      details: game ? { url: proaLink(game) } : {},
    })
  }
  return [...out.values()]
}

/** „Q3“ + „01:49“ → „3. Viertel 1:49“; ohne Uhr ist Pause */
export function quarterText(period: string, clock: string | null | undefined): string | null {
  const q = period.match(/^Q([1-4])$/)?.[1]
  const ot = period.match(/^OT(\d*)$/)
  if (!q && !ot) return null
  const name = q ? `${q}. Viertel` : `Verlängerung${ot![1] && ot![1] !== '1' ? ` ${ot![1]}` : ''}`
  const t = (clock ?? '').trim().replace(/^0(\d:)/, '$1')
  if (t && t !== '0:00') return `${name} ${t}`
  return q === '2' ? 'Halbzeit' : q ? `Ende ${name}` : name
}

/** Live-Datei der Liga (alle 10 s neu): laufende und eben beendete Spiele */
export function parseProaLive(data: Json): SportGame[] {
  return (Array.isArray(data) ? (data as Json[]) : []).flatMap((g): SportGame[] => {
    const ids = [String(g.t1), String(g.t2)]
    const follows = g.l === 'a' ? proaFollows(ids) : []
    if (!follows.length || !/^\d{2}\.\d{2}\.\d{4}$/.test(String(g.d))) return []
    const day = isoDay(g.d)
    const q = String(g.q ?? 'Q0')
    const status = q === 'E' ? 'post' : q === 'Q0' ? 'pre' : 'in'
    const scored = status !== 'pre'
    const top = (['top1', 'top2'] as const).flatMap((k, i): TopScorer[] =>
      g[k]?.name && Number(g[k].points) > 0 ? [{ side: i ? 'away' : 'home', name: String(g[k].name), points: Number(g[k].points) }] : [],
    )
    const known = /^\d{2}:\d{2}$/.test(String(g.s))
    return [
      {
        id: proaId(day, ids[0], ids[1]),
        source: 'proa',
        league: 'proa',
        sport: 'basketball',
        comp: 'ProA',
        round: null,
        start_at: berlinToIso(day, known ? g.s : '12:00'),
        time_known: known,
        follows,
        home: proaTeam(ids[0], String(g.c1)),
        away: proaTeam(ids[1], String(g.c2)),
        home_score: scored ? Number(g.p1) || 0 : null,
        away_score: scored ? Number(g.p2) || 0 : null,
        status,
        clock: status === 'in' ? quarterText(q, g.t) : null,
        details: { url: proaLink(String(g.g)), ...(top.length ? { top } : {}) },
      },
    ]
  })
}

/** Stream-Seite des Heimvereins bei Sporteurope.TV (überträgt alle ProA-Spiele, kostet extra) */
const STREAM_CLUBS: Record<string, string> = { [NUERNBERG]: 'nuernberg-falcons-bc', [BAYREUTH]: 'medikamente-per-klick-bayreuth' }
export const proaStream = (homeId: string) => `https://sporteurope.tv/${STREAM_CLUBS[homeId] ?? ''}`

// ── Basketball-Länderspiele (FIBA) ────────────────────────────────────────────────────────────────
/** Turnierseiten; neue Turniere (EM 2029 …) hier ergänzen, nicht vorhandene Seiten werden übersprungen */
export const FIBA_EVENTS = [
  'fiba-basketball-world-cup-2027-european-qualifiers',
  'fiba-basketball-world-cup-2027',
  'fiba-eurobasket-2029-qualifiers',
  'fiba-eurobasket-2029',
]

const FIBA_ROUNDS: [RegExp, string][] = [
  [/quarter/i, 'Viertelfinale'],
  [/semi/i, 'Halbfinale'],
  [/3rd place|third/i, 'Spiel um Platz 3'],
  [/^finals?$/i, 'Finale'],
  [/1st round|first round|group/i, '1. Runde'],
  [/2nd round|second round/i, '2. Runde'],
  [/16/, 'Achtelfinale'],
]

/** Ende eines JSON-Objekts ab `from` (Klammern zählen, Texte überspringen) */
function objectEnd(s: string, from: number): number {
  let depth = 0
  let text = false
  for (let i = from; i < s.length; i++) {
    const ch = s[i]
    if (text) {
      if (ch === '\\') i++
      else if (ch === '"') text = false
    } else if (ch === '"') text = true
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) return i + 1
  }
  return -1
}

/** Spiele aus der Turnierseite (Next.js-Daten im HTML) */
export function parseFiba(league: string, html: string): SportGame[] {
  let data = ''
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) data += JSON.parse(m[1])
  const out = new Map<string, SportGame>()
  for (const m of data.matchAll(/\{"gameId":(\d+),"gameName"/g)) {
    if (out.has(`fiba:${m[1]}`)) continue
    const end = objectEnd(data, m.index)
    if (end < 0) continue
    let g: Json
    try {
      g = JSON.parse(data.slice(m.index, end))
    } catch {
      continue
    }
    const [a, b] = [g.teamA?.code, g.teamB?.code]
    const utc = String(g.gameDateTimeUTC ?? '')
    if (!a || !b || !utc || utc.startsWith('0001')) continue
    const name = String(g.competition?.officialName ?? '')
    const quali = /qualif/i.test(name)
    const follows: FollowKey[] = [...(a === 'GER' || b === 'GER' ? (['bb-de'] as const) : []), ...(quali ? [] : (['turnier'] as const))]
    if (!follows.length) continue
    const status = g.isPostponed ? 'off' : g.currentPeriodStatus === 'E' || g.liveGameStatus === 999 ? 'post' : g.isLive ? 'in' : 'pre'
    const scored = status === 'in' || status === 'post'
    const cup = /eurobasket/i.test(name) ? 'EM' : 'WM'
    const round = String(g.round?.roundName ?? '')
    out.set(`fiba:${g.gameId}`, {
      id: `fiba:${g.gameId}`,
      source: 'fiba',
      league,
      sport: 'basketball',
      comp: quali ? `Basketball-${cup}-Quali` : `Basketball-${cup}`,
      round: FIBA_ROUNDS.find(([re]) => re.test(round))?.[1] ?? null,
      // ohne Uhrzeit steht dort 00:00 des Spieltags: mittags, damit der Tag überall stimmt
      start_at: g.hasTimeGameDateTime ? new Date(`${utc}Z`).toISOString() : `${utc.slice(0, 10)}T12:00:00.000Z`,
      time_known: !!g.hasTimeGameDateTime,
      follows,
      home: nation(a, String(g.teamA.officialName)),
      away: nation(b, String(g.teamB.officialName)),
      home_score: scored ? Number(g.teamAScore) : null,
      away_score: scored ? Number(g.teamBScore) : null,
      status,
      clock:
        status === 'in'
          ? quarterText(String(g.currentPeriod ?? ''), g.chrono)
          : status === 'post' && /^OT/.test(String(g.currentPeriod))
            ? 'n. V.'
            : null,
      details: {},
    })
  }
  return [...out.values()]
}

// ── Sender ────────────────────────────────────────────────────────────────────────────────────────
/** Kennungen der Senderliste → unsere Anbieter. DAZN, Sky und Ausland fehlen bewusst (Wunsch Jonathan). */
const CHANNELS: [RegExp, string][] = [
  [/^amazon-prime-video/, 'prime'],
  [/^das-erste/, 'ard'],
  [/^zdf(-hd|-streaming|-mediathek|-uhd)?$/, 'zdf'],
  [/^rtl(-hd|-uhd|-plus|-plus-smart-tv)?$/, 'rtl'],
  [/^prosieben(-hd)?$/, 'prosieben'],
  [/^prosieben-maxx/, 'prosiebenmaxx'],
  [/^sat-?1(-hd)?$/, 'sat1'],
  [/^sport1(-hd)?$/, 'sport1'],
  [/^magenta-?tv$/, 'magentatv'],
]
export const channelsOf = (slugs: string[]): string[] => [...new Set(slugs.flatMap((s) => CHANNELS.find(([re]) => re.test(s))?.[1] ?? []))]

export type TvRow = { day: string; time: string; slug: string; path: string }

/** Liste „Alle Termine“ bzw. eines Wettbewerbs: Tag, Uhrzeit und Seite des Spiels */
export function parseTvList(html: string): TvRow[] {
  const out: TvRow[] = []
  let day = ''
  for (const m of html.matchAll(/id="date-(\d{4})(\d{2})(\d{2})"|class="meta-time">(\d{2}:\d{2})<|data-url="(\/match\/\d+\/[^"/]+\/([^"]+))"/g)) {
    if (m[1]) day = `${m[1]}-${m[2]}-${m[3]}`
    else if (m[4]) out.push({ day, time: m[4], slug: '', path: '' })
    else if (out.length && !out[out.length - 1].path) Object.assign(out[out.length - 1], { path: m[5], slug: m[6] })
  }
  return out.filter((r) => r.day && r.path)
}

/** Alle Sender einer Spielseite */
export const parseTvMatch = (html: string): string[] => [...new Set([...html.matchAll(/href="\/sender\/([^"]+)"/g)].map((m) => m[1]))]

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[^a-z0-9 ]/g, '')

/** Passt eine Zeile der Senderliste zum Spiel? Gleicher Tag, gleiche Uhrzeit, ein Team im Link, keine Frauen/U-Teams */
export function tvRowMatches(row: TvRow, game: Pick<SportGame, 'home' | 'away'>, day: string, time: string): boolean {
  if (row.day !== day || row.time !== time || /frauen|-u\d\d/.test(row.slug)) return false
  // alle längeren Wörter eines Teams müssen vorkommen („Manchester United“ ist nicht „Manchester City“)
  return [game.home.name, game.away.name].some((n) => {
    const words = plain(n)
      .split(' ')
      .filter((w) => w.length > 3)
    return words.length > 0 && words.every((w) => row.slug.includes(w))
  })
}
