// Dart (Wunsch Jonathan 14.12.2026). Seit 29.12.2026 kommt der laufende Tag zuerst von Sport1 (_shared/dartsSport1.ts), denn
// TheSportsDB wird von Hand gepflegt; von dort kommen Turniername, Ort und die nächsten Tage, und sie springt ein, wenn Sport1 ausfällt.
// TheSportsDB: Spielplan der PDC-Turniere von TheSportsDB (freier Test-Schlüssel „123“, Liga 4554 „PDC Darts“).
// Pro Tag ein Eintrag mit Sessions („Afternoon Session (1230 GMT)“ / „Evening Session (1900 GMT)“) und Paarungen bzw. Ergebnissen
// in strResult. Die Function liest heute und die nächsten 6 Tage, zerlegt den Text und legt ihn in darts_days ab (Realtime).
//   POST { action: 'refresh' } + x-cron-key   (Cron darts-refresh, alle 5 Min tagsüber: heute immer, die nächsten Tage stündlich)
// Nationalität der Spieler (15.12.2026): searchplayers.php, pro Name einmal in darts_players gemerkt (unbekannt: nach 7 Tagen neu).
// verify_jwt aus, Schutz über push_config.cron_key. Keine Geheimnisse nötig.
import { toWin, wmStart } from '../_shared/dartsFormat.ts'
import {
  keepSport1,
  matchesFor,
  nameKey,
  parseSport1,
  sessionsFromSport1,
  splitWithoutHeadings,
  type Sport1Match,
  type StoredMatch,
  type StoredSession,
} from '../_shared/dartsSport1.ts'
import { adminClient } from '../_shared/http.ts'

const db = adminClient()
const API = 'https://www.thesportsdb.com/api/v1/json/123/eventsday.php'
const TZ = 'Europe/Berlin'
const DAYS_AHEAD = 6
const SPORT1 = 'https://www.sport1.de/live/darts-sport'
const PLAYER_API = 'https://www.thesportsdb.com/api/v1/json/123/searchplayers.php'
/** höchstens so viele Spieler pro Lauf nachschlagen (freier Schlüssel: ca. 30 Abfragen pro Minute) */
const LOOKUPS_PER_RUN = 15

/** Nationalität (TheSportsDB, englisch) → Code der Flaggen-Bibliothek flag-icons */
// prettier-ignore
const FLAGS: Record<string, string> = {
  england: 'gb-eng', scotland: 'gb-sct', wales: 'gb-wls', 'northern ireland': 'gb-nir', 'united kingdom': 'gb', 'great britain': 'gb',
  ireland: 'ie', 'republic of ireland': 'ie', netherlands: 'nl', 'the netherlands': 'nl', holland: 'nl', belgium: 'be', germany: 'de',
  austria: 'at', switzerland: 'ch', poland: 'pl', 'czech republic': 'cz', czechia: 'cz', hungary: 'hu', lithuania: 'lt', latvia: 'lv',
  estonia: 'ee', finland: 'fi', sweden: 'se', denmark: 'dk', norway: 'no', iceland: 'is', france: 'fr', spain: 'es', portugal: 'pt',
  italy: 'it', croatia: 'hr', slovenia: 'si', slovakia: 'sk', serbia: 'rs', romania: 'ro', bulgaria: 'bg', greece: 'gr', gibraltar: 'gi',
  ukraine: 'ua', russia: 'ru', australia: 'au', 'new zealand': 'nz', canada: 'ca', usa: 'us', 'united states': 'us',
  'united states of america': 'us', japan: 'jp', china: 'cn', 'hong kong': 'hk', philippines: 'ph', india: 'in', bahrain: 'bh',
  'south africa': 'za', brazil: 'br', argentina: 'ar', guyana: 'gy', 'isle of man': 'im', jersey: 'je', guernsey: 'gg',
  singapore: 'sg', malaysia: 'my', thailand: 'th', 'south korea': 'kr', korea: 'kr', taiwan: 'tw', 'chinese taipei': 'tw',
  luxembourg: 'lu', 'faroe islands': 'fo', kenya: 'ke', 'trinidad and tobago': 'tt', mexico: 'mx', chile: 'cl', israel: 'il',
}
const flagOf = (nationality: string | null) => (nationality ? (FLAGS[nationality.trim().toLowerCase()] ?? null) : null)

