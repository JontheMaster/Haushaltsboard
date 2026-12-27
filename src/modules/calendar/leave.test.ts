import { describe, expect, it } from 'vitest'
import { leaveOf } from '../../../supabase/functions/_shared/leave'

describe('Ferien und Urlaub erkennen', () => {
  it('Ferien gelten allgemein und behalten ihren Namen', () => {
    for (const t of ['Weihnachtsferien', 'Ferien', 'Sommerferien Bayern', 'Osterferien 2027']) expect(leaveOf(t, 10)).toMatchObject({ kind: 'ferien', label: t })
  })
  it('Urlaub', () => {
    expect(leaveOf(' Urlaub ', 1)).toMatchObject({ kind: 'urlaub', label: 'Urlaub' })
    expect(leaveOf('Urlaub Kroatien', 7)).toMatchObject({ kind: 'urlaub', label: 'Urlaub Kroatien' })
  })
  it('lässt andere Termine in Ruhe', () => {
    for (const t of ['Ferienfreizeit', 'Planung Ferien', 'Urlaub einreichen', 'Nachurlaubsgespräch']) expect(leaveOf(t, 1)).toBeNull()
    expect(leaveOf('Ferienfreizeit', 7)).toBeNull()
  })
})
