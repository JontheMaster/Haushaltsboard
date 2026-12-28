import { describe, expect, it } from 'vitest'
import {
  berlinToIso,
  channelsOf,
  parseEspn,
  parseFiba,
  parseProaLive,
  parseProaPlan,
  parseTvList,
  quarterText,
  tvRowMatches,
} from '../../../supabase/functions/_shared/sport.ts'
import { canWatch, dayGames, followed, goalLines, nextGames, shortDay, sortGames, wallGames, winner, type Game } from './logic'
import { phoneStream, providersOf, tvOrder, tvProvider } from './providers'

const team = (id: string) => ({ id, name: id, logo: null, flag: null })
const game = (p: Partial<Game>): Game => ({
  id: 'x',
  source: 'espn',
  league: 'uefa.champions',
  sport: 'football',
  comp: 'Champions League',
  round: null,
  start_at: '2027-01-20T20:00:00.000Z',
  time_known: true,
  follows: ['fb-cl-de'],
  home: team('A'),
  away: team('B'),
  home_score: null,
  away_score: null,
  status: 'pre',
  clock: null,
  details: {},
  broadcasts: [],
  tv_known: false,
  stream_url: null,
  watch_choice: null,
  ended_at: null,
  ...p,
})
const at = (iso: string) => new Date(iso)
const ids = (g: Game[]) => g.map((x) => x.id)

