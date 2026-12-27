// Wie viele Sätze (bzw. Legs) bei einem Darts-Turnier zum Sieg nötig sind (27.12.2026). Genutzt von der Function `darts` und der App.
// WM: Runde 1–2 best of 5, Runde 3–4 best of 7, Viertelfinale best of 9, Halbfinale best of 11, Finale best of 13 Sätze.
// Andere Turniere: „Best of 31 Legs“ aus der Beschreibung der Quelle.

const isWm = (title: string) => /world darts championship/i.test(title)

/** Turniere, die in Sätzen gespielt werden (alle anderen in Legs) */
export const playedInSets = (title: string) => isWm(title) || /\bworld (grand prix|masters)\b/i.test(title)

/** Sätze zum Sieg laut Runde in einem Text; null = keine oder mehrere verschiedene Runden */
function wmSets(input: string): number | null {
  let text = input
  const found = new Set<number>()
  // „Semi-Finals“ und „Quarter-Finals“ enthalten auch „Final“: Gefundenes herausnehmen, bevor es weitergeht
  const take = (re: RegExp, sets: number) => {
    const rest = text.replace(re, ' ')
    if (rest !== text) found.add(sets)
    text = rest
  }
  take(/\bsemi[\s-]*finals?\b/gi, 6)
  take(/\bquarter[\s-]*finals?\b/gi, 5)
  take(/\bround\s+(3|4|three|four)\b|\b(round of|last) 16\b/gi, 4)
  take(/\bround\s+(1|2|one|two)\b/gi, 3)
  take(/\bfinals?\b/gi, 7)
  return found.size === 1 ? [...found][0] : null
}

/** Sätze oder Legs zum Sieg; null = steht nicht fest (dann zählen die fertigen Spiele des Tages) */
export function toWin(title: string, description: string | null): number | null {
  // Titel zuerst: die Beschreibung ist beim Finale Fließtext und erwähnt auch frühere Runden
  if (isWm(title)) return wmSets(title) ?? wmSets(description ?? '')
  const best = new Set([...(description ?? '').matchAll(/\bbest of (\d{1,2})\b/gi)].map((m) => (Number(m[1]) + 1) / 2))
  const need = best.size === 1 ? [...best][0] : null
  return need && Number.isInteger(need) ? need : null
}

/**
 * Üblicher Beginn einer WM-Session in London („HHMM“ GMT, die WM ist immer im Winter), falls die Quelle keinen nennt: beim
 * Finale steht dort nur Fließtext. Laut Alexandra Palace 2026/27: 12:30 und 19:00, Halbfinale 19:30, Finale 20:00.
 */
export function wmStart(title: string, afternoon: boolean): string | null {
  if (!isWm(title)) return null
  if (afternoon) return '1230'
  const sets = wmSets(title)
  return sets === 7 ? '2000' : sets === 6 ? '1930' : '1900'
}
