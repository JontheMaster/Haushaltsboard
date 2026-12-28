// Smoothies: Zutatenzeilen zerlegen und für Bring! vorbereiten (Tests in logic.test.ts)

export type SmoothieColor = 'banane' | 'mango' | 'beere' | 'gruen' | 'heidelbeere'

export const COLORS: { id: SmoothieColor; label: string }[] = [
  { id: 'banane', label: 'Banane' },
  { id: 'mango', label: 'Mango' },
  { id: 'beere', label: 'Erdbeere' },
  { id: 'gruen', label: 'Grün' },
  { id: 'heidelbeere', label: 'Heidelbeere' },
]

const NUM = '(?:\\d+(?:[.,/]\\d+)?[½¼¾⅓⅔]?|[½¼¾⅓⅔])'
const UNIT = '(?:ml|cl|dl|l|g|kg|EL|TL|Stück|Stk\\.?|Dosen?|Becher|Kugeln?|Handvoll|Prisen?|Schuss|Spritzer|Päckchen|Pck\\.?|Scheiben?|Tassen?)'
const LINE = new RegExp(`^(${NUM}(?:\\s*[-–]\\s*${NUM})?(?:\\s*${UNIT}(?=\\s))?|${UNIT}(?=\\s))\\s+(.+)$`)

/** „½–1 Banane“ → Menge „½–1“, Name „Banane“; „250 ml Milch“ → „250 ml“ + „Milch“ */
export function splitLine(line: string): { qty: string; name: string } {
  const t = line.trim().replace(/\s+/g, ' ')
  const m = t.match(LINE)
  return m ? { qty: m[1], name: m[2] } : { qty: '', name: t }
}

// steht meist im Schrank: anbieten, aber nicht vorausgewählt
const PANTRY = /^(vanille|vanillin)?zucker$|^honig$|sirup$|^zimt$|^zitronensaft$/i
// macht man selbst, gehört nie auf die Einkaufsliste
const NEVER = /^(eiswürfel|crushed ice|eis|wasser|leitungswasser)$/i
// „(wenn vorhanden)“, „(nach Lust)“, „(im Sommer)“
const OPTIONAL = /\((?:[^)]*\b)?(wenn vorhanden|nach lust|nach belieben|im sommer|optional)\b/i

export type ShopRow = { line: string; name: string; spec: string; usual: boolean; optional: boolean }

/** Zutaten für die Einkaufsliste: nur der Name (Mengen sind egal, Wunsch Jonathan), nichts doppelt */
export function shopRows(lines: string[]): ShopRow[] {
  const rows: ShopRow[] = []
  for (const line of lines) {
    const { qty, name: full } = splitLine(line)
    // „Zucker oder Honig“, „Ananas (klein)“, „Joghurt, natur“ → erstes Wort zählt
    const base = full
      .replace(/\(.*?\)/g, '')
      .split(/,| oder /)[0]
      .trim()
    if (!base || NEVER.test(base)) continue
    const name = base.charAt(0).toUpperCase() + base.slice(1)
    if (rows.some((r) => r.name.toLowerCase() === name.toLowerCase())) continue
    rows.push({ line, name, spec: /\bDosen?$/.test(qty) ? 'Dose' : '', usual: PANTRY.test(base), optional: OPTIONAL.test(line) })
  }
  return rows
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Suche in Name und Zutaten, ohne Groß/klein und Akzente („frappe“ findet „Frappé“) */
export function matches(s: { title: string; ingredients: string[] }, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const text = fold([s.title, ...s.ingredients].join(' '))
  return words.every((w) => text.includes(w))
}

/** Textfeld → Zeilen, ohne Leerzeilen und (bei Schritten) ohne getippte Nummern */
export const toLines = (text: string, numbered = false) =>
  text
    .split('\n')
    .map((l) => (numbered ? l.replace(/^\s*\d+[.)]\s+/, '') : l).trim())
    .filter(Boolean)

export type FruitId = 'banane' | 'erdbeere' | 'kiwi' | 'mango' | 'ananas' | 'heidelbeere' | 'apfel' | 'orange'

// Reihenfolge zählt: „Ananas“ und „Banane“ vor „Apfel“
const FRUITS: [FruitId, RegExp][] = [
  ['ananas', /ananas/i],
  ['banane', /banane/i],
  ['erdbeere', /erdbeer|himbeer/i],
  ['heidelbeere', /heidelbeer|blaubeer|brombeer/i],
  ['kiwi', /kiwi/i],
  ['mango', /mango|pfirsich/i],
  ['orange', /orange|mandarine/i],
  ['apfel', /apfel|äpfel/i],
]
const COLOR_FRUIT: Record<SmoothieColor, FruitId> = { banane: 'banane', mango: 'mango', beere: 'erdbeere', gruen: 'kiwi', heidelbeere: 'heidelbeere' }

export const fruitOf = (text: string): FruitId | null => FRUITS.find(([, re]) => re.test(text))?.[0] ?? null

/** Welche Früchte zeigt der Smoothie? Die aus dem Namen zuerst, höchstens drei; ohne Obst passend zur Farbe */
export function fruitsOf(s: { title: string; color: SmoothieColor; ingredients: string[] }): FruitId[] {
  const main = COLOR_FRUIT[s.color]
  const inside = s.ingredients.flatMap((l) => fruitOf(l) ?? [])
  const list = [fruitOf(s.title), inside.includes(main) ? main : null, ...inside].filter((f): f is FruitId => !!f)
  return list.length ? [...new Set(list)].slice(0, 3) : [main]
}

// Farbe der Schicht im Glas (nur Tokens aus dem Design System)
const LAYERS: [RegExp, string][] = [
  [/erdbeereis/i, 'var(--coral-200)'],
  [/vanilleeis|haferflocken/i, 'var(--honey-200)'],
  [/milch|joghurt|quark|kokos/i, 'var(--sm-milk)'],
  [/eis(würfel)?$|crushed ice|wasser/i, 'var(--sm-ice)'],
  [/honig|sirup|zucker/i, 'var(--apricot-400)'],
  [/zitrone|limette/i, 'var(--moss-400)'],
  [/ananas/i, 'var(--honey-400)'],
  [/banane/i, 'var(--honey-600)'],
  [/erdbeer|himbeer/i, 'var(--coral-600)'],
  [/heidelbeer|blaubeer|brombeer/i, 'var(--cal-purple)'],
  [/kiwi|spinat|minze/i, 'var(--cal-lime)'],
  [/apfel|äpfel/i, 'var(--moss-600)'],
  [/mango|orange|pfirsich/i, 'var(--apricot-600)'],
]
export const layerColor = (line: string): string => LAYERS.find(([re]) => re.test(splitLine(line).name.replace(/\s*\(.*?\)/g, '')))?.[1] ?? 'var(--sm)'

export const isOptional = (line: string) => OPTIONAL.test(line)

/** Ist alles Nötige im Glas? Freiwilliges („wenn vorhanden“) braucht es nicht */
export function isComplete(lines: string[], done: ReadonlySet<number>): boolean {
  const need = lines.flatMap((l, i) => (isOptional(l) ? [] : [i]))
  return need.length ? need.every((i) => done.has(i)) : done.size > 0 && done.size === lines.length
}