describe('Quellen', () => {
  it('ESPN: Bayern mit Toren, aberkannte Tore und fremde Spiele fehlen', () => {
    const c = (id: string, name: string, homeAway: string, score: string) => ({
      homeAway,
      score,
      team: { id, abbreviation: name.slice(0, 3), displayName: name },
    })
    const event = (id: string, h: string[], a: string[], type: object) => ({
      id,
      date: '2027-01-20T20:00Z',
      season: { slug: 'league-phase' },
      competitions: [
        {
          competitors: [c(h[0], h[1], 'home', '1'), c(a[0], a[1], 'away', '2')],
          status: { displayClock: "67'", type },
          details: [
            { scoringPlay: true, team: { id: '132' }, clock: { displayValue: "23'" }, penaltyKick: true, athletesInvolved: [{ displayName: 'Harry Kane' }] },
            { scoringPlay: false, team: { id: '132' }, clock: { displayValue: "30'" } },
          ],
        },
      ],
    })
    const live = { name: 'STATUS_SECOND_HALF', state: 'in' }
    const [g, ...rest] = parseEspn('uefa.champions', {
      events: [event('1', ['360', 'Manchester United'], ['132', 'Bayern Munich'], live), event('2', ['1', 'X'], ['2', 'Y'], live)],
    })
    expect(rest).toEqual([])
    expect(g).toMatchObject({ id: 'espn:1', follows: ['fb-bayern'], home_score: 1, away_score: 2, status: 'in', clock: "67'", round: 'Ligaphase' })
    expect(g.away.name).toBe('FC Bayern')
    expect(g.details.goals).toEqual([{ side: 'away', player: 'Kane', minute: "23'", pen: true }])
  })

  it('ProA: Live-Datei und Spielplan ergeben dieselbe Kennung', () => {
    const [live] = parseProaLive([
      {
        g: '7',
        l: 'a',
        d: '27.12.2026',
        s: '15:00',
        q: 'Q3',
        t: '01:49',
        t1: '425',
        t2: '444',
        c1: 'Medikamente',
        c2: 'ETB',
        p1: '59',
        p2: '61',
        top1: { name: 'Davis', points: '22' },
      },
      { g: '8', l: 'b', d: '27.12.2026', s: '15:00', q: 'Q3', t1: '425', t2: '1' },
    ])
    expect(live).toMatchObject({
      status: 'in',
      clock: '3. Viertel 1:49',
      home_score: 59,
      away_score: 61,
      start_at: '2026-12-27T14:00:00.000Z',
      follows: ['bb-bayreuth'],
    })
    expect(live.details.top).toEqual([{ side: 'home', name: 'Davis', points: 22 }])
    const [plan] = parseProaPlan(
      '<tr class="myteam-table myteam-425 myteam-444"><td>So 27.12.2026</td><td>15:00</td><td>Bayreuth</td><td>ETB</td><td><a href="/g/7">100:77</a></td></tr>',
    )
    expect(plan).toMatchObject({ id: live.id, status: 'post', home_score: 100 })
    // dieselbe Saison auch nach Neujahr
    expect(parseProaLive([{ g: '9', l: 'a', d: '10.01.2027', s: '15:00', q: 'Q0', t1: '425', t2: '444' }])[0].id).toBe(live.id)
  })

  it('Viertel als Text', () => {
    expect(quarterText('Q2', '')).toBe('Halbzeit')
    expect(quarterText('Q1', '00:00')).toBe('Ende 1. Viertel')
    expect(quarterText('OT2', '03:10')).toBe('Verlängerung 2 3:10')
  })

  it('FIBA: ohne Uhrzeit bleibt der Tag, Uhrzeit offen', () => {
    const g = {
      gameId: 5,
      gameName: 'x',
      teamA: { code: 'NED', officialName: 'Netherlands' },
      teamB: { code: 'GER', officialName: 'Germany' },
      gameDateTimeUTC: '2027-02-25T00:00:00',
      hasTimeGameDateTime: false,
      competition: { officialName: 'FIBA Basketball World Cup 2027 European Qualifiers' },
      round: { roundName: '2nd Round' },
    }
    const html = `<script>self.__next_f.push([1,${JSON.stringify(`"games":[${JSON.stringify(g)}]`)}])</script>`
    expect(parseFiba('q', html)[0]).toMatchObject({
      id: 'fiba:5',
      comp: 'Basketball-WM-Quali',
      time_known: false,
      follows: ['bb-de'],
      start_at: '2027-02-25T12:00:00.000Z',
    })
  })

  it('Sender: richtiges Spiel, ohne DAZN', () => {
    const [row] = parseTvList('<div id="date-20270120"><span class="meta-time">21:00</span><a data-url="/match/1/x/manchester-city-fc-bayern"></a>')
    const g = { home: { ...team('1'), name: 'Manchester United' }, away: { ...team('2'), name: 'Real Madrid' } }
    expect(tvRowMatches(row, g, '2027-01-20', '21:00')).toBe(false)
    expect(tvRowMatches(row, { ...g, away: { ...team('2'), name: 'FC Bayern' } }, '2027-01-20', '21:00')).toBe(true)
    expect(channelsOf(['dazn-1', 'amazon-prime-video', 'zdf-hd', 'zdf'])).toEqual(['prime', 'zdf'])
  })

  it('Sommer- und Winterzeit', () => {
    expect(berlinToIso('2027-07-01', '20:30')).toBe('2027-07-01T18:30:00.000Z')
    expect(berlinToIso('2027-01-01', '20:30')).toBe('2027-01-01T19:30:00.000Z')
  })
})

