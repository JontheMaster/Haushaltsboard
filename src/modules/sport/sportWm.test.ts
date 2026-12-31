import { describe, expect, it } from 'vitest'
import { fromSport1, parseSport1Teams, parseWiki, plannedGames, WM_EVENTS, withSport1 } from '../../../supabase/functions/_shared/sportWm.ts'

const [hb, eh] = WM_EVENTS

// Aufbau wie auf sport1.de/live/… (31.12.2026)
type Card = { comp: string; home: string; away: string; time?: string; score?: string; live?: string; start?: string }
const page = (cards: Card[]) =>
  `<html><script type="application/ld+json">${JSON.stringify({
    '@graph': cards.filter((c) => c.start).map((c) => ({ '@type': 'SportsEvent', name: `${c.home} - ${c.away}`, startDate: c.start })),
  })}</script><div class="sport1-ergebnisse-root">${cards
    .map(
      (c) => `<div class="ergebnisse-competition-section-card"><div class="ui-section-header"><h3 class="ui-section-header__title">${c.comp}</h3>
<div class="ui-section-header__subtitle">Finale</div></div><div class="ui-match-card"><div class="ui-match-card__match${c.live ? ' ui-match-card__match--isLive' : ''}"><div class="ui-match">
<div class="ui-team ui-match__team--home"><span class="ui-team__name${c.live ? ' ui-team__name--live' : ''}">${c.home}</span></div>
<div class="ui-match-info${c.live ? ' ui-match-info--live' : ''}">${c.score ? `<span class="ui-match-info__score">${c.score}</span>` : `<span class="ui-match-info__time">${c.time}</span>`}${
        c.live ? `<div class="ui-match-info__footer"><span>${c.live}</span></div>` : ''
      }</div>
<div class="ui-team ui-match__team--away"><span class="ui-team__name">${c.away}</span></div></div></div></div></div>`,
    )
    .join('')}</div></html>`

describe('Spielplan der WM', () => {
  it('kennt die gemeldeten Spiele mit deutscher Uhrzeit', () => {
    const [first] = plannedGames(hb)
    expect(first).toMatchObject({ id: 'wm:handball-wm-2027:2027-01-13', start_at: '2027-01-13T19:30:00.000Z', follows: ['hb-de'], round: 'Vorrunde' })
    expect([first.home.flag, first.away.flag]).toEqual(['de', 'tn'])
    const hockey = plannedGames(eh)
    expect(hockey).toHaveLength(7)
    // im Mai gilt Sommerzeit
    expect(hockey[0].start_at).toBe('2027-05-13T18:20:00.000Z')
    expect(hockey.every((g) => g.home.flag && g.away.flag)).toBe(true)
  })

  it('liest deutsche Spiele, Runden und Ergebnisse aus Wikipedia', () => {
    const wiki = `=== Vorrunde ===
{{Handballbox
|datum     = 13. Januar 2027
|zeit      = 17:30
|team1     = Serbien {{SRB|#}}
|team2     = {{URY|#}} Uruguay
|ergebnis  =
}}
{{Handballbox
|datum     = 13. Januar 2027
|zeit      = 20:30
|team1     = Deutschland {{DEU|#}}
|team2     = {{TUN|#}} Tunesien
|ergebnis  = 31:19
|halbzeit  = 13:{{0}}9
}}
=== Hauptrunde ===
==== Gruppe I ====
{{Handballbox
|datum     = 20. Januar 2027
|zeit      = 20:30
|team1     =
|team2     =
|ergebnis  =
}}
=== Finalrunde ===
==== Viertelfinale ====
{{Handballbox
|datum     = 26. Januar 2027
|zeit      = 20:30
|team1     = Portugal {{PRT|#}}
|team2     = {{DEU|#}} '''Deutschland'''
|ergebnis  = 26:26
|verlängerung1 = 31:30
}}`
    const games = parseWiki(hb, wiki)
    expect(games).toHaveLength(2)
    expect(games[0]).toMatchObject({ round: 'Vorrunde', status: 'post', home_score: 31, away_score: 19, clock: null })
    expect(games[1]).toMatchObject({ round: 'Viertelfinale', home_score: 31, away_score: 30, clock: 'n. V.', away: { name: 'Deutschland' } })
  })

  it('liest Eishockey mit Penaltyschießen', () => {
    const [g] = parseWiki(
      eh,
      `==== Gruppe A ====
{{Eishockeybox
| datum     = 20. Mai 2027
| zeit      = 20:20 Uhr<br />(Ortszeit)
| team1     = {{USA|#}} '''USA'''
| ergebnis  = 4:3 n.&thinsp;P.
| team2     = {{DEU|#}} Deutschland
}}`,
    )
    expect(g).toMatchObject({ start_at: '2027-05-20T18:20:00.000Z', home_score: 4, away_score: 3, clock: 'n. P.', status: 'post' })
  })
})

