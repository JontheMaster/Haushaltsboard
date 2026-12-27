// Karte „Aufteilung“ (27.12.2026, Wunsch Jonathan): reine Rechnung, Tests in splitLogic.test.ts.
// Bezug ist nur das gemeinsame Geld (Einzahlungen aufs Gemeinschaftskonto), nicht das Einkommen (Entscheidung Jonathan).

export type Group = 'need' | 'want' | 'save'
export type Target = [need: number, want: number, save: number]
export type SplitData = {
  months: string[]
  income: number
  saving: number
  other_transfers: number
  categories: { id: string; name: string; icon: string; color: string; avg: number }[]
}

export const GROUPS: { id: Group; label: string; hint: string }[] = [
  { id: 'need', label: 'Nötiges', hint: 'Miete, Strom, Lebensmittel, was sein muss' },
  { id: 'want', label: 'Schönes', hint: 'Freizeit, Essen gehen, Abos, Geschenke' },
  { id: 'save', label: 'Sparen', hint: 'Depot und Umbuchungen mit „Sparen“ im Zweck' },
]

export const PRESETS: { target: Target; hint: string }[] = [
  { target: [50, 30, 20], hint: 'Die bekannte Faustregel' },
  { target: [60, 20, 20], hint: 'Bei höheren Fixkosten' },
  { target: [70, 20, 10], hint: 'Wenn Miete und Einkauf viel brauchen' },
]
export const DEFAULT_TARGET: Target = [50, 30, 20]

const NEEDS = new Set(['lebensmittel', 'drogerie', 'haushalt', 'wohnen', 'nebenkosten', 'mobilitaet', 'gesundheit'])
/** Vorschlag, wohin eine Kategorie gehört */
export const suggestedGroup = (catId: string): Group => (NEEDS.has(catId) ? 'need' : 'want')

export const isTarget = (t: unknown): t is Target =>
  Array.isArray(t) && t.length === 3 && t.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) && t[0] + t[1] + t[2] === 100

export type SplitRow = { group: Group; label: string; amount: number; share: number; target: number; cats: SplitData['categories'] }

/** Anteile am gemeinsamen Geld; null, solange kein voller Monat mit Einzahlungen da ist */
export function splitRows(d: SplitData, groups: Record<string, Group>, target: Target): SplitRow[] | null {
  if (!d.months.length || d.income <= 0) return null
  return GROUPS.map(({ id, label }, i) => {
    const cats = d.categories.filter((c) => c.avg > 0 && (groups[c.id] ?? suggestedGroup(c.id)) === id).sort((a, b) => b.avg - a.avg)
    const amount = cats.reduce((s, c) => s + c.avg, 0) + (id === 'save' ? d.saving : 0)
    return { group: id, label, amount, share: (amount / d.income) * 100, target: target[i], cats }
  })
}

/** Welche Vorlage liegt am nächsten an dem, wie es gerade ist? */
export function closestPreset(rows: SplitRow[]): Target {
  const off = (t: Target) => rows.reduce((s, r, i) => s + Math.abs(r.share - t[i]), 0)
  return [...PRESETS].sort((a, b) => off(a.target) - off(b.target))[0].target
}

export const euro0 = (n: number) => `${Math.round(n).toLocaleString('de-DE')} €`

/** Der eine Satz unter den Balken: was bis zum Richtwert fehlt */
export function splitHint(d: SplitData, rows: SplitRow[]): string {
  const save = rows[2]
  const missing = (save.target / 100) * d.income - save.amount
  if (missing >= 1) return `Bis ${save.target} % Sparen fehlen ${euro0(missing)} im Monat.`
  return missing <= -1 ? `Ihr spart ${euro0(-missing)} im Monat mehr als der Richtwert.` : 'Beim Sparen trefft ihr den Richtwert genau.'
}

/** Vorschlag, wo man ansetzen könnte: größter Posten der Gruppe, die am weitesten über dem Richtwert liegt (nur ab 3 Punkten) */
export function splitTip(rows: SplitRow[]): string | null {
  const over = rows
    .filter((r) => r.group !== 'save' && r.share - r.target >= 3 && r.cats.length)
    .sort((a, b) => b.share - b.target - (a.share - a.target))[0]
  // „Nötiges“: Miete lässt sich nicht einfach senken, dann den größten beweglichen Posten nennen
  const cat = over?.cats.find((c) => c.id !== 'wohnen' && c.id !== 'nebenkosten')
  return over && cat ? `${over.label} liegt über dem Richtwert. Größter Posten, an dem ihr drehen könnt: ${cat.name}, im Schnitt ${euro0(cat.avg)}.` : null
}

/** Was vom eingezahlten Geld weder ausgegeben noch gespart wurde (negativ = mehr ausgegeben als eingezahlt) */
export const splitRest = (d: SplitData, rows: SplitRow[]) => d.income - d.other_transfers - rows.reduce((s, r) => s + r.amount, 0)
