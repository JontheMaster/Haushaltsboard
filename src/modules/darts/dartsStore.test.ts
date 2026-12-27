import { describe, expect, it, vi } from 'vitest'
import { setsToWin } from '../../../supabase/functions/_shared/dartsFormat.ts'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { currentMatch, sessionState, settleByLive } = await import('./dartsStore')

// echte Daten vom 16.12.2026, 23 Uhr: Humphries 3:0 Sätze stand bei der Quelle noch als laufend da
const day = {
  id: '1',
  day: '2026-12-16',
  title: 'WM Day 6',
  venue: null,
  description: null,
  sessions: [
    {
      name: 'evening' as const,
      start: '2026-12-16T19:00:00.000Z',
      matches: [
        { n: 5, home: 'Karel Sedlacek', away: 'David Munyua', home_score: 3, away_score: 0, live: null },
        { n: 6, home: 'Raymond van Barneveld', away: 'Gemma Hayter', home_score: 3, away_score: 1, live: null },
        { n: 7, home: 'Luke Humphries', away: 'Owen Bates', home_score: null, away_score: null, live: { home: 3, away: 0 } },
        { n: 8, home: 'Niko Springer', away: 'Tom Bissell', home_score: null, away_score: null, live: null },
      ],
    },
  ],
}

describe('Dart: laufendes Spiel', () => {
  it('Satzstand mit genug Sätzen zählt als beendet, „jetzt“ springt weiter', () => {
    const s = settleByLive(day).sessions[0]
    expect(s.matches[2]).toMatchObject({ home_score: 3, away_score: 0, live: null })
    expect(currentMatch(s)).toBe(3)
  })
  it('laufendes Spiel mit 2:1 bleibt laufend', () => {
    const d = structuredClone(day)
    d.sessions[0].matches[2].live = { home: 2, away: 1 }
    const s = settleByLive(d).sessions[0]
    expect(s.matches[2].home_score).toBeNull()
    expect(currentMatch(s)).toBe(2)
  })
})

// 19.12.2026, Nachmittag: Spiele 1–3 fertig, Spiel 4 (Noppert) lange ohne Ergebnis bei der Quelle
const afternoon = {
  ...day,
  title: 'Paddy Power World Darts Championship Day 9',
  sessions: [
    {
      name: 'afternoon' as const,
      start: '2026-12-19T12:30:00.000Z',
      matches: [
        { n: 1, home: 'A', away: 'B', home_score: 3, away_score: 0, live: null },
        { n: 2, home: 'C', away: 'D', home_score: 3, away_score: 0, live: null },
        { n: 3, home: 'E', away: 'F', home_score: null, away_score: null, live: null },
        { n: 4, home: 'Danny Noppert', away: 'Brayden Hall', home_score: null, away_score: null, live: null },
      ],
    },
  ],
}

describe('Dart: Zeitgrenze, wenn die Quelle hinterherhinkt', () => {
  const s = afternoon.sessions[0]
  it('kurz nach Beginn von Spiel 3: Quelle stimmt, nichts „Ergebnis folgt“', () => {
    const st = sessionState(afternoon, s, new Date('2026-12-19T14:10:00Z'))
    expect(st).toMatchObject({ live: true, now: 2 })
    expect(st.over.size).toBe(0)
  })
  it('später: Spiel 3 nach der Zeit vorbei, „jetzt“ bei Spiel 4', () => {
    const st = sessionState(afternoon, s, new Date('2026-12-19T15:30:00Z'))
    expect(st.now).toBe(3)
    expect([...st.over]).toEqual([2])
  })
  it('nach dem Ende aller Spiele: nicht mehr live, alle ohne Ergebnis „Ergebnis folgt“', () => {
    const st = sessionState(afternoon, s, new Date('2026-12-19T17:00:00Z'))
    expect(st).toMatchObject({ live: false, now: -1 })
    expect([...st.over]).toEqual([2, 3])
  })
  it('vor Beginn: nichts', () => {
    expect(sessionState(afternoon, s, new Date('2026-12-19T12:00:00Z'))).toMatchObject({ live: false, now: -1 })
  })
})

// 27.12.2026: ab Runde 3 sind vier Sätze nötig, das Board sprang schon weiter, während Spiel 1 noch lief
const round3 = {
  ...day,
  title: 'Paddy Power World Darts Championship Round 3 Day 1',
  description: 'Round Three x 6',
  sessions: [
    {
      name: 'afternoon' as const,
      start: '2026-12-27T12:30:00.000Z',
      matches: [1, 2, 3].map((n) => ({ n, home: `H${n}`, away: `A${n}`, home_score: null as number | null, away_score: null as number | null, live: null as { home: number; away: number } | null })),
    },
  ],
}

describe('Dart: Satzzahl nach Runde', () => {
  it('liest die Runde aus Titel und Beschreibung', () => {
    const wm = 'Paddy Power World Darts Championship'
    expect(setsToWin(`${wm} Day 4`, 'Monday December 14 · Round One x8')).toBe(3)
    expect(setsToWin(`${wm} Round 2 Day 1`, null)).toBe(3)
    expect(setsToWin(`${wm} Round 3 Day 1`, 'Round Three x 6')).toBe(4)
    expect(setsToWin(`${wm} Round 4 Day 2`, null)).toBe(4)
    expect(setsToWin(`${wm} Quarter-Finals`, 'Quarter Finals x 4')).toBe(5)
    expect(setsToWin(`${wm} Semi Finals`, null)).toBe(6)
    expect(setsToWin(`${wm} Final`, null)).toBe(7)
    expect(setsToWin(`${wm} Day 4`, null)).toBeNull()
    expect(setsToWin('Premier League Darts Final', null)).toBeNull()
  })
  it('Runde 3: Spiel 1 darf nach 90 Minuten noch laufen, danach geht es weiter', () => {
    const s = round3.sessions[0]
    expect(sessionState(round3, s, new Date('2026-12-27T14:02:00Z'))).toMatchObject({ live: true, now: 0 })
    expect(sessionState(round3, s, new Date('2026-12-27T14:10:00Z')).now).toBe(1)
    expect(sessionState(round3, s, new Date('2026-12-27T17:00:00Z')).live).toBe(false)
  })
  it('Runde 3: 3:1 läuft noch, 4:1 ist beendet', () => {
    const d = structuredClone(round3)
    d.sessions[0].matches[0].live = { home: 3, away: 1 }
    expect(settleByLive(d).sessions[0].matches[0].home_score).toBeNull()
    d.sessions[0].matches[0].live = { home: 4, away: 1 }
    expect(settleByLive(d).sessions[0].matches[0].home_score).toBe(4)
  })
})
