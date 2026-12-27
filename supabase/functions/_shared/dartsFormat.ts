// Wie viele Sätze bei der Darts-WM zum Sieg nötig sind (27.12.2026). Genutzt von der Function `darts` und der App.
// Runde 1–2: best of 5, Runde 3–4: best of 7, Viertelfinale: best of 9, Halbfinale: best of 11, Finale: best of 13.

/** Sätze zum Sieg laut Runde in Titel oder Beschreibung; null = keine WM, Runde unbekannt oder mehrere Formate am selben Tag */
export function setsToWin(title: string, description: string | null): number | null {
  if (!/world darts championship/i.test(title)) return null
  let text = `${title} ${description ?? ''}`
  const found = new Set<number>()
  // „Semi-Finals“ und „Quarter-Finals“ enthalten auch „Final“: gefundenes herausnehmen, bevor es weitergeht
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
