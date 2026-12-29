import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  keepSport1,
  matchesFor,
  parseSport1,
  sessionsFromSport1,
  splitWithoutHeadings,
  type StoredSession,
} from '../../../supabase/functions/_shared/dartsSport1.ts'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { roundName, sessionState, wallSession } = await import('./dartsStore')

// Seite von Sport1 am 29.12.2026 um 17:05 Uhr (nur der Teil mit den Ergebnissen): Bunting gegen van Barneveld läuft
const html = readFileSync('src/modules/darts/sport1.fixture.html', 'utf8')
const TITLE = 'Paddy Power World Darts Championship Day  16'
const DAY = '2026-12-29'
const open = (home: string, away: string) => ({ n: 0, home, away, home_score: null, away_score: null, live: null })
// so stand der Tag bei TheSportsDB: „Round Three“ und „Round Four“ statt Sessions
const planned: StoredSession[] = [
  {
    name: 'session',
    start: null,
    matches: [
      open('Cam Crabtree', 'Man Lok Leung'),
      open('Max Hopp', 'Dave Chisnall'),
      open('Stephen Bunting', 'Raymond van Barneveld'),
      open('Michael van Gerwen', 'Ryan Joyce'),
      open('Beau Greaves', 'Rob Cross'),
      open('Luke Littler', 'Cor Dekker'),
    ],
  },
]
const starts = (name: string) => (name === 'afternoon' ? '2026-12-29T12:30:00.000Z' : '2026-12-29T19:00:00.000Z')
const build = (page = html) => sessionsFromSport1(matchesFor(DAY, TITLE, planned, parseSport1(page)!), starts, new Map())
const dayOf = (sessions: StoredSession[]) => ({ id: '1', day: DAY, title: TITLE, venue: null, description: null, sessions: sessions as never })

describe('Dart von Sport1', () => {
  it('liest Namen, Zustand, Sätze und Flaggen', () => {
    const list = parseSport1(html)!
    expect(list.map((m) => m.status)).toEqual(['done', 'done', 'live', 'plan', 'plan', 'plan'])
    expect(list[2]).toMatchObject({
      home: 'Stephen Bunting',
      away: 'Raymond van Barneveld',
      score: { home: 1, away: 0 },
      homeFlag: 'gb-eng',
      awayFlag: 'nl',
      competition: 'Darts-WM',
    })
  })
  it('drei Spiele nachmittags, drei abends, mit dem offiziellen Beginn', () => {
    const [a, e] = build()
    expect([a.name, a.start, a.matches.length]).toEqual(['afternoon', starts('afternoon'), 3])
    expect([e.name, e.start, e.matches.map((m) => m.home)]).toEqual(['evening', starts('evening'), ['Michael van Gerwen', 'Beau Greaves', 'Luke Littler']])
    expect(a.matches[1]).toMatchObject({ home: 'Max Hopp', home_score: 2, away_score: 4 })
  })
  it('das laufende Spiel zählt, egal wie lange es dauert', () => {
    const d = dayOf(build())
    expect(sessionState(d, d.sessions[0], new Date('2026-12-29T18:45:00Z'))).toMatchObject({ live: true, now: 2 })
    expect(sessionState(d, d.sessions[1], new Date('2026-12-29T19:05:00Z')).live).toBe(false)
  })
  it('Wand am Werktag: erst der laufende Nachmittag, danach der Abend', () => {
    const now = new Date('2026-12-29T16:05:00Z')
    expect(wallSession([dayOf(build())], now)?.session.name).toBe('afternoon')
    const over = build()
    Object.assign(over[0].matches[2], { status: 'done', live: null, home_score: 4, away_score: 2 })
    expect(wallSession([dayOf(over)], now)?.session.name).toBe('evening')
  })
  it('Pause zwischen zwei Spielen: Session läuft weiter, das nächste ist dran', () => {
    const s = build()
    Object.assign(s[0].matches[2], { status: 'plan', live: null })
    const d = dayOf(s)
    expect(sessionState(d, d.sessions[0], new Date('2026-12-29T15:40:00Z'))).toMatchObject({ live: true, now: 2 })
  })
  it('Sport1 fällt aus: letzter Stand bleibt, Ergebnisse kommen von TheSportsDB', () => {
    const later = structuredClone(planned)
    // andere Reihenfolge der Spieler darf das Ergebnis nicht vertauschen
    Object.assign(later[0].matches[2], { home: 'Raymond van Barneveld', away: 'Stephen Bunting', home_score: 2, away_score: 4 })
    const kept = keepSport1(build(), later)!
    expect(kept[0].matches[2]).toMatchObject({ home: 'Stephen Bunting', home_score: 4, away_score: 2, live: null })
    expect(kept[0].matches[0].status).toBeUndefined()
    expect(kept.map((s) => s.matches.length)).toEqual([3, 3])
    expect(keepSport1(planned, later)).toBeNull()
  })
  it('geänderter Aufbau wird erkannt, ein Tag ohne Dart ist leer', () => {
    expect(parseSport1('<html>Fehler</html>')).toBeNull()
    expect(parseSport1(html.replaceAll('ui-set-competitor__name', 'neu'))).toBeNull()
    expect(parseSport1('<div class="sport1-ergebnisse-root"></div>')).toEqual([])
  })
  it('Spiele eines anderen Tages oder Turniers werden nicht übernommen', () => {
    const list = parseSport1(html)!
    expect(matchesFor('2026-12-30', TITLE, [], list)).toEqual([])
    expect(matchesFor(DAY, 'Players Championship 1', [], list)).toEqual([])
    expect(matchesFor(DAY, TITLE, [], list)).toHaveLength(6)
  })
  it('nur TheSportsDB ohne Überschriften: 6 WM-Spiele werden 3 + 3', () => {
    expect(splitWithoutHeadings(TITLE, planned, false).map((s) => [s.name, s.matches.length])).toEqual([
      ['afternoon', 3],
      ['evening', 3],
    ])
    expect(splitWithoutHeadings(TITLE, planned, true)).toBe(planned)
  })
  it('zwei Runden an einem Tag: keine Runde nennen', () => {
    expect(roundName('Tuesday December 29 · Round Three x 4 · Round Four x 2')).toBeNull()
    expect(roundName('Round Four x 6')).toBe('4. Runde')
    expect(roundName('Quarter-Finals')).toBe('Viertelfinale')
  })
})
