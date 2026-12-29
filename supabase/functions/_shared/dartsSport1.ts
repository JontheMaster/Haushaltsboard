// Dart von Sport1 (29.12.2026, Wunsch Jonathan: zuverlässiger). Die Seite sport1.de/live/darts-sport zeigt alle Spiele von heute mit
// Zustand (geplant, läuft, fertig), Satzstand und „Best of N“. TheSportsDB wird von Hand gepflegt und änderte ständig das Format
// (29.12.2026: „Round Three“ statt „Afternoon Session“, keine Ergebnisse). Darum gilt für heute zuerst Sport1; TheSportsDB liefert
// Turniername, Ort und die nächsten Tage und springt ein, wenn Sport1 nicht antwortet.
// Reine Rechnung ohne Imports, damit die Tests (src/modules/darts/dartsSport1.test.ts) sie nutzen können.

export type Status = 'plan' | 'live' | 'done'
export type Sport1Match = {
  competition: string
  /** geplanter Beginn (UTC); nur ein Richtwert von Sport1, wird nicht angezeigt */
  start: string
  status: Status
  home: string
  away: string
  score: { home: number; away: number } | null
  /** Flaggen-Codes von flag-icons, null = unbekannt */
  homeFlag: string | null
  awayFlag: string | null
}
export type StoredMatch = {
  n: number
  home: string
  away: string
  home_score: number | null
  away_score: number | null
  live: { home: number; away: number } | null
  /** nur wenn Sport1 den Zustand gerade kennt: dann zählt er statt der Zeitgrenze (sessionState) */
  status?: Status
}
export type StoredSession = { name: 'afternoon' | 'evening' | 'session'; start: string | null; matches: StoredMatch[]; source?: 'sport1' }

