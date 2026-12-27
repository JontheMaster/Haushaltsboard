import { describe, expect, it } from 'vitest'
import { freshText, habitDue, isDue, lastText } from './logic'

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
