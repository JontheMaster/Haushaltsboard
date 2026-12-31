import { describe, expect, it } from 'vitest'
import { lastName, widgetGames } from '../../../supabase/functions/_shared/widgetSport.ts'
import type { SportGame } from '../../../supabase/functions/_shared/sport.ts'

const team = (id: string, name: string) => ({ id, name, logo: null, flag: null })
const game = (o: Partial<SportGame>): SportGame => ({
  id: '1',
  source: 'proa',
  league: '',
  sport: 'basketball',
  comp: 'ProA',
  round: null,
  start_at: '2026-12-27T14:30:00Z',
  time_known: true,
  follows: ['bb-nuernberg'],
  home: team('447', 'Nürnberg Falcons'),
  away: team('488', 'MLP Academics Heidelberg'),
  home_score: 57,
  away_score: 58,
  status: 'in',
  clock: '4. Viertel 5:35',
  details: {},
  ...o,
})
const match = (
  n: number,
  home: string,
  away: string,
  a: number | null = null,
  b: number | null = null,
  live: { home: number; away: number } | null = null,
) => ({
  n,
  home,
  away,
  home_score: a,
  away_score: b,
  live,
})
const wm = {
  id: 'd',
  day: '2026-12-27',
  title: 'Paddy Power World Darts Championship Round 3 Day 1',
  venue: null,
  description: 'Round Three x 6',
  sessions: [
    {
      name: 'afternoon' as const,
      start: '2026-12-27T12:30:00.000Z',
      matches: [
        match(1, 'A Wattimena', 'B Gawlas', 4, 2),
        match(2, 'C Dekker', 'D Doets', 4, 1),
        match(3, 'Callan Rydz', 'Rob Cross', null, null, { home: 1, away: 2 }),
      ],
    },
    { name: 'evening' as const, start: '2026-12-27T19:00:00.000Z', matches: [match(4, 'Martin Schindler', 'Krzysztof Ratajski')] },
  ],
}
const follow = ['bb-nuernberg', 'bb-bayreuth', 'fb-de']
const now = new Date('2026-12-27T16:00:00Z')

describe('Sport im Widget', () => {
  it('zeigt Handball und Eishockey mit eigenem Symbol und unserem Team', () => {
    const now = new Date('2027-01-13T20:00:00Z')
    const g = game({
      sport: 'handball',
      comp: 'Handball-WM',
      start_at: '2027-01-13T19:30:00Z',
      follows: ['hb-de'],
      home: team('GER', 'Deutschland'),
      away: team('TUN', 'Tunesien'),
      home_score: 12,
      away_score: 9,
      clock: null,
    })
    expect(widgetGames([g], ['hb-de'], [], now)[0]).toMatchObject({ kind: 'handball', state: 'live', score: '12:9', team: 'de', result: 'won' })
    expect(widgetGames([g], ['fb-de'], [], now)).toHaveLength(0)
  })

  it('laufende zuerst, dann kommende, dann Ergebnisse', () => {
    const done = game({
      status: 'post',
      start_at: '2026-12-27T14:00:00Z',
      follows: ['bb-bayreuth'],
      home: team('425', 'x'),
      away: team('444', 'y'),
      home_score: 85,
      away_score: 81,
    })
    const rows = widgetGames([done, game({})], follow, [wm], now)
    expect(rows.map((r) => [r.state, r.time, r.title, r.score])).toEqual([
      ['live', '15:30', 'Nürnberg – Heidelberg', '57:58'],
      ['live', '13:30', 'Rydz – Cross', '1:2'],
      ['next', '20:00', 'Dart-WM, 3. Runde', null],
      ['done', '15:00', 'Bayreuth – Essen', '85:81'],
    ])
  })
  it('lässt fremde, verlegte, morgige und hängen gebliebene Spiele weg', () => {
    const rest = [
      game({ follows: ['bb-de'] }),
      game({ status: 'off' }),
      game({ status: 'pre', start_at: '2026-12-28T14:00:00Z' }),
      game({ status: 'in', start_at: '2026-12-27T08:00:00Z' }),
      game({ status: 'pre', time_known: false }),
    ]
    expect(widgetGames(rest, follow, [], now)).toEqual([])
  })
  it('zeigt vor dem Anpfiff keinen Stand, auch wenn die Quelle 0:0 liefert', () => {
    expect(widgetGames([game({ status: 'pre', start_at: '2026-12-27T18:00:00Z', home_score: 0, away_score: 0 })], follow, [], now)[0]).toMatchObject({
      state: 'next',
      time: '19:00',
      score: null,
    })
  })
  it('Nachnamen mit Zusatz', () => {
    expect(['Raymond van Barneveld', 'Mike De Decker', 'Luke Littler', 'Cher'].map(lastName)).toEqual(['van Barneveld', 'De Decker', 'Littler', 'Cher'])
  })
})

describe('eure Mannschaft', () => {
  const one = (o: Partial<SportGame>, f = follow) => widgetGames([game(o)], f, [], now)[0]
  it('weiß, wie es für euch steht, daheim und auswärts', () => {
    expect(one({})).toMatchObject({ team: 'nuernberg', result: 'lost' })
    expect(one({ home: team('488', 'MLP Academics Heidelberg'), away: team('447', 'Nürnberg Falcons') })).toMatchObject({ result: 'won' })
    expect(one({ home_score: 60, away_score: 60 })).toMatchObject({ result: 'draw' })
  })
  it('hat vor dem Spiel noch kein Ergebnis und bei fremden Teams keine Farben', () => {
    expect(one({ status: 'pre', start_at: '2026-12-27T19:00:00Z' })).toMatchObject({ team: 'nuernberg', result: null })
    expect(one({ follows: ['turnier'] }, ['turnier'])).toMatchObject({ team: null, result: null })
  })
})
