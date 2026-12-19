import { describe, expect, it, vi } from 'vitest'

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
