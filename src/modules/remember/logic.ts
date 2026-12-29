// „Nicht vergessen“ (Wunsch Jonathan 27.12.2026): reine Rechnung, ohne Datenbank (Tests in logic.test.ts)

const dayNo = (day: string) => Math.round(Date.parse(`${day}T12:00:00Z`) / 86_400_000)
/** Tage von a bis b (YYYY-MM-DD) */
export const daysBetween = (a: string, b: string) => dayNo(b) - dayNo(a)

/** „noch bis morgen gut“, „nur noch heute gut“, „seit 2 Tagen drüber“ */
export function freshText(expiresOn: string, today: string): string {
  const left = daysBetween(today, expiresOn)
  if (left < 0) return left === -1 ? 'seit gestern drüber' : `seit ${-left} Tagen drüber`
  if (left === 0) return 'nur noch heute gut'
  if (left === 1) return 'noch bis morgen gut'
  return `noch ${left} Tage gut`
}

/** „27.01.“ wie auf der Packung */
export const packDate = (day: string) => `${day.slice(8, 10)}.${day.slice(5, 7)}.`

/** Muss bald weg: ab dem Tag, an dem auch die Mitteilung kommt */
export const isDue = (warnOn: string, today: string) => warnOn <= today

/** Wie oft: Abstand in Tagen, gerechnet ab dem letzten Mal (nicht ab Montag, damit nichts am Wochenende auf einmal kommt) */
export const RHYTHMS: { days: number; label: string }[] = [
  { days: 1, label: 'Jeden Tag' },
  { days: 2, label: '3× pro Woche' },
  { days: 3, label: '2× pro Woche' },
  { days: 7, label: '1× pro Woche' },
  { days: 14, label: 'Alle 2 Wochen' },
  { days: 30, label: '1× im Monat' },
]
export const rhythmLabel = (days: number) => RHYTHMS.find((r) => r.days === days)?.label ?? `Alle ${days} Tage`

/** Gewohnheit ist wieder dran: noch nie gemacht oder der Abstand ist um */
export const habitDue = (everyDays: number, last: string | null, today: string) => !last || daysBetween(last, today) >= everyDays

export function lastText(last: string | null, today: string): string {
  if (!last) return 'noch nie'
  const n = daysBetween(last, today)
  return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`
}

/** Karte „Eingekauft“ nur nach einem Einkauf: wenn irgendwo Tage laufen oder mindestens drei Sachen abgehakt wurden */
export const showBought = (rows: { fresh: unknown }[]) => rows.length >= 3 || rows.some((r) => r.fresh)

/** „Banane 5 Tage, Eier 21 Tage“; „Äpfel“ und „Rote Äpfel“ teilen sich eine Haltbarkeit und stehen nur einmal da */
export function runningText(rows: { fresh: { id: string; label: string; expires_on: string } | null }[], today: string): string {
  const byId = new Map(rows.flatMap((r) => (r.fresh ? [[r.fresh.id, r.fresh] as const] : [])))
  return [...byId.values()]
    .map((f) => {
      const n = Math.max(0, daysBetween(today, f.expires_on))
      // geschützte Leerzeichen: „Eier 21“ und „Tage“ bleiben zusammen
      return `${f.label}\u00a0${n}\u00a0${n === 1 ? 'Tag' : 'Tage'}`
    })
    .join(', ')
}

/** So lange bleibt eine weggedrückte Karte („Noch da“, „Muss weg“) aus */
export const SNOOZE_MS = 24 * 60 * 60 * 1000

/**
 * Gerade ausgeblendet? Einen Tag lang, aber was nur bei „Noch da“ weggedrückt wurde, meldet sich trotzdem,
 * sobald es wirklich weg muss. `snoozedDay` = Tag (Berlin), an dem gedrückt wurde.
 */
export function isSnoozed(f: { snoozed_at: string | null; warn_on: string }, snoozedDay: string | null, today: string, now: number): boolean {
  if (!f.snoozed_at || !snoozedDay || now - Date.parse(f.snoozed_at) >= SNOOZE_MS) return false
  return !isDue(f.warn_on, today) || isDue(f.warn_on, snoozedDay)
}
