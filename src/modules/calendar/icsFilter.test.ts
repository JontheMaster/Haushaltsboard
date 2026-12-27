import { describe, expect, it } from 'vitest'
import { trimIcs } from '../../../supabase/functions/_shared/icsFilter'

const FROM = Date.UTC(2026, 11, 21)
const TO = Date.UTC(2027, 0, 4)
const ev = (uid: string, ...lines: string[]) => ['BEGIN:VEVENT', `UID:${uid}`, ...lines, 'END:VEVENT'].join('\r\n')
const cal = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR', ''].join('\r\n')
const left = (...events: string[]) => [...trimIcs(cal(...events), FROM, TO).matchAll(/^UID:(\S+)/gm)].map((m) => m[1])

describe('Kalenderdatei verkleinern', () => {
  it('lässt weg, was sicher nicht im Zeitraum liegt', () => {
    expect(
      left(
        ev('alt', 'DTSTART:20240105T100000Z', 'DTEND:20240105T110000Z'),
        ev('jetzt', 'DTSTART;TZID=Europe/Berlin:20261228T100000', 'DTEND;TZID=Europe/Berlin:20261228T110000'),
        ev('spaeter', 'DTSTART;VALUE=DATE:20270301', 'DTEND;VALUE=DATE:20270302'),
        ev('lang', 'DTSTART;VALUE=DATE:20261101', 'DTEND;VALUE=DATE:20270201'),
      ),
    ).toEqual(['jetzt', 'lang'])
  })
  it('behält laufende Serien und entfernt beendete', () => {
    expect(
      left(
        ev('laeuft', 'DTSTART:20200106T100000Z', 'DTEND:20200106T110000Z', 'RRULE:FREQ=WEEKLY'),
        ev('vorbei', 'DTSTART:20200106T100000Z', 'DTEND:20200106T110000Z', 'RRULE:FREQ=WEEKLY;UNTIL=20210101T000000Z'),
      ),
    ).toEqual(['laeuft'])
  })
  it('hält Ausnahmen mit ihrer Serie zusammen', () => {
    const until = 'RRULE:FREQ=WEEKLY;UNTIL=20210101T000000Z'
    const base = ['DTSTART:20200106T100000Z', 'DTEND:20200106T110000Z']
    // verschoben in den Zeitraum: Serie bleibt, obwohl sie vorbei ist
    expect(left(ev('a', ...base, until), ev('a', 'RECURRENCE-ID:20200113T100000Z', 'DTSTART:20261229T100000Z', 'DTEND:20261229T110000Z'))).toEqual(['a', 'a'])
    // alte Ausnahme einer laufenden Serie bleibt dabei, sonst käme der ursprüngliche Termin zurück
    expect(left(ev('b', ...base, 'RRULE:FREQ=WEEKLY'), ev('b', 'RECURRENCE-ID:20200113T100000Z', 'DTSTART:20200114T100000Z', 'DTEND:20200114T110000Z'))).toEqual(['b', 'b'])
  })
})
