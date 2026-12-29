import { describe, expect, it } from 'vitest'
import { ICONS } from '../nfc/nfcStore'
import { foodIcon, freshIcon } from './foodIcon'
import { freshText, habitDue, isDue, isSnoozed, lastText, packDate, runningText, showBought } from './logic'

const today = '2026-12-31'

describe('Nicht vergessen', () => {
  it('sagt, wie lange etwas noch gut ist, auch über den Jahreswechsel', () => {
    expect(freshText('2027-01-03', today)).toBe('noch 3 Tage gut')
    expect(freshText('2027-01-01', today)).toBe('noch bis morgen gut')
    expect(freshText(today, today)).toBe('nur noch heute gut')
    expect(freshText('2026-12-30', today)).toBe('seit gestern drüber')
    expect(freshText('2026-12-28', today)).toBe('seit 3 Tagen drüber')
  })
  it('meldet sich ab dem Warntag', () => {
    expect(isDue('2027-01-01', today)).toBe(false)
    expect(isDue(today, today)).toBe(true)
    expect(isDue('2026-12-29', today)).toBe(true)
  })
  it('Gewohnheit kommt nach dem Abstand wieder, nie am selben Tag', () => {
    expect(habitDue(3, null, today)).toBe(true)
    expect(habitDue(1, today, today)).toBe(false)
    expect(habitDue(1, '2026-12-30', today)).toBe(true)
    expect(habitDue(3, '2026-12-29', today)).toBe(false)
    expect(habitDue(3, '2026-12-28', today)).toBe(true)
  })
  it('zeigt, wann es das letzte Mal war', () => {
    expect(lastText(null, today)).toBe('noch nie')
    expect(lastText('2026-12-30', today)).toBe('gestern')
    expect(lastText('2026-12-21', today)).toBe('vor 10 Tagen')
  })
})

describe('Eingekauft', () => {
  it('Datum wie auf der Packung', () => expect(packDate('2027-01-27')).toBe('27.01.'))
  const banane = { id: 'a', label: 'Banane', expires_on: '2027-01-05' }
  const eier = { id: 'b', label: 'Eier', expires_on: '2027-01-01' }
  it('nennt jede laufende Haltbarkeit einmal', () => {
    expect(runningText([{ fresh: banane }, { fresh: null }, { fresh: banane }, { fresh: eier }], today)).toBe('Banane\u00a05\u00a0Tage, Eier\u00a01\u00a0Tag')
    expect(runningText([{ fresh: null }], today)).toBe('')
  })
  it('Karte erst, wenn Tage laufen oder mehrere Sachen gekauft sind', () => {
    expect(showBought([])).toBe(false)
    expect(showBought([{ fresh: null }])).toBe(false)
    expect(showBought([{ fresh: banane }])).toBe(true)
    expect(showBought([{ fresh: null }, { fresh: null }, { fresh: null }])).toBe(true)
  })
})

describe('Karten einen Tag ausblenden', () => {
  const at = '2026-12-31T19:00:00Z'
  const later = (h: number) => Date.parse(at) + h * 3_600_000
  it('bleibt 24 Stunden aus und kommt dann wieder', () => {
    const due = { snoozed_at: at, warn_on: '2026-12-30' }
    expect(isSnoozed(due, today, today, later(1))).toBe(true)
    expect(isSnoozed(due, today, '2027-01-01', later(23))).toBe(true)
    expect(isSnoozed(due, today, '2027-01-01', later(24))).toBe(false)
    expect(isSnoozed({ ...due, snoozed_at: null }, null, today, later(1))).toBe(false)
  })
  it('„Noch da“ weggedrückt: was am nächsten Tag weg muss, meldet sich trotzdem', () => {
    const soon = { snoozed_at: at, warn_on: '2027-01-01' }
    expect(isSnoozed(soon, today, today, later(1))).toBe(true)
    expect(isSnoozed(soon, today, '2027-01-01', later(10))).toBe(false)
  })
})

describe('Symbol zum Lebensmittel', () => {
  it('erkennt es am Namen', () => {
    const names = ['Kiwis', 'Brot', 'Baguette', 'Ciabatta', 'Joghurt', 'Joghurt mit Erdbeeren', 'Frischkäse', 'Grapefruit', 'Apfelmus', 'Tomaten']
    expect(names.map(foodIcon)).toEqual(['Kiwi', 'Bread', 'Baguette', 'Baguette', 'Yogurt', 'Yogurt', 'Cheese', 'Citrus', 'Jar', 'Tomato'])
    expect(foodIcon('Spülmittel')).toBeNull()
  })
  it('jedes Symbol gibt es wirklich', () => {
    for (const n of [
      'Heidelbeeren',
      'Paprika',
      'Gurke',
      'Rucola',
      'Kuchen',
      'Hackfleisch',
      'Hähnchen',
      'Schinken',
      'Lachs',
      'Wein',
      'Suppe',
      'Birne',
      'Avocado',
      'Champignons',
      'Kartoffeln',
      'Croissant',
      'Erdbeeren',
    ])
      expect(ICONS[foodIcon(n) ?? ''], n).toBeDefined()
  })
  it('lässt selbst gewählte Symbole stehen', () => {
    expect(freshIcon({ label: 'Kiwis', icon: 'Utensils' })).toBe('Kiwi')
    expect(freshIcon({ label: 'Kiwis', icon: 'Apple' })).toBe('Apple')
  })
})
