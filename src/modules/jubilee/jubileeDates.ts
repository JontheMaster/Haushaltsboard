// Jubiläen: wie lange ihr zusammen seid und welche Tage besonders sind (Rechnung in _shared, das Widget nutzt sie auch).
import { jubileesOn, type Jubilee } from '../../../supabase/functions/_shared/jubileeDates.ts'
import { addDays } from '../../lib/time'
import { useModuleConfig } from '../useModules'

const DEFAULTS: { since: string } = { since: '' }

/** Zusammen-seit-Datum (YYYY-MM-DD) aus modules.config von „jubilaeum“, leer = noch nicht eingetragen */
export function useSince(): string {
  return useModuleConfig('jubilaeum', DEFAULTS).since
}

/** Die nächsten besonderen Tage ab morgen (für die Einstellungen) */
export function upcoming(since: string, from: string, count = 4): { day: string; jubilee: Jubilee }[] {
  const out: { day: string; jubilee: Jubilee }[] = []
  for (let i = 1; i <= 800 && out.length < count; i++) {
    const day = addDays(from, i)
    const j = jubileesOn(since, day)
    if (j.length) out.push({ day, jubilee: j[0] })
  }
  return out
}

/** „7. Oktober 2024“ */
export function longDay(day: string): string {
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
}

export { daysTogether, formatNumber, jubileesOn, monthsTogether } from '../../../supabase/functions/_shared/jubileeDates.ts'
