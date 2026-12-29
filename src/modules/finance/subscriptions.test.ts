import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { detectSubs } = await import('./Subscriptions')

const row = (counterparty: string, booked_on: string, amount: number, category = 'abos', purpose = 'Kartenzahlung') => ({ counterparty, booked_on, amount, category, purpose })
const TODAY = '2026-12-29'
const FEE = 'AUSLANDSEINSATZENTGELT VISA CARD (DEBITKARTE)'

describe('Abos erkennen', () => {
  it('als Abo eingetragen: zwei Zahlungen reichen, das Auslandsentgelt zählt mit', () => {
    const subs = detectSubs(
      [
        row('SUPABASE', '2026-11-06', -0.59, 'abos', FEE),
        row('SUPABASE', '2026-11-06', -26.62),
        row('SUPABASE', '2026-12-08', -0.61, 'abos', FEE),
        row('SUPABASE', '2026-12-08', -27.53),
      ],
      TODAY,
    )
    expect(subs).toHaveLength(1)
    // 0,93 € mehr ist nur der Wechselkurs
    expect(subs[0]).toMatchObject({ key: 'supabase', amount: 28.14, n: 2, rise: null })
    expect(subs[0].period.label).toBe('monatlich')
  })
  it('andere Kategorien brauchen weiter drei Zahlungen', () => {
    const two = [row('REWE', '2026-11-06', -20, 'lebensmittel'), row('REWE', '2026-12-06', -20, 'lebensmittel')]
    expect(detectSubs(two, TODAY)).toEqual([])
    expect(detectSubs([row('REWE', '2026-10-06', -20, 'lebensmittel'), ...two], TODAY)).toHaveLength(1)
  })
  it('eine einzelne Zahlung oder ein krummer Abstand ist kein Abo', () => {
    expect(detectSubs([row('GOOGLE PLAY', '2026-10-13', -10.99)], TODAY)).toEqual([])
    expect(detectSubs([row('GOOGLE PLAY', '2026-11-01', -10.99), row('GOOGLE PLAY', '2026-12-20', -10.99)], TODAY)).toEqual([])
  })
  it('echte Preiserhöhung bleibt ein Hinweis', () => {
    const subs = detectSubs([row('NETFLIX.COM', '2026-10-29', -6.99), row('NETFLIX.COM', '2026-12-01', -7.49)], TODAY)
    expect(subs[0].rise?.by).toBeCloseTo(0.5)
  })
})
