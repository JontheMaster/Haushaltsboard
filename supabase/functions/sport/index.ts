// Sport (Wunsch Jonathan 27.12.2026): Spiele der Teams, denen ihr folgt, in sport_games ablegen (Realtime).
//   POST { action: 'refresh', source: 'espn' | 'proa' | 'fiba' | 'wm' }  Spielplan und Sender, Cron sport-refresh alle 6 Std
//   POST { action: 'live' }                                       laufende Spiele, Cron sport-live jede Minute (nur wenn eins läuft)
// Beide mit x-cron-key (push_config.cron_key), verify_jwt aus. Keine Geheimnisse nötig. Quellen stehen in _shared/sport.ts und sportWm.ts.
import { adminClient } from '../_shared/http.ts'
import {
  channelsOf,
  ESPN_LEAGUES,
  FIBA_EVENTS,
  parseEspn,
  parseFiba,
  parseProaLive,
  parseTvList,
  parseTvMatch,
  proaStream,
  tvRowMatches,
  type SportGame,
} from '../_shared/sport.ts'
import { fromSport1, parseSport1Teams, parseWiki, plannedGames, WM_EVENTS, withSport1, wmActive, wmPlaying } from '../_shared/sportWm.ts'

const db = adminClient()
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer'
const FIBA = 'https://www.fiba.basketball/en/events'
const TV = 'https://fussballgucken.info'
const PROA_LIVE = 'https://live.2basketballbundesliga.de/gamesLive.jsn'
/** laufender und nächster Spieltag; der ganze Saisonplan steht schon in der Tabelle (scripts/proa-spielplan.mjs) */
const PROA_NEXT = 'https://live.2basketballbundesliga.de/games.jsn'
const WIKI = 'https://de.wikipedia.org/w/index.php?action=raw&title='
const DAY = 86_400_000
/** so lange bleiben vergangene Spiele (letzte Ergebnisse am Handy) */
const KEEP_DAYS = 10

type Row = SportGame & { broadcasts: string[]; tv_known: boolean; stream_url: string | null; ended_at: string | null }

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) })
    if (res.ok) return res
    await res.body?.cancel()
    if (res.status !== 404) console.error(url, res.status)
  } catch (e) {
    console.error(url, String(e))
  }
  return null
}
const getText = async (url: string) => (await get(url))?.text() ?? null
const getJson = async (url: string) => (await get(url))?.json().catch(() => null) ?? null

