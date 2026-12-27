import { describe, expect, it } from 'vitest'
import { closestPreset, isTarget, splitHint, splitRest, splitRows, splitTip, type SplitData } from './splitLogic'

const cat = (id: string, avg: number) => ({ id, name: id, icon: 'x', color: 'pine-600', avg })
const d: SplitData = {
  months: ['2026-09-01', '2026-10-01', '2026-11-01'],
  income: 1000,
  saving: 100,
  other_transfers: 20,
  categories: [cat('wohnen', 500), cat('lebensmittel', 200), cat('freizeit', 130), cat('kleidung', 0)],
}

describe('Aufteilung', () => {
  const rows = splitRows(d, {}, [50, 30, 20])!
  it('verteilt die Kategorien nach Vorschlag', () => {
    expect(rows.map((r) => [r.group, r.amount, Math.round(r.share)])).toEqual([
      ['need', 700, 70],
      ['want', 130, 13],
      ['save', 100, 10],
    ])
    expect(rows[1].cats.map((c) => c.id)).toEqual(['freizeit'])
  })
  it('eigene Zuordnung geht vor', () => {
    expect(splitRows(d, { freizeit: 'need' }, [50, 30, 20])!.map((r) => r.amount)).toEqual([830, 0, 100])
    expect(splitRows(d, { freizeit: 'save' }, [50, 30, 20])![2].amount).toBe(230)
  })
  it('Satz, Tipp, Rest und passende Vorlage', () => {
    expect(splitHint(d, rows)).toBe('Bis 20 % Sparen fehlen 100 € im Monat.')
    expect(splitHint({ ...d, saving: 250 }, splitRows({ ...d, saving: 250 }, {}, [50, 30, 20])!)).toBe('Ihr spart 50 € im Monat mehr als der Richtwert.')
    expect(splitTip(rows)).toContain('lebensmittel, im Schnitt 200 €')
    expect(splitTip(splitRows(d, {}, [70, 20, 10])!)).toBeNull()
    expect(splitRest(d, rows)).toBe(50)
    expect(closestPreset(rows)).toEqual([70, 20, 10])
  })
  it('ohne vollen Monat oder Einzahlungen gibt es nichts zu zeigen', () => {
    expect(splitRows({ ...d, months: [] }, {}, [50, 30, 20])).toBeNull()
    expect(splitRows({ ...d, income: 0 }, {}, [50, 30, 20])).toBeNull()
  })
  it('eigene Richtwerte müssen 100 ergeben', () => {
    expect(isTarget([55, 25, 20])).toBe(true)
    expect(isTarget([55, 25, 25])).toBe(false)
    expect(isTarget([110, -10, 0])).toBe(false)
    expect(isTarget(undefined)).toBe(false)
  })
})
