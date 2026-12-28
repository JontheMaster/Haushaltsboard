import { describe, expect, it } from 'vitest'
import { fruitsOf, isComplete, layerColor, matches, shopRows, splitLine, toLines } from './logic'

describe('splitLine', () => {
  it.each([
    ['250 ml Milch', '250 ml', 'Milch'],
    ['½–1 Banane', '½–1', 'Banane'],
    ['0,5 TL Vanillezucker', '0,5 TL', 'Vanillezucker'],
    ['1 Dose Ananas (klein)', '1 Dose', 'Ananas (klein)'],
    ['4 Kiwis', '4', 'Kiwis'],
    ['1 großer Apfel', '1', 'großer Apfel'],
    ['1 Limette', '1', 'Limette'],
    ['Milch', '', 'Milch'],
  ])('%s', (line, qty, name) => expect(splitLine(line)).toEqual({ qty, name }))
})

describe('shopRows', () => {
  it('nimmt nur Namen, ohne Eis und Doppeltes', () => {
    const rows = shopRows(['1 Banane', '100 ml Milch', '50 ml Milch', '3 Eiswürfel', 'Crushed Ice', '1 EL Zucker oder Honig', '1 Dose Ananas (klein)'])
    expect(rows.map((r) => [r.name, r.spec, r.usual])).toEqual([
      ['Banane', '', false],
      ['Milch', '', false],
      ['Zucker', '', true],
      ['Ananas', 'Dose', false],
    ])
  })
  it('erkennt Vorrat und Freiwilliges', () => {
    const rows = shopRows([
      '2 EL Ahornsirup',
      '1 TL Vanillinzucker',
      '1 Handvoll Heidelbeeren (wenn vorhanden)',
      '1 Kugel Vanilleeis (im Sommer)',
      '2 EL Joghurt',
    ])
    expect(rows.map((r) => r.usual)).toEqual([true, true, false, false, false])
    expect(rows.map((r) => r.optional)).toEqual([false, false, true, true, false])
  })
})

it('sucht in Name und Zutaten', () => {
  const s = { title: 'Mango-Frappé', ingredients: ['250 ml Milch'] }
  expect(matches(s, 'frappe milch')).toBe(true)
  expect(matches(s, 'banane')).toBe(false)
  expect(matches(s, ' ')).toBe(true)
})

it('zerlegt Textfelder in Zeilen', () => {
  expect(toLines('1. Schälen\n\n2) Mixen', true)).toEqual(['Schälen', 'Mixen'])
  expect(toLines('4 Kiwis\n')).toEqual(['4 Kiwis'])
})

describe('Früchte und Glas', () => {
  it('Obst aus dem Namen zuerst, sonst passend zur Farbe', () => {
    expect(fruitsOf({ title: 'Ananasmilch', color: 'banane', ingredients: ['1 Dose Ananas', '4 Kugeln Erdbeereis'] })).toEqual(['ananas', 'erdbeere'])
    expect(fruitsOf({ title: 'Bananen-Smoothie', color: 'banane', ingredients: ['1 Banane', '1 Apfel', '100 ml Orangensaft'] })).toEqual([
      'banane',
      'apfel',
      'orange',
    ])
    expect(fruitsOf({ title: 'Schulstart', color: 'heidelbeere', ingredients: ['1 Banane', 'Heidelbeeren'] })).toEqual(['heidelbeere', 'banane'])
    expect(fruitsOf({ title: 'Test', color: 'gruen', ingredients: ['Milch'] })).toEqual(['kiwi'])
  })
  it('jede Zutat hat ihre Farbe', () => {
    expect(layerColor('250 ml Milch')).toBe('var(--sm-milk)')
    expect(layerColor('4 Kugeln Erdbeereis')).toBe('var(--coral-200)')
    expect(layerColor('150 g Erdbeeren')).toBe('var(--coral-600)')
    expect(layerColor('3 Eiswürfel')).toBe('var(--sm-ice)')
    expect(layerColor('Ingwer')).toBe('var(--sm)')
  })
  it('fertig, wenn alles Nötige drin ist', () => {
    const lines = ['Milch', '1 Banane', 'Heidelbeeren (wenn vorhanden)']
    expect(isComplete(lines, new Set([0]))).toBe(false)
    expect(isComplete(lines, new Set([0, 1]))).toBe(true)
    expect(isComplete([], new Set())).toBe(false)
  })
})