/** live = Satzstand eines laufenden Spiels (aus den Klammern bei „v“), sonst null */
type Match = StoredMatch
type Session = StoredSession
/** Turniertag ohne Spielstände: von TheSportsDB, sonst der gespeicherte */
type Base = { id: string; title: string; venue: string | null; description: string | null; planned: Session[] }
/** falls nur Sport1 den Tag kennt */
const WM_TITLE = 'PDC World Darts Championship'

const berlinDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/**
 * „1900 GMT“ / „19:00 BST“ an einem Tag → UTC-Zeitpunkt (GMT = UTC, BST = UTC+1). `prose` = Fließtext der Beschreibung:
 * dort zählt nur eine Zahl mit Zeitzone, sonst würde aus „The 2026 World Matchplay“ 20:26 Uhr (27.12.2026).
 */
function startOf(day: string, text: string, prose = false): string | null {
  const m = text.match(prose ? /\b(\d{1,2})[:.]?(\d{2})\s*(GMT|BST|UK)\b/i : /\b(\d{1,2})[:.]?(\d{2})\s*(GMT|BST|UK)?\b/i)
  if (!m) return null
  const offset = m[3]?.toUpperCase() === 'BST' ? 1 : 0
  const [y, mo, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d, Number(m[1]) - offset, Number(m[2]))).toISOString()
}

/**
 * Satzstand aus den Klammern eines laufenden Spiels: „(3-0 3-2 1-2)“ = Legs pro Satz → 2:0 Sätze (der letzte läuft noch).
 * Ein Satz zählt, sobald eine Seite 3 Legs hat und vorn liegt (WM-Format; bei Leg-Formaten ohne Sätze bleibt es bei 0:0).
 */
function liveOf(inner: string): { home: number; away: number } {
  let home = 0
  let away = 0
  for (const [, a, b] of inner.matchAll(/(\d+)\s*-\s*(\d+)/g)) {
    const h = Number(a)
    const w = Number(b)
    if (Math.max(h, w) >= 3 && h !== w) {
      if (h > w) home++
      else away++
    }
  }
  return { home, away }
}

/**
 * Eine Zeile „3 Gian van Veen 3-0 Fred Krueger (3-0 3-0 3-0)“, „7 Luke Humphries v Owen Bates (3-0 3-2)“ (läuft) oder
 * „2 Rob Cross v Derek Coulson“. Die Nummer vorn fehlt manchmal („Kevin Doets v Connor Scutt“, 20.12.2026): dann zählt die
 * Reihenfolge in der Session (`n` = 0, wird in sessionsOf gesetzt).
 */
function matchOf(line: string): Match | null {
  const inner = line.match(/\(([^)]*)\)\s*$/)?.[1] ?? null
  const clean = line.replace(/\s*\(.*\)\s*$/, '').trim()
  const result = clean.match(/^(?:(\d+)[.)]?\s+)?(\D.*?)\s+(\d+)\s*-\s*(\d+)\s+(\D.*)$/)
  if (result) return { n: Number(result[1] ?? 0), home: result[2], away: result[5], home_score: Number(result[3]), away_score: Number(result[4]), live: null }
  const plan = clean.match(/^(?:(\d+)[.)]?\s+)?(\D.*?)\s+(?:v|vs\.?)\s+(\D.*)$/i)
  if (plan)
    return { n: Number(plan[1] ?? 0), home: plan[2], away: plan[3], home_score: null, away_score: null, live: inner && /\d/.test(inner) ? liveOf(inner) : null }
  return null
}

