// Dart (Wunsch Jonathan 14.12.2026): Spielplan der PDC-Turniere von TheSportsDB (freier Test-Schlüssel „123“, Liga 4554 „PDC Darts“).
// Pro Tag ein Eintrag mit Sessions („Afternoon Session (1230 GMT)“ / „Evening Session (1900 GMT)“) und Paarungen bzw. Ergebnissen
// in strResult. Die Function liest heute und die nächsten 6 Tage, zerlegt den Text und legt ihn in darts_days ab (Realtime).
//   POST { action: 'refresh' } + x-cron-key   (Cron darts-refresh, alle 15 Min tagsüber)
// Nationalität der Spieler (15.12.2026): searchplayers.php, pro Name einmal in darts_players gemerkt (unbekannt: nach 7 Tagen neu).
// verify_jwt aus, Schutz über push_config.cron_key. Keine Geheimnisse nötig.
import { adminClient } from '../_shared/http.ts'

const db = adminClient()
const API = 'https://www.thesportsdb.com/api/v1/json/123/eventsday.php'
const TZ = 'Europe/Berlin'
const DAYS_AHEAD = 6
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

type Match = { n: number; home: string; away: string; home_score: number | null; away_score: number | null }
type Session = { name: 'afternoon' | 'evening' | 'session'; start: string | null; matches: Match[] }

const berlinDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** „1900 GMT“ / „19:00 BST“ an einem Tag → UTC-Zeitpunkt (GMT = UTC, BST = UTC+1) */
function startOf(day: string, text: string): string | null {
  const m = text.match(/\b(\d{1,2})[:.]?(\d{2})\s*(GMT|BST|UK)?\b/i)
  if (!m) return null
  const offset = m[3]?.toUpperCase() === 'BST' ? 1 : 0
  const [y, mo, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d, Number(m[1]) - offset, Number(m[2]))).toISOString()
}

/** Eine Zeile „3 Gian van Veen 3-0 Fred Krueger (3-0 3-0 3-0)“ oder „2 Rob Cross v Derek Coulson“ */
function matchOf(line: string): Match | null {
  const clean = line.replace(/\s*\(.*\)\s*$/, '').trim()
  const result = clean.match(/^(\d+)[.)]?\s+(.+?)\s+(\d+)\s*-\s*(\d+)\s+(.+)$/)
  if (result) return { n: Number(result[1]), home: result[2], away: result[5], home_score: Number(result[3]), away_score: Number(result[4]) }
  const plan = clean.match(/^(\d+)[.)]?\s+(.+?)\s+(?:v|vs\.?)\s+(.+)$/i)
  if (plan) return { n: Number(plan[1]), home: plan[2], away: plan[3], home_score: null, away_score: null }
  return null
}

/** strResult (und zur Not die Beschreibung) in Sessions zerlegen */
function sessionsOf(day: string, result: string, description: string): Session[] {
  const sessions: Session[] = []
  let current: Session | null = null
  for (const raw of result.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const head = line.match(/^(afternoon|evening|day|night)?\s*session\b(.*)$/i)
    if (head) {
      const kind = (head[1] ?? '').toLowerCase()
      current = { name: kind === 'afternoon' || kind === 'day' ? 'afternoon' : kind ? 'evening' : 'session', start: startOf(day, head[2]), matches: [] }
      sessions.push(current)
      continue
    }
    const m = matchOf(line)
    if (!m) continue
    if (!current) {
      // keine Überschrift: eine Session, Beginn aus der Beschreibung („Monday December 14 (1900 GMT)“)
      current = { name: 'session', start: startOf(day, description), matches: [] }
      sessions.push(current)
    }
    current.matches.push(m)
  }
  // Session ohne Überschrift: nach der Uhrzeit benennen (vor 17 Uhr britisch = Nachmittag)
  for (const s of sessions) {
    if (s.name !== 'session') continue
    const hour = s.start ? new Date(s.start).getUTCHours() : 19
    s.name = hour < 16 ? 'afternoon' : 'evening'
  }
  return sessions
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

async function refresh() {
  const names = new Set<string>()
  const today = berlinDay(new Date())
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => addDays(today, i))
  let saved = 0
  for (const day of days) {
    const res = await fetch(`${API}?d=${day}&s=Darts`, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) continue
    const data = await res.json().catch(() => null)
    const events = ((data?.events ?? []) as Record<string, string | null>[]).filter((e) => e.idLeague === '4554')
    const rows = events.map((e) => {
      // alle Zeilen („Tuesday December 15 · Round One x8“), die Runde steht meist in der zweiten (15.12.2026)
      const description = (e.strDescriptionEN ?? '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .join(' · ')
      return {
        id: String(e.idEvent),
        day,
        title: (e.strEvent ?? 'Dart').trim(),
        venue: e.strVenue ?? null,
        description: description.slice(0, 200),
        sessions: sessionsOf(day, e.strResult ?? '', e.strDescriptionEN ?? '').map((s) => {
          for (const m of s.matches) names.add(m.home).add(m.away)
          return s
        }),
        fetched_at: new Date().toISOString(),
      }
    })
    // Tag ersetzen (abgesagte oder verschobene Einträge verschwinden)
    await db
      .from('darts_days')
      .delete()
      .eq('day', day)
      .not('id', 'in', `(${rows.map((r) => r.id).join(',') || '0'})`)
    if (rows.length) {
      const { error } = await db.from('darts_days').upsert(rows)
      if (!error) saved += rows.length
    }
  }
  await db.from('darts_days').delete().lt('day', addDays(today, -1))
  const players = await lookupPlayers(names)
  return { saved, players }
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
