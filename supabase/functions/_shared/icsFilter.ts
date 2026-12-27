// Kalenderdateien vor dem Einlesen verkleinern (27.12.2026): Google liefert immer alle Termine seit Jahren, das Einlesen mit
// ical.js kostete pro Aufruf 1–2 s Rechenzeit (Grenze 2 s, `transit` brach mit „CPU Time exceeded“ ab). Gebraucht werden zwei
// Wochen. Hier fällt nur weg, was sicher nicht hineinreicht; im Zweifel bleibt ein Termin drin. Ohne Imports (Tests im Browser-Projekt).

const DAY = 86400000
/** Reserve für Zeitzonen und Ganztags-Grenzen */
const MARGIN = 2 * DAY

/** Tag einer Eigenschaft (DTSTART, DTEND, RECURRENCE-ID) als UTC-Mitternacht; null = fehlt oder unbekannte Form */
function dayOf(block: string, name: string): number | null {
  const m = block.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(\\d{4})(\\d{2})(\\d{2})`, 'm'))
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** Termine ohne Bezug zu [fromMs, toMs) aus dem iCal-Text entfernen */
export function trimIcs(ics: string, fromMs: number, toMs: number): string {
  const text = ics.replace(/\r?\n[ \t]/g, '') // lange Zeilen sind umgebrochen
  const from = fromMs - MARGIN
  const to = toMs + MARGIN
  const blocks = [...text.matchAll(/^BEGIN:VEVENT\r?\n[\s\S]*?^END:VEVENT\r?(?:\n|$)/gm)].map((m) => {
    const block = m[0]
    const start = dayOf(block, 'DTSTART')
    // ohne DTEND (aber mit DURATION) ist das Ende unbekannt
    const end = dayOf(block, 'DTEND') ?? (/^DURATION[;:]/m.test(block) ? null : start)
    return { at: m.index, block, start, end, uid: block.match(/^UID[^:\r\n]*:(.*?)\r?$/m)?.[1] ?? '', recurrence: /^RECURRENCE-ID/m.test(block) }
  })
  const inRange = (start: number | null, end: number | null) => (start === null || start < to) && (end === null || end >= from)

  // Serien, von denen ein verschobener Termin in den Zeitraum fällt (oder alle folgenden verschoben sind): immer behalten
  const moved = new Set(
    blocks.filter((b) => b.recurrence && (/^RECURRENCE-ID[^:\r\n]*RANGE=/m.test(b.block) || inRange(b.start, b.end))).map((b) => b.uid),
  )
  const keep = blocks.map((b) => !b.recurrence && (moved.has(b.uid) || needed(b)))
  // Ausnahmen bleiben mit ihrer Serie zusammen, sonst käme der ursprüngliche Termin wieder zum Vorschein
  const series = new Set(blocks.filter((_, i) => keep[i]).map((b) => b.uid))

  function needed(b: (typeof blocks)[number]): boolean {
    if (!/^(RRULE|RDATE)[;:]/m.test(b.block)) return inRange(b.start, b.end)
    // Serie: vorbei, wenn UNTIL (plus Dauer eines Termins) vor dem Zeitraum liegt
    const until = b.block.match(/^RRULE[^\r\n]*UNTIL=(\d{4})(\d{2})(\d{2})/m)
    const single = !/^RDATE[;:]/m.test(b.block) && (b.block.match(/^RRULE[;:]/gm)?.length ?? 0) === 1
    const length = b.start !== null && b.end !== null ? b.end - b.start : null
    const last = until && single && length !== null ? Date.UTC(Number(until[1]), Number(until[2]) - 1, Number(until[3])) + length : null
    return (!single || b.start === null || b.start < to) && (last === null || last >= from)
  }

  let out = ''
  let pos = 0
  blocks.forEach((b, i) => {
    out += text.slice(pos, b.at)
    if (keep[i] || (b.recurrence && series.has(b.uid))) out += b.block
    pos = b.at + b.block.length
  })
  return out + text.slice(pos)
}