/**
 * Die Quelle schreibt laufende Spiele manchmal schon mit Stand statt mit „v“ („Jack Drayton 2-2 Jeffrey de Graaf (…)“,
 * 20.12.2026). Ein Stand gilt nur als Ergebnis, wenn eine Seite die Satzzahl erreicht hat, die die anderen fertigen Spiele
 * des Tages haben (bzw. bei Gleichstand nie); sonst ist es der Zwischenstand eines laufenden Spiels.
 * Bei der WM steht die Satzzahl über die Runde fest (`need`, 27.12.2026: ab Runde 3 vier statt drei Sätze).
 */
function settleScores(sessions: Session[], need: number | null) {
  const done = sessions.flatMap((s) => s.matches).filter((m) => m.home_score !== null && m.away_score !== null && m.home_score !== m.away_score)
  const counts = new Map<number, number>()
  // knappe Ergebnisse (13-12) zählen nicht mit: beim World Matchplay entstehen sie in der Verlängerung
  for (const m of done.filter((x) => Math.abs(x.home_score! - x.away_score!) > 1)) {
    const w = Math.max(m.home_score!, m.away_score!)
    counts.set(w, (counts.get(w) ?? 0) + 1)
  }
  // häufigste Siegzahl (bei Gleichstand die größere)
  const target = need ?? [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null
  for (const m of sessions.flatMap((s) => s.matches)) {
    if (m.home_score === null || m.away_score === null) continue
    const tie = m.home_score === m.away_score
    if (tie || (target !== null && Math.max(m.home_score, m.away_score) < target)) {
      m.live = { home: m.home_score, away: m.away_score }
      m.home_score = null
      m.away_score = null
    }
  }
}

/** strResult (und zur Not die Beschreibung) in Sessions zerlegen */
function sessionsOf(day: string, result: string, description: string, title: string): Session[] {
  let sessions: Session[] = []
  let current: Session | null = null
  let headed = false
  for (const raw of result.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const head = line.match(/^(afternoon|evening|day|night)?\s*session\b(.*)$/i)
    if (head) {
      headed = true
      const kind = (head[1] ?? '').toLowerCase()
      current = { name: kind === 'afternoon' || kind === 'day' ? 'afternoon' : kind ? 'evening' : 'session', start: startOf(day, head[2]), matches: [] }
      sessions.push(current)
      continue
    }
    const m = matchOf(line)
    if (!m) continue
    if (!current) {
      // keine Überschrift: eine Session, Beginn aus der Beschreibung („Monday December 14 (1900 GMT)“)
      current = { name: 'session', start: startOf(day, description, true), matches: [] }
      sessions.push(current)
    }
    if (!m.n) m.n = current.matches.length + 1
    current.matches.push(m)
  }
  settleScores(sessions, toWin(title, description))
  sessions = splitWithoutHeadings(title, sessions, headed || !!sessions[0]?.start)
  // Session ohne Überschrift: nach der Uhrzeit benennen (vor 17 Uhr britisch = Nachmittag)
  for (const s of sessions) {
    if (s.name !== 'session') continue
    const hour = s.start ? new Date(s.start).getUTCHours() : 19
    s.name = hour < 16 ? 'afternoon' : 'evening'
  }
  for (const s of sessions) s.start ??= startOf(day, wmStart(title, s.name === 'afternoon') ?? '')
  return sessions
}

/** JSON mit sortierten Schlüsseln (jsonb aus der Datenbank kommt in anderer Reihenfolge zurück) */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`
  return JSON.stringify(v ?? null)
}

/** keine echten Namen: „Winner of Match 5“, „TBC“, „Qualifier“ */
const isPlayer = (name: string) => !/\d|winner|tbc|tba|qualifier|bye/i.test(name) && name.length > 3

/** Nationalität für noch unbekannte Spieler nachschlagen */
async function lookupPlayers(names: Set<string>) {
  const list = [...names].filter(isPlayer)
  if (!list.length) return 0
  const { data: known } = await db.from('darts_players').select('name, flag, checked_at').in('name', list)
  const weekAgo = Date.now() - 7 * 86400_000
  const skip = new Set((known ?? []).filter((k) => k.flag || Date.parse(k.checked_at) > weekAgo).map((k) => k.name))
  let done = 0
  for (const name of list.filter((n) => !skip.has(n)).slice(0, LOOKUPS_PER_RUN)) {
    const res = await fetch(`${PLAYER_API}?p=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8_000) }).catch(() => null)
    if (!res?.ok) continue
    const data = await res.json().catch(() => null)
    const players = ((data?.player ?? []) as Record<string, string | null>[]).filter((p) => p.strSport === 'Darts')
    const hit = players.find((p) => p.strPlayer?.toLowerCase() === name.toLowerCase()) ?? players[0]
    const nationality = hit?.strNationality?.trim() || null
    await db.from('darts_players').upsert({ name, nationality, flag: flagOf(nationality), checked_at: new Date().toISOString() })
    done++
    await new Promise((r) => setTimeout(r, 300))
  }
  return done
}

