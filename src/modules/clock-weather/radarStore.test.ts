import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { nowFrame } = await import('./radarStore')

// 27.12.2026: letztes gemessenes Bild 14:25, angesehen um 14:32 → „jetzt“ ist das Bild von 14:30
const at = (hhmm: string) => Date.parse(`2026-12-27T${hhmm}:00+01:00`)
const times = Array.from({ length: 37 }, (_, i) => at('13:25') + i * 5 * 60_000)
const measured = times.indexOf(at('14:25'))

describe('Radar: Bild für „jetzt“', () => {
  it('nimmt das Bild der aktuellen Uhrzeit, nicht das gemessene', () => {
    expect(times[nowFrame(times, measured, at('14:32'))]).toBe(at('14:30'))
    expect(times[nowFrame(times, measured, at('14:30'))]).toBe(at('14:30'))
    expect(times[nowFrame(times, measured, at('14:29'))]).toBe(at('14:25'))
  })
  it('geht nie vor das gemessene Bild und nie über das letzte hinaus', () => {
    expect(nowFrame(times, measured, at('13:00'))).toBe(measured)
    expect(nowFrame(times, measured, at('20:00'))).toBe(times.length - 1)
  })
})