const zoned = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
const berlinTime = (d: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' }).format(d)

/** jsonb ordnet Schlüssel um: zum Vergleichen sortieren */
const canonical = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canonical).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.entries(v as Record<string, unknown>)
          .filter(([, x]) => x !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([k, x]) => `${k}:${canonical(x)}`)
          .join(',')}}`
      : JSON.stringify(v ?? null)

/**
 * Neuen Stand mit dem gespeicherten zusammenführen. Der Spielplan der ProA kennt keine laufenden Spiele: er darf einen
 * Live-Stand nie auf „kommt noch“ zurücksetzen. Topscorer aus der Live-Datei bleiben nach dem Spiel stehen.
 */
function merge(old: Row | undefined, g: SportGame): Omit<Row, 'broadcasts' | 'tv_known' | 'stream_url'> {
  const next = { ...g, start_at: new Date(g.start_at).toISOString() }
  const sameDate = !!old && Math.abs(Date.parse(old.start_at) - Date.parse(g.start_at)) < DAY / 2
  if (old && sameDate && g.status === 'pre' && (old.status === 'in' || old.status === 'post'))
    Object.assign(next, { status: old.status, home_score: old.home_score, away_score: old.away_score, clock: old.clock })
  // Fußball-Tore immer neu (ein aberkanntes Tor muss verschwinden)
  if (old && g.source !== 'espn') next.details = { ...old.details, ...g.details }
  const ended =
    next.status !== 'post'
      ? null
      : (old?.ended_at ?? (old?.status === 'in' ? new Date().toISOString() : new Date(Date.parse(next.start_at) + 2 * 3600_000).toISOString()))
  return { ...next, ended_at: ended }
}

/** In den Play-offs treffen dieselben Teams mehrmals aufeinander: ist die Paarung schon gespielt, kommt der Tag an die Kennung */
function withId(g: SportGame, old: Map<string, Row>): SportGame {
  if (g.source !== 'proa') return g
  const dated = `${g.id}:${g.start_at.slice(0, 10)}`
  const o = old.get(g.id)
  const replay = o?.status === 'post' && Math.abs(Date.parse(o.start_at) - Date.parse(g.start_at)) > DAY / 2
  return old.has(dated) || replay ? { ...g, id: dated } : g
}

const FIELDS =
  'id, source, league, sport, comp, round, start_at, time_known, follows, home, away, home_score, away_score, status, clock, details, broadcasts, tv_known, stream_url, ended_at'
const load = async (filter: (q: ReturnType<typeof base>) => ReturnType<typeof base>): Promise<Map<string, Row>> => {
  const { data, error } = await filter(base())
  if (error) throw error
  return new Map(
    (data as unknown as Row[]).map((r) => [
      r.id,
      { ...r, start_at: new Date(r.start_at).toISOString(), ended_at: r.ended_at && new Date(r.ended_at).toISOString() },
    ]),
  )
}
const base = () => db.from('sport_games').select(FIELDS)

/** nur schreiben, was sich geändert hat (jede Schreibung geht per Realtime an alle Geräte) */
async function save(rows: Partial<Row>[], old: Map<string, Row>): Promise<number> {
  const changed = rows.filter((r) => {
    const o = old.get(r.id!) as Record<string, unknown> | undefined
    return !o || Object.entries(r).some(([k, v]) => canonical(o[k]) !== canonical(v))
  })
  if (!changed.length) return 0
  const { error } = await db.from('sport_games').upsert(changed.map((r) => ({ ...r, updated_at: new Date().toISOString() })))
  if (error) throw error
  return changed.length
}

async function followed(): Promise<Set<string>> {
  const { data } = await db.from('modules').select('config').eq('id', 'sport').maybeSingle()
  return new Set(((data?.config as { follow?: string[] } | null)?.follow ?? []) as string[])
}

// ── Spielplan ─────────────────────────────────────────────────────────────────────────────────────
async function refresh(source: SportGame['source']) {
  const now = Date.now()
  const follow = await followed()
  const old = await load((q) => q.eq('source', source))
  let games: SportGame[] = []
  /** Ligen, deren Seite wirklich geladen wurde: nur dort dürfen verschwundene Spiele weg (ProA nie: die Quelle kennt nur zwei Spieltage) */
  const loaded = new Set<string>()

  if (source === 'espn') {
    const month = zoned(new Date(now), 'Europe/Berlin').slice(0, 7).split('-').map(Number)
    const months = [0, 1, 2, 3].map((n) => new Date(Date.UTC(month[0], month[1] - 1 + n, 1)).toISOString().slice(0, 7).replace('-', ''))
    // am Monatsanfang gehört der Vormonat noch zu den letzten Ergebnissen
    if (new Date(now).getUTCDate() <= KEEP_DAYS)
      months.unshift(new Date(Date.UTC(month[0], month[1] - 2, 1)).toISOString().slice(0, 7).replace('-', ''))
    await Promise.all(
      Object.keys(ESPN_LEAGUES).map(async (league) => {
        const parts = await Promise.all(months.map((m) => getJson(`${ESPN}/${league}/scoreboard?dates=${m}&limit=400`)))
        if (parts.every(Boolean)) loaded.add(league)
        for (const p of parts) if (p) games.push(...parseEspn(league, p))
      }),
    )
  } else if (source === 'proa') {
    const [next, live] = await Promise.all([getJson(PROA_NEXT), getJson(PROA_LIVE)])
    // Live-Datei zuletzt: sie kennt laufende Spiele, Ergebnisse und Topscorer
    games = [...new Map([...parseProaLive(next), ...parseProaLive(live)].map((g) => [g.id + g.start_at.slice(0, 10), g])).values()].map((g) =>
      withId(g, old),
    )
  } else if (source === 'wm') {
    const at = new Date(now)
    await Promise.all(
      WM_EVENTS.filter((e) => wmActive(e, at)).map(async (e) => {
        const [wiki, page] = await Promise.all([getText(WIKI + encodeURIComponent(e.wiki)), wmPlaying(e, at) ? getText(e.sport1) : null])
        const listed = wiki ? parseWiki(e, wiki) : []
        // Wikipedia nicht erreichbar: der gespeicherte Plan bleibt stehen
        if (!wiki && [...old.values()].some((r) => r.league === e.key)) games.push(...[...old.values()].filter((r) => r.league === e.key))
        else {
          // solange dort erst ein Teil steht, ergänzt der gemeldete Plan die übrigen Tage
          const days = new Set(listed.map((g) => g.id))
          games.push(...listed, ...(listed.length < e.plan.length ? plannedGames(e).filter((g) => !days.has(g.id)) : []))
          loaded.add(e.key)
        }
        const today = (page && parseSport1Teams(page)) || []
        if (page && !parseSport1Teams(page)) console.error('Sport1: Seite nicht lesbar', e.sport1)
        for (const x of today) {
          const g = fromSport1(e, x)
          if (g && !games.some((o) => o.id === g.id)) games.push({ ...g, round: old.get(g.id)?.round ?? null })
        }
        games = games.map((g) => (g.league === e.key ? withSport1(g, today, at) : g))
      }),
    )
  } else {
    for (const event of FIBA_EVENTS) {
      const html = await getText(`${FIBA}/${event}/games`)
      if (!html) continue
      const found = parseFiba(event, html)
      if (found.length) loaded.add(event)
      games.push(...found)
    }
  }

  games = games.filter((g) => g.follows.some((f) => f !== 'turnier' || follow.has('turnier')) && Date.parse(g.start_at) > now - KEEP_DAYS * DAY)
  const rows = [...new Map(games.map((g) => [g.id, g])).values()].map((g): Row => {
    const o = old.get(g.id)
    // Basketball hat feste Rechte, Fußball kommt aus der Senderliste (channels unten)
    const fixed =
      source === 'proa'
        ? ['sporteurope']
        : source === 'fiba'
          ? [/Quali/.test(g.comp) ? 'magentasport' : 'prosieben']
          : source === 'wm'
            ? (WM_EVENTS.find((e) => e.key === g.league)?.broadcasts ?? [])
            : null
    return {
      ...merge(o, g),
      broadcasts: fixed ?? o?.broadcasts ?? [],
      tv_known: fixed ? true : (o?.tv_known ?? false),
      stream_url: source === 'proa' ? proaStream(g.home.id) : null,
    }
  })
  if (source === 'espn') await channels(rows)
  const saved = await save(rows, old)

  // verlegte oder nicht mehr gewählte Spiele und alte Ergebnisse weg
  const ids = new Set(rows.map((r) => r.id))
  const gone = [...old.values()].filter(
    (r) => !ids.has(r.id) && (Date.parse(r.start_at) < now - KEEP_DAYS * DAY || (loaded.has(r.league) && r.status !== 'in')),
  )
  if (gone.length)
    await db
      .from('sport_games')
      .delete()
      .in(
        'id',
        gone.map((r) => r.id),
      )
  return { source, games: rows.length, saved, gone: gone.length, loaded: [...loaded] }
}

/** Sender für Fußballspiele: Liste der nächsten 7 Tage und der Champions League, dann die Seite des Spiels */
async function channels(rows: Row[]) {
  const now = Date.now()
  const soon = rows.filter(
    (r) => r.status === 'pre' && r.time_known && Date.parse(r.start_at) < now + 28 * DAY && Date.parse(r.start_at) > now - DAY / 8,
  )
  if (!soon.length) return
  const lists = [
    `${TV}/fussball-alle-termine`,
    ...(soon.some((r) => r.league === 'uefa.champions') ? [`${TV}/wettbewerb/uefa-champions-league`] : []),
  ]
  const list = (await Promise.all(lists.map(getText))).flatMap((html) => (html ? parseTvList(html) : []))
  for (const r of soon.slice(0, 20)) {
    const start = new Date(r.start_at)
    const row = list.find((x) => tvRowMatches(x, r, zoned(start, 'Europe/Berlin'), berlinTime(start)))
    if (!row) continue
    const html = await getText(TV + row.path)
    if (!html) continue
    const slugs = parseTvMatch(html)
    if (!slugs.length) continue
    r.broadcasts = channelsOf(slugs)
    // In der Schweiz und in Österreich stehen die Sender früher fest: bekannt ist es erst mit einem deutschen Sender
    r.tv_known = r.broadcasts.length > 0 || slugs.some((s) => /^(dazn|sky-sport-(bundesliga|top-event|1)|wow)/.test(s))
  }
}

// ── Live ──────────────────────────────────────────────────────────────────────────────────────────
async function live() {
  const now = new Date()
  const old = await load((q) =>
    q
      .in('status', ['pre', 'in'])
      .gte('start_at', new Date(now.getTime() - 5 * 3600_000).toISOString())
      .lte('start_at', new Date(now.getTime() + 2 * 60_000).toISOString()),
  )
  const active = [...old.values()].filter((r) => r.time_known)
  if (!active.length) return { active: 0 }
  const jobs: Promise<SportGame[]>[] = []
  // ESPN ordnet nach dem Tag an der US-Ostküste
  for (const key of new Set(
    active.filter((r) => r.source === 'espn').map((r) => `${r.league}|${zoned(new Date(r.start_at), 'America/New_York').replaceAll('-', '')}`),
  )) {
    const [league, day] = key.split('|')
    jobs.push(getJson(`${ESPN}/${league}/scoreboard?dates=${day}`).then((d) => (d ? parseEspn(league, d) : [])))
  }
  if (active.some((r) => r.source === 'proa')) jobs.push(getJson(PROA_LIVE).then((d) => parseProaLive(d)))
  // FIBA liefert die Seite 4 Min lang aus dem Zwischenspeicher aus, öfter fragen bringt nichts
  if (now.getUTCMinutes() % 4 === 0)
    for (const event of new Set(active.filter((r) => r.source === 'fiba').map((r) => r.league)))
      jobs.push(getText(`${FIBA}/${event}/games`).then((h) => (h ? parseFiba(event, h) : [])))
  for (const e of WM_EVENTS) {
    const mine = active.filter((r) => r.league === e.key)
    if (mine.length)
      jobs.push(
        getText(e.sport1).then((html) => {
          const today = html ? parseSport1Teams(html) : null
          if (html && !today) console.error('Sport1: Seite nicht lesbar', e.sport1)
          return today ? mine.map((r) => withSport1(r, today, now)) : []
        }),
      )
  }
  const games = (await Promise.all(jobs)).flat()
  const rows = games
    .map((g) => withId(g, old))
    .filter((g) => old.has(g.id))
    .map((g) => {
      const o = old.get(g.id)!
      return { ...merge(o, g), broadcasts: o.broadcasts, tv_known: o.tv_known, stream_url: o.stream_url }
    })
  return { active: active.length, saved: await save(rows, old) }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Nur POST', { status: 405 })
  const { data } = await db.from('push_config').select('cron_key').eq('id', 1).single()
  if (!data || req.headers.get('x-cron-key') !== data.cron_key) return new Response('Nicht erlaubt', { status: 403 })
  const { data: mod } = await db.from('modules').select('enabled').eq('id', 'sport').maybeSingle()
  if (mod && !mod.enabled) return Response.json({ skipped: true })
  const body = await req.json().catch(() => ({}))
  try {
    if (body.action === 'live') return Response.json(await live())
    const source = body.source as SportGame['source']
    if (body.action === 'refresh' && ['espn', 'proa', 'fiba', 'wm'].includes(source)) return Response.json(await refresh(source))
    return Response.json({ error: 'Unbekannte Aktion' }, { status: 400 })
  } catch (e) {
    console.error(e)
    return Response.json({ error: e instanceof Error ? e.message : JSON.stringify(e) }, { status: 502 })
  }
})