/** Heutige Spiele von Sport1, ein zweiter Versuch bei Aussetzern; null = gerade nicht zu bekommen */
async function loadSport1(): Promise<Sport1Match[] | null> {
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(`${SPORT1}?_=${Math.floor(Date.now() / 60_000)}`, { signal: AbortSignal.timeout(12_000) })
      if (res.ok) {
        const list = parseSport1(await res.text())
        if (!list) console.error('Sport1: Seite nicht lesbar, Aufbau geändert?')
        return list
      }
      console.error('Sport1', res.status)
    } catch (e) {
      console.error('Sport1', String(e))
    }
  }
  return null
}

/** Flaggen von Sport1 (stehen beim laufenden Turnier, sind verlässlicher als die Suche nach dem Namen) */
async function saveFlags(flags: Map<string, string>) {
  if (!flags.size) return
  const { data } = await db
    .from('darts_players')
    .select('name, flag')
    .in('name', [...flags.keys()])
  const known = new Map((data ?? []).map((p) => [p.name as string, p.flag as string | null]))
  const rows = [...flags].filter(([name, flag]) => known.get(name) !== flag).map(([name, flag]) => ({ name, flag, checked_at: new Date().toISOString() }))
  if (rows.length) await db.from('darts_players').upsert(rows)
}

