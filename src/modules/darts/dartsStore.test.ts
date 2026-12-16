import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { currentMatch, settleByLive } = await import('./dartsStore')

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
