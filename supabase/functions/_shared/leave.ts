// Ferien und Urlaub (Wunsch Jonathan 27.12.2026): ganztägige Einträge dieser Art sind keine Termine, sondern stehen wie Levionas
// Schichten als schmale Zeile oben im Tag. Ferien gelten allgemein (ohne Person), Urlaub gehört der Person des Kalenders.
// Ohne Imports, damit es sich im Browser-Projekt testen lässt.

export type Leave = { kind: 'ferien' | 'urlaub'; label: string; icon: string }

/** „Weihnachtsferien“, „Sommerferien Bayern“, „Ferien 2027“; nicht „Ferienfreizeit“ oder „Planung Ferien“ */
const FERIEN = /^[\p{L}-]*ferien(\s+(bayern|\d{4}))*$/iu
/** „Urlaub“, „Resturlaub“, „Urlaub Jonathan“; mit weiterem Text nur mehrtägig („Urlaub Kroatien“, nicht „Urlaub einreichen“) */
const URLAUB = /^(rest)?urlaub(\s+(jonathan|leviona))?$/i
const URLAUB_TRIP = /^urlaub\s/i

/** `days` = Länge des ganztägigen Eintrags in Tagen */
export function leaveOf(title: string, days: number): Leave | null {
  const t = title.trim()
  if (FERIEN.test(t)) return { kind: 'ferien', label: t, icon: 'tree-palm' }
  if (URLAUB.test(t)) return { kind: 'urlaub', label: 'Urlaub', icon: 'plane' }
  if (days > 1 && URLAUB_TRIP.test(t)) return { kind: 'urlaub', label: t, icon: 'plane' }
  return null
}