describe('Was wann dasteht', () => {
  const bayern = game({ id: 'bayern', follows: ['fb-bayern'] })
  const bvb = game({ id: 'bvb', start_at: '2027-01-20T17:45:00.000Z' })
  const morgen = game({ id: 'morgen', start_at: '2027-01-21T20:00:00.000Z' })

  it('Wand: zwei Stunden vorher, dann alle Spiele des Tages', () => {
    expect(wallGames([bayern, bvb, morgen], at('2027-01-20T15:44:00Z'))).toEqual([])
    expect(ids(wallGames([bayern, bvb, morgen], at('2027-01-20T15:46:00Z')))).toEqual(['bvb', 'bayern'])
  })
  it('Wand: bis 90 Minuten nach dem Ende', () => {
    const done = game({ status: 'post', home_score: 1, away_score: 0, ended_at: '2027-01-20T21:55:00.000Z' })
    expect(wallGames([done], at('2027-01-20T23:20:00Z'))).toHaveLength(1)
    expect(wallGames([done], at('2027-01-20T23:30:00Z'))).toHaveLength(0)
  })
  it('Wand: ohne Uhrzeit und verlegt nie von selbst', () => {
    expect(wallGames([game({ time_known: false }), game({ id: 'y', status: 'off' })], at('2027-01-20T20:00:00Z'))).toEqual([])
  })
  it('laufende zuerst, Bayern vor den anderen', () => {
    const now = at('2027-01-20T20:30:00Z')
    const live = (g: Game) => ({ ...g, status: 'in' as const })
    expect(ids(sortGames([game({ id: 'fertig', status: 'post' }), live(bvb), live(bayern), morgen], now))).toEqual(['bayern', 'bvb', 'morgen', 'fertig'])
  })
  it('hängt die Quelle, läuft ein Spiel nicht ewig', () => {
    const stuck = game({ status: 'in' })
    expect(wallGames([stuck], at('2027-01-21T00:30:00Z'))).toHaveLength(1)
    expect(wallGames([stuck], at('2027-01-21T01:30:00Z'))).toHaveLength(0)
  })
  it('nächste Spiele, heute getrennt, nur gefolgte', () => {
    const now = at('2027-01-20T10:00:00Z')
    expect(ids(dayGames([morgen, bayern], now))).toEqual(['bayern'])
    const spaeter = game({ id: 'spaeter', start_at: '2027-01-27T20:00:00.000Z' })
    const bayernSpaeter = game({ id: 'bayern2', start_at: '2027-01-28T20:00:00.000Z', follows: ['fb-bayern'] })
    // pro Team nur das nächste
    expect(ids(nextGames([bayernSpaeter, spaeter, morgen, bayern], ['fb-bayern', 'fb-cl-de'], now))).toEqual(['morgen', 'bayern2'])
    expect(shortDay(spaeter.start_at, now)).toBe('Mi 27.1.')
    expect(shortDay(morgen.start_at, now)).toBe('Do 21.')
    expect(ids(followed([bayern, bvb], ['fb-bayern']))).toEqual(['bayern'])
  })
  it('Sieger auch nach Elfmeterschießen, Tore pro Person', () => {
    expect(winner(game({ status: 'post', home_score: 1, away_score: 1, details: { shootout: { home: 3, away: 4 } } }))).toBe('away')
    expect(winner(game({ status: 'post', home_score: 1, away_score: 1 }))).toBeNull()
    const goals = [
      { side: 'home' as const, player: 'Kane', minute: "23'" },
      { side: 'home' as const, player: 'Kane', minute: "67'", pen: true },
    ]
    expect(goalLines(goals, 'home')).toEqual(["Kane 23', 67'\u00a0(E)"])
  })
})

describe('Fernseher', () => {
  it('kostenlos geht vor, eigene Wahl geht immer vor', () => {
    expect(providersOf(game({ broadcasts: ['prime', 'zdf'] })).map((p) => p.id)).toEqual(['zdf', 'prime'])
    expect(providersOf(game({ broadcasts: ['prime'], watch_choice: 'none' }))).toEqual([])
    expect(tvProvider(game({ broadcasts: ['rtl'] }))).toBeNull()
  })
  it('Knopf ab 30 Minuten vorher', () => {
    expect(canWatch(game({}), at('2027-01-20T19:29:00Z'))).toBe(false)
    expect(canWatch(game({}), at('2027-01-20T19:31:00Z'))).toBe(true)
  })
  it('Befehle: Sender über Joyn, Prime ohne Link, Sporteurope.TV nur am Handy', () => {
    const order = (g: Game) => tvOrder(tvProvider(g)!, 'A – B')
    expect(order(game({ broadcasts: ['zdf'] }))).toMatchObject({ type: 'watch_live', payload: { provider: 'joyn', channel: 'zdf' } })
    expect(order(game({ broadcasts: ['prime'] }))!.payload).not.toHaveProperty('url')
    expect(order(game({ broadcasts: ['magentasport'] }))).toMatchObject({ type: 'watch_title', payload: { provider: 'magentasport' } })
    const proa = game({ broadcasts: ['sporteurope'], stream_url: 'https://sporteurope.tv/x' })
    expect(tvProvider(proa)).toBeNull()
    expect(phoneStream(proa)).toBe('https://sporteurope.tv/x')
    expect(phoneStream(game({ broadcasts: ['zdf'], stream_url: 'https://sporteurope.tv/x' }))).toBeNull()
  })
})
