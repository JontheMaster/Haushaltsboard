import { describe, expect, it, vi } from 'vitest'
import { toWin } from '../../../supabase/functions/_shared/dartsFormat.ts'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { currentMatch, eventName, nextSession, sessionState, settleByLive, wallSession } = await import('./dartsStore')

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
    expect(toWin(`${wm} Day 4`, 'Monday December 14 · Round One x8')).toBe(3)
    expect(toWin(`${wm} Round 2 Day 1`, null)).toBe(3)
    expect(toWin(`${wm} Round 3 Day 1`, 'Round Three x 6')).toBe(4)
    expect(toWin(`${wm} Round 4 Day 2`, null)).toBe(4)
    expect(toWin(`${wm} Quarter-Finals`, 'Quarter Finals x 4')).toBe(5)
    expect(toWin(`${wm} Semi Finals`, null)).toBe(6)
    expect(toWin(`${wm} Final`, null)).toBe(7)
    expect(toWin(`${wm} Day 4`, null)).toBeNull()
    expect(toWin(`${wm} Final`, 'After the semi-finals two players remain in the final')).toBe(7)
    expect(toWin('BetMGM Premier League Night 1', 'Quarter Finals')).toBeNull()
    expect(toWin('Betfred World Matchplay Day 7', 'Quarter-Finals x2, Best of 31 Legs')).toBe(16)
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

/** Tag mit Nachmittag (13:30) und Abend (20:00, bzw. 20:30) in Berlin, noch ohne Ergebnisse */
const open = (day: string, title: string, afternoon: number, evening: number, eveningStart = '19:00') => {
  const ms = (n: number) => Array.from({ length: n }, (_, i) => ({ n: i + 1, home: `H${i}`, away: `A${i}`, home_score: null as number | null, away_score: null as number | null, live: null }))
  return {
    id: day, day, title: `Paddy Power World Darts Championship ${title}`, venue: null, description: null,
    sessions: [
      ...(afternoon ? [{ name: 'afternoon' as const, start: `${day}T12:30:00.000Z`, matches: ms(afternoon) }] : []),
      { name: 'evening' as const, start: `${day}T${eveningStart}:00.000Z`, matches: ms(evening) },
    ],
  }
}
const shown = (d: ReturnType<typeof open>, at: string) => wallSession([d], new Date(at))?.session.name ?? null

describe('Dart: Zeitfenster der Wand passt sich der Runde an', () => {
  // Sonntag, 27.12.2026: drei Spiele bis vier Sätze
  const r3 = open('2026-12-27', 'Round 3 Day 1', 3, 3)
  it('Nachmittag bleibt nach 17 Uhr, solange gespielt wird, danach kommt der Abend', () => {
    expect(shown(r3, '2026-12-27T15:30:00Z')).toBe('afternoon')
    expect(shown(r3, '2026-12-27T16:20:00Z')).toBe('afternoon')
    expect(shown(r3, '2026-12-27T17:00:00Z')).toBe('evening')
  })
  it('Abend bleibt nach 23 Uhr und über Mitternacht, solange gespielt wird', () => {
    expect(shown(r3, '2026-12-27T22:30:00Z')).toBe('evening')
    expect(shown(r3, '2026-12-27T23:10:00Z')).toBe('evening')
    expect(nextSession([r3], new Date('2026-12-27T23:10:00Z'))?.session.name).toBe('evening')
    expect(shown(r3, '2026-12-27T23:30:00Z')).toBeNull()
  })
  it('sind alle Ergebnisse da, verschwindet die Kachel nach 23 Uhr', () => {
    const d = structuredClone(r3)
    for (const m of d.sessions[1].matches) Object.assign(m, { home_score: 4, away_score: 1 })
    expect(shown(d, '2026-12-27T21:30:00Z')).toBe('evening')
    expect(shown(d, '2026-12-27T22:30:00Z')).toBeNull()
  })
  it.each([
    ['Runde 3', r3, 95],
    ['Viertelfinale', open('2027-01-01', 'Quarter Finals', 2, 2), 115],
    ['Halbfinale', open('2027-01-02', 'Semi Finals', 0, 2), 135],
    ['Finale', open('2027-01-03', 'Final', 0, 1), 155],
  ])('%s: das erste Spiel hat genug Zeit', (_, d, minutes) => {
    const s = d.sessions[d.sessions.length - 1]
    const at = (min: number) => sessionState(d, s, new Date(Date.parse(s.start) + min * 60_000))
    expect(at(minutes - 1)).toMatchObject({ live: true, now: 0 })
    expect(at(minutes + 1).now).not.toBe(0)
  })
  it('späte Runden stehen im Titel', () => {
    expect(eventName('Paddy Power World Darts Championship Quarter Finals')).toBe('WM · Viertelfinale')
    expect(eventName('Paddy Power World Darts Championship Semi Finals')).toBe('WM · Halbfinale')
    expect(eventName('Paddy Power World Darts Championship Final')).toBe('WM · Finale')
    expect(eventName('Paddy Power World Darts Championship Round 3 Day 1')).toBe('WM · 3. Runde')
    expect(eventName('Betfred World Matchplay Day 7')).toBe('World Matchplay · Tag 7')
  })
})