describe('Sport1 am Spieltag', () => {
  const [game] = plannedGames(hb)
  const at = (min: number) => new Date(Date.parse(game.start_at) + min * 60_000)
  const card = { comp: 'Weltmeisterschaft', home: 'Deutschland', away: 'Tunesien' }

  it('nimmt nur die Männer-Nationalmannschaft', () => {
    const list = parseSport1Teams(
      page([
        { ...card, time: '20:30' },
        { ...card, comp: 'WM, Frauen', time: '18:00' },
        { ...card, comp: 'U21-WM', time: '18:00' },
        { comp: 'Bundesliga', home: 'THW Kiel', away: 'SC Magdeburg', score: '30 : 28' },
      ]),
    )
    expect(list).toHaveLength(1)
    expect(list![0].status).toBe('pre')
    expect(parseSport1Teams('<html>Wartung</html>')).toBeNull()
  })

  it('zeigt den laufenden Stand mit Minute', () => {
    const today = parseSport1Teams(page([{ ...card, score: '12 : 9', live: '24&#039;' }]))!
    expect(withSport1(game, today, at(30))).toMatchObject({ status: 'in', home_score: 12, away_score: 9, clock: '24. Minute' })
    const plain = parseSport1Teams(page([{ ...card, score: '12 : 9', live: 'LIVE' }]))!
    expect(withSport1(game, plain, at(30)).clock).toBeNull()
  })

  it('dreht den Stand, wenn Heim und Gast vertauscht sind', () => {
    const today = parseSport1Teams(page([{ ...card, home: 'Tunesien', away: 'Deutschland', score: '9 : 12', live: 'LIVE' }]))!
    expect(withSport1(game, today, at(30))).toMatchObject({ home_score: 12, away_score: 9 })
  })

  it('hält die Pause nicht für das Ende', () => {
    const today = parseSport1Teams(page([{ ...card, score: '15 : 11' }]))!
    expect(withSport1(game, today, at(40))).toMatchObject({ status: 'in', clock: 'Pause' })
    expect(withSport1(game, today, at(95))).toMatchObject({ status: 'post', home_score: 15, clock: null })
  })

  it('übernimmt keinen Stand von einem anderen Tag', () => {
    const today = parseSport1Teams(page([{ ...card, score: '15 : 11', start: '2027-01-10T19:30:00Z' }]))!
    expect(withSport1(game, today, at(-3000)).status).toBe('pre')
  })

  it('ergänzt ein Spiel, das im Plan noch fehlt', () => {
    const [x] = parseSport1Teams(page([{ ...card, away: 'Dänemark', time: '20:30', start: '2027-01-26T19:30:00Z' }]))!
    expect(fromSport1(hb, x)).toMatchObject({ id: 'wm:handball-wm-2027:2027-01-26', start_at: '2027-01-26T19:30:00.000Z', away: { flag: 'dk' } })
  })
})
