import { describe, expect, it } from 'vitest'
import { sameFood, shelfLife, suggestWarnDays } from './shelfLife'

describe('Richtwert für die Haltbarkeit', () => {
  it.each([
    ['Bananen', 'da', 'Bananen', 5],
    ['Bio-Banane', 'da', 'Bananen', 5],
    ['Äpfel', 'da', 'Äpfel', 21],
    ['Apfelmus', 'offen', 'Apfelmus', 4],
    ['Apfelsaft', 'offen', 'Saft', 5],
    ['Salatgurke', 'da', 'Gurke', 6],
    ['Eisbergsalat', 'da', 'Salat', 4],
    ['Kartoffelsalat', 'da', 'Nudel- oder Kartoffelsalat', 2],
    ['Passierte Tomaten', 'offen', 'Passierte Tomaten', 3],
    ['Hafermilch', 'offen', 'Pflanzendrink', 7],
    ['Frischkäse', 'offen', 'Frischkäse', 5],
    ['Brötchen', 'da', 'Brötchen', 1],
    ['Joghurt mit Erdbeeren', 'offen', 'Joghurt', 4],
    ['Erdbeermarmelade', 'offen', 'Marmelade', 28],
    ['Käsekuchen', 'da', 'Kuchen', 3],
    ['Frische Pasta', 'da', 'Frische Teigwaren', 3],
    ['Crème fraîche', 'offen', 'Schmand', 4],
    ['H-Milch', 'offen', 'Milch', 3],
  ] as const)('%s (%s) → %s, %i Tage', (name, state, label, days) => {
    expect(shelfLife(name, state)).toEqual({ label, days })
  })
  it('verpackte Ware beim Kauf: erkannt, aber ohne Tage', () => {
    expect(shelfLife('Milch', 'da')).toEqual({ label: 'Milch', days: null })
  })
  it.each(['Milchschokolade', 'Fischstäbchen', 'TK Beeren', 'Schwein', 'Eis', 'Reis', 'Zahnpasta', 'Forest', ''])('erkennt „%s“ nicht fälschlich', (name) => {
    expect(shelfLife(name, 'da')).toBeNull()
  })
  it('Bescheid geben passt zur Dauer', () => {
    expect([1, 5, 21].map(suggestWarnDays)).toEqual([0, 1, 3])
  })
})

describe('Artikel aus Bring! wiedererkennen', () => {
  it.each([
    ['Äpfel', 'Apfel'],
    ['Bio Äpfel', 'Apfel'],
    ['Bioäpfel', 'Apfel'],
    ['Bananen', 'Banane'],
    ['Banane', 'Bananen'],
    ['Grapefruits', 'Grapefruit'],
    ['Rote Paprika', 'Paprika'],
    ['Tomate', 'Tomaten'],
  ])('%s = %s', (name, food) => expect(sameFood({ name, specification: '' }, food)).toBe(true))
  it.each([
    ['Apfelsaft', 'Apfel'],
    ['Apfelmus', 'Apfel'],
    ['Granatapfel', 'Apfel'],
    ['Joghurt mit Banane', 'Banane'],
    ['Bananen Milch', 'Banane'],
    ['Getrocknete Äpfel', 'Apfel'],
    ['Zitronen', 'Grapefruit'],
    ['Paprika', 'Rote Paprika'],
    ['Bananen', ''],
  ])('%s ≠ %s', (name, food) => expect(sameFood({ name, specification: '' }, food)).toBe(false))
  it('Zusatz „2 Stück“ zählt, tiefgekühlt nicht', () => {
    expect(sameFood({ name: 'Bananen', specification: '2 Stück' }, 'Banane')).toBe(true)
    expect(sameFood({ name: 'Bananen', specification: 'tiefgekühlt' }, 'Banane')).toBe(false)
  })
})
