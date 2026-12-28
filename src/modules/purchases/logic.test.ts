import { describe, expect, it } from 'vitest'
import { parseLink, parsePrice, price, sumOf } from './logic'

describe('parsePrice', () => {
  it.each([
    ['1.299', 1299],
    ['1.299,50 €', 1299.5],
    ['249.99', 249.99],
    ['249,9', 249.9],
    ['1 200 Euro', 1200],
    ['', null],
    ['  ', null],
    ['ca. 200', undefined],
    ['-5', undefined],
    ['1,2,3', undefined],
  ])('%s', (text, expected) => expect(parsePrice(text)).toBe(expected))
})

describe('parseLink', () => {
  it.each([
    ['ikea.de/kallax', 'https://ikea.de/kallax'],
    ['Schau mal: https://shop.de/a?b=1', 'https://shop.de/a?b=1'],
    ['', null],
    ['javascript:alert(1)', undefined],
    ['kein link', undefined],
    ['sofa', undefined],
  ])('%s', (text, expected) => expect(parseLink(text)).toBe(expected))
})

it('zeigt Cent nur, wenn es welche gibt', () => {
  expect(price(1299)).toBe('1.299 €')
  expect(price(1299.5)).toBe('1.299,50 €')
})

it('summiert und zählt Einträge ohne Preis', () => {
  expect(sumOf([{ price: 0.1 }, { price: 0.2 }, { price: null }])).toEqual({ total: 0.3, missing: 1 })
})