/** Sport1 nutzt für Großbritannien eigene Kürzel */
const GB: Record<string, string> = {
  en: 'gb-eng',
  eng: 'gb-eng',
  sct: 'gb-sct',
  sco: 'gb-sct',
  sc: 'gb-sct',
  wls: 'gb-wls',
  wal: 'gb-wls',
  wa: 'gb-wls',
  nir: 'gb-nir',
  ni: 'gb-nir',
}
const flagCode = (code: string | undefined) => {
  const c = code?.toLowerCase() ?? ''
  // „ni“ und „sc“ wären sonst Nicaragua und die Seychellen
  return GB[c] ?? (/^[a-z]{2}$|^gb-[a-z]{3}$/.test(c) ? c : null)
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", '#039': "'", '#8217': '’', nbsp: ' ' }
const text = (s: string) => s.replace(/&(#?\w+);/g, (all, e: string) => ENTITIES[e] ?? all).trim()
/** „van Barneveld, Raymond“ → „Raymond van Barneveld“ */
const fullName = (s: string) => {
  const [last, first] = text(s).split(/,\s*/)
  return first ? `${first} ${last}` : last
}

/** Vergleich ohne Akzente, Satzzeichen und Reihenfolge der Namensteile */
export const nameKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’.]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .sort()
    .join(' ')
const pairKey = (m: { home: string; away: string }) => [nameKey(m.home), nameKey(m.away)].sort().join(' | ')

/** Alle Spiele der Seite; null = Seite nicht lesbar (Aufbau geändert), leeres Feld = heute kein Dart */
export function parseSport1(html: string): Sport1Match[] | null {
  if (!html.includes('sport1-ergebnisse-root')) return null
  // Beginn mit Datum steht nur in den strukturierten Daten, in derselben Reihenfolge wie die Karten
  const events: { name: string; start: string }[] = []
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      for (const e of JSON.parse(json)['@graph'] ?? []) if (e['@type'] === 'SportsEvent') events.push({ name: String(e.name), start: String(e.startDate) })
    } catch {
      // andere strukturierte Daten der Seite
    }
  }
  const cards = html.split('<div class="ui-set-card">')
  if (cards.length === 1) return events.length ? null : []
  const matches: Sport1Match[] = []
  let competition = ''
  for (const [i, part] of cards.entries()) {
    if (i > 0) {
      const status = part.match(/class="ui-set ui-set--(\w+)/)?.[1]
      const names = [...part.matchAll(/ui-set-competitor__name[^"]*">([^<]+)</g)].map((m) => m[1])
      const flags = [...part.matchAll(/\/flags\/([\w-]+)\//g)].map((m) => m[1])
      const scores = [...part.matchAll(/ui-set-info__result-score">(\d+)</g)].map((m) => Number(m[1]))
      const at = events.findIndex((e) => names.length >= 2 && text(e.name) === `${text(names[0])} - ${text(names[1])}`)
      if (names.length >= 2 && at >= 0 && !Number.isNaN(Date.parse(events[at].start))) {
        const score = scores.length >= 2 ? { home: scores[0], away: scores[1] } : null
        matches.push({
          competition,
          start: new Date(events[at].start).toISOString(),
          status: status === 'live' ? 'live' : status === 'post' && score ? 'done' : 'plan',
          home: fullName(names[0]),
          away: fullName(names[1]),
          score,
          homeFlag: flagCode(flags[0]),
          awayFlag: flagCode(flags[1]),
        })
        // zweimal dieselbe Paarung an einem Tag: jede Karte bekommt ihren eigenen Beginn
        events.splice(at, 1)
      }
    }
    const heads = [...part.matchAll(/ui-section-header__title">([^<]+)</g)]
    if (heads.length) competition = text(heads[heads.length - 1][1])
  }
  // Karten da, aber keine lesbar: Aufbau hat sich geändert
  return matches.length ? matches : null
}

const isWm = (s: string) => /world darts championship|darts-wm/i.test(s)
const berlin = (iso: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  )
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }
}
/** Abend-Sessions beginnen hier frühestens um 19 Uhr, das letzte Nachmittagsspiel spätestens gegen 17:30 */
const EVENING_HOUR = 18

/** Die Spiele von Sport1, die zu diesem Turniertag gehören (gleiche Paarungen, sonst WM zu WM, sonst das einzige Turnier) */
export function matchesFor(day: string, title: string, planned: StoredSession[], all: Sport1Match[]): Sport1Match[] {
  // Spiele nach Mitternacht (bis 3 Uhr) gehören zum Abend davor
  const today = all.filter((m) => berlin(new Date(Date.parse(m.start) - 3 * 3600_000).toISOString()).day === day)
  const names = [...new Set(today.map((m) => m.competition))]
  const keys = new Set(planned.flatMap((s) => s.matches).map(pairKey))
  const hits = names.map((c) => ({ c, n: today.filter((m) => m.competition === c && keys.has(pairKey(m))).length })).sort((a, b) => b.n - a.n)
  const pick = hits[0]?.n ? hits[0].c : isWm(title) ? names.find(isWm) : !keys.size && names.length === 1 && !isWm(names[0]) ? names[0] : undefined
  return today.filter((m) => m.competition === pick).sort((a, b) => a.start.localeCompare(b.start))
}

/** Sessions aus den Spielen von Sport1; `startOf` = üblicher bzw. gemeldeter Beginn der Session, `known` = Schreibweise der Namen */
export function sessionsFromSport1(
  list: Sport1Match[],
  startOf: (name: 'afternoon' | 'evening') => string | null,
  known: Map<string, string>,
): StoredSession[] {
  const sessions: StoredSession[] = []
  list.forEach((m, i) => {
    const hour = berlin(m.start).hour
    const name = hour >= EVENING_HOUR || hour < 3 ? 'evening' : 'afternoon'
    let s = sessions.find((x) => x.name === name)
    if (!s) {
      const official = startOf(name)
      // gemeldeter Beginn nur, wenn er zum ersten Spiel passt
      const near = official && Math.abs(Date.parse(m.start) - Date.parse(official)) <= 90 * 60_000
      sessions.push((s = { name, start: near ? official : m.start, matches: [], source: 'sport1' }))
    }
    const done = m.status === 'done'
    s.matches.push({
      n: i + 1,
      home: known.get(nameKey(m.home)) ?? m.home,
      away: known.get(nameKey(m.away)) ?? m.away,
      home_score: done ? m.score!.home : null,
      away_score: done ? m.score!.away : null,
      live: m.status === 'live' ? (m.score ?? { home: 0, away: 0 }) : null,
      status: m.status,
    })
  })
  return sessions
}

/**
 * Sport1 antwortet nicht oder zeigt den Tag nicht mehr (nach Mitternacht): der letzte Stand von Sport1 bleibt, offene Spiele
 * bekommen das Ergebnis von TheSportsDB, sobald es da ist. Ohne `status` gilt wieder die Zeitgrenze.
 */
export function keepSport1(before: StoredSession[], planned: StoredSession[]): StoredSession[] | null {
  if (!before.some((s) => s.source === 'sport1')) return null
  const results = new Map(planned.flatMap((s) => s.matches).map((m) => [pairKey(m), m]))
  return before.map((s) => ({
    ...s,
    matches: s.matches.map(({ status: _alt, ...m }) => {
      if (m.home_score !== null) return m
      const r = results.get(pairKey(m))
      if (!r || r.home_score === null) return m
      const same = nameKey(r.home) === nameKey(m.home)
      return { ...m, home_score: same ? r.home_score : r.away_score, away_score: same ? r.away_score : r.home_score, live: null }
    }),
  }))
}

/**
 * TheSportsDB ohne Session-Überschriften (29.12.2026: nur „Round Three“/„Round Four“): WM-Tage ab 4 Spielen haben immer zwei
 * Sessions, die Spiele stehen in Reihenfolge, also Hälfte nachmittags, Hälfte abends (6 → 3 + 3, 8 → 4 + 4, Viertelfinale 2 + 2).
 */
export function splitWithoutHeadings(title: string, sessions: StoredSession[], headed: boolean): StoredSession[] {
  if (headed || !isWm(title) || sessions.length !== 1 || sessions[0].matches.length < 4) return sessions
  const all = sessions[0].matches.map((m, i) => ({ ...m, n: i + 1 }))
  const half = Math.ceil(all.length / 2)
  return [
    { name: 'afternoon', start: null, matches: all.slice(0, half) },
    { name: 'evening', start: null, matches: all.slice(half) },
  ]
}