async function refresh() {
  const names = new Set<string>()
  const now = new Date()
  const today = berlinDay(now)
  // heute bei jedem Lauf (alle 5 Min), die nächsten Tage nur einmal pro Stunde
  // nach Mitternacht auch noch den Vortag: lange Abende (ab Runde 3) enden manchmal erst dann
  const lateNight = berlinDay(new Date(now.getTime() - 3 * 3600_000)) !== today
  const days = [
    ...(lateNight ? [addDays(today, -1)] : []),
    today,
    ...(now.getUTCMinutes() < 5 ? Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i + 1)) : []),
  ]
  let saved = 0
  const sport1 = await loadSport1()
  const flags = new Map<string, string>()
  for (const day of days) {
    // TheSportsDB liefert über Cloudflare mit max-age=14400 aus: ohne eigenen Zusatz bekamen wir bis zu 4 Std alte Ergebnisse
    // (16.12.2026: drei Spiele fertig, im Board noch keins). Für heute darum pro Minute eine eigene Adresse.
    const fresh = day <= today ? `&_=${Math.floor(now.getTime() / 60_000)}` : ''
    const res = await fetch(`${API}?d=${day}&s=Darts${fresh}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
    const data = res?.ok ? await res.json().catch(() => null) : null
    const { data: before } = await db.from('darts_days').select('id, title, venue, description, sessions').eq('day', day)
    let bases: Base[] = ((data?.events ?? []) as Record<string, string | null>[])
      .filter((e) => e.idLeague === '4554')
      .map((e) => {
        const title = (e.strEvent ?? 'Dart').trim()
        // alle Zeilen („Tuesday December 15 · Round One x8“), die Runde steht meist in der zweiten (15.12.2026)
        const lines = (e.strDescriptionEN ?? '').split(/\r?\n/).map((l) => l.trim())
        return {
          id: String(e.idEvent),
          title,
          venue: e.strVenue ?? null,
          description: lines.filter(Boolean).join(' · ').slice(0, 200),
          planned: sessionsOf(day, e.strResult ?? '', e.strDescriptionEN ?? '', title),
        }
      })
    // TheSportsDB antwortet nicht oder kennt den Tag nicht mehr: mit dem gespeicherten Turnier weiter, Sport1 liefert die Spiele
    const wmToday = !!sport1 && matchesFor(day, WM_TITLE, [], sport1).length > 0
    if (!bases.length && (!data || wmToday))
      bases = (before ?? []).map((r) => ({
        id: String(r.id),
        title: r.title,
        venue: r.venue,
        description: r.description,
        planned: (r.sessions ?? []) as Session[],
      }))
    if (!bases.length && wmToday) bases = [{ id: `sport1-${day}`, title: WM_TITLE, venue: 'Alexandra Palace', description: '', planned: [] }]
    if (!data && !bases.length) continue
    const rows = bases.map(({ planned, ...base }) => {
      const { title } = base
      const today1 = sport1 ? matchesFor(day, title, planned, sport1) : []
      let sessions = planned
      if (today1.length) {
        const spelling = new Map(
          planned
            .flatMap((s) => s.matches)
            .flatMap((m) => [m.home, m.away])
            .map((n) => [nameKey(n), n]),
        )
        const start = (name: 'afternoon' | 'evening') =>
          startOf(day, wmStart(title, name === 'afternoon') ?? '') ?? planned.find((s) => s.name === name)?.start ?? null
        sessions = sessionsFromSport1(today1, start, spelling)
        for (const m of today1)
          for (const [name, flag] of [
            [m.home, m.homeFlag],
            [m.away, m.awayFlag],
          ] as const)
            if (flag) flags.set(spelling.get(nameKey(name)) ?? name, flag)
      } else {
        const old = (before ?? []).find((r) => String(r.id) === base.id)
        sessions = keepSport1((old?.sessions ?? []) as Session[], planned) ?? planned
      }
      return {
        ...base,
        day,
        sessions: sessions.map((s) => {
          for (const m of s.matches) names.add(m.home).add(m.away)
          return s
        }),
        fetched_at: new Date().toISOString(),
      }
    })
    // Nur schreiben, was sich geändert hat (16.12.2026): jede Schreibung schickt per Realtime ein Neuladen an alle Geräte,
    // bei Abfragen alle 5 Min wäre das unnötiger Egress.
    const key = (r: { title: unknown; venue: unknown; description: unknown; sessions: unknown }) => canonical([r.title, r.venue, r.description, r.sessions])
    const old = new Map((before ?? []).map((r) => [String(r.id), key(r)]))
    const changed = rows.filter((r) => old.get(r.id) !== key(r))
    // Tag ersetzen (abgesagte oder verschobene Einträge verschwinden)
    const gone = [...old.keys()].filter((id) => !rows.some((r) => r.id === id))
    if (gone.length) await db.from('darts_days').delete().in('id', gone)
    if (changed.length) {
      const { error } = await db.from('darts_days').upsert(changed)
      if (!error) saved += changed.length
    }
  }
  await db.from('darts_days').delete().lt('day', addDays(today, -1))
  await saveFlags(flags)
  const players = await lookupPlayers(names)
  return { saved, players, sport1: sport1?.length ?? null }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Nur POST', { status: 405 })
  const { data } = await db.from('push_config').select('cron_key').eq('id', 1).single()
  if (!data || req.headers.get('x-cron-key') !== data.cron_key) return new Response('Nicht erlaubt', { status: 403 })
  const { data: mod } = await db.from('modules').select('enabled').eq('id', 'dart').maybeSingle()
  if (mod && !mod.enabled) return Response.json({ skipped: true })
  try {
    return Response.json(await refresh())
  } catch (e) {
    console.error(e)
    return Response.json({ error: String(e) }, { status: 502 })
  }
})
