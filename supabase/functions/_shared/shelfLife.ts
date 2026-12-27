// Richtwerte für die Haltbarkeit (Wunsch Jonathan 27.12.2026): erkennt das Lebensmittel am Namen und schlägt Tage vor, im
// NFC-Baustein „Ist da oder offen“. `da` = Tage ab dem Kauf (frisch bzw. frisch gekocht), `offen` = Tage ab dem Öffnen (gekühlt).
// Kein `da` = verpackte Ware, da zählt das Datum auf der Packung.
// Belegt (Zu gut für die Tonne, Öko-Test, Tafel/Verbraucherzentrale Hamburg, Aldi Süd): Milch, Pflanzendrinks, Käse, Frischkäse,
// Fleisch, Fisch, frische Teigwaren, gekochte Nudeln, Konserven, geschnittener Salat, Beeren, Saft, Mayonnaise, Ketchup, Senf,
// Tomatenmark, Marmelade, Räucherlachs. Der Rest sind vorsichtige Erfahrungswerte.
// Bei Spannen steht eher der kürzere Wert.

type Food = { label: string; words: string; da?: number; offen?: number }

/** Wörter ohne Umlaute (ä → a, ß → ss), mit Leerzeichen getrennt; „_“ steht für ein Leerzeichen im Namen */
// prettier-ignore
const FOODS: Food[] = [
  // Obst
  { label: 'Bananen', words: 'banane', da: 5 },
  { label: 'Beeren', words: 'beere erdbeere himbeere brombeere johannisbeere', da: 2 },
  { label: 'Heidelbeeren', words: 'heidelbeere blaubeere', da: 5 },
  { label: 'Trauben', words: 'traube weintraube', da: 5 },
  { label: 'Avocado', words: 'avocado', da: 4 },
  { label: 'Äpfel', words: 'apfel', da: 21 },
  { label: 'Birnen', words: 'birne', da: 6 },
  { label: 'Zitrusfrüchte', words: 'orange mandarine clementine zitrone limette grapefruit', da: 14 },
  { label: 'Kiwis', words: 'kiwi', da: 7 },
  { label: 'Mango', words: 'mango papaya', da: 5 },
  { label: 'Steinobst', words: 'pfirsich nektarine aprikose pflaume zwetschge kirsche', da: 4 },
  { label: 'Ananas', words: 'ananas', da: 4, offen: 3 },
  { label: 'Melone', words: 'melone', da: 7, offen: 3 },
  { label: 'Obstsalat', words: 'obstsalat', da: 1 },
  // Gemüse
  { label: 'Tomaten', words: 'tomate', da: 7 },
  { label: 'Gurke', words: 'gurke', da: 6 },
  { label: 'Paprika', words: 'paprika', da: 7 },
  { label: 'Zucchini', words: 'zucchini aubergine', da: 6 },
  { label: 'Salat', words: 'salat kopfsalat', da: 4 },
  { label: 'Geschnittener Salat', words: 'rucola feldsalat babyspinat spinat salatmix schnittsalat', da: 3, offen: 2 },
  { label: 'Pilze', words: 'pilz champignon', da: 4 },
  { label: 'Brokkoli', words: 'brokkoli broccoli blumenkohl', da: 5 },
  { label: 'Karotten', words: 'karotte mohre', da: 14 },
  { label: 'Spargel', words: 'spargel', da: 3 },
  { label: 'Kräuter', words: 'krauter basilikum petersilie schnittlauch koriander minze', da: 4 },
  { label: 'Kartoffeln', words: 'kartoffel susskartoffel', da: 21 },
  { label: 'Zwiebeln', words: 'zwiebel', da: 28 },
  // Brot
  { label: 'Brot', words: 'brot baguette', da: 4 },
  { label: 'Toast', words: 'toast toastbrot', offen: 6 },
  { label: 'Brötchen', words: 'brotchen semmel breze croissant', da: 1 },
  { label: 'Kuchen', words: 'kuchen torte', da: 3 },
  // Milch und Käse
  { label: 'Milch', words: 'milch vollmilch frischmilch h-milch hmilch', offen: 3 },
  { label: 'Pflanzendrink', words: 'hafermilch haferdrink sojamilch sojadrink mandelmilch mandeldrink reisdrink', offen: 7 },
  { label: 'Kokosmilch', words: 'kokosmilch', offen: 3 },
  { label: 'Buttermilch', words: 'buttermilch kefir', offen: 3 },
  { label: 'Sahne', words: 'sahne schlagsahne kochsahne', offen: 3 },
  { label: 'Schmand', words: 'schmand saure_sahne sauerrahm creme_fraiche', offen: 4 },
  { label: 'Joghurt', words: 'joghurt jogurt skyr', offen: 4 },
  { label: 'Quark', words: 'quark', offen: 3 },
  { label: 'Frischkäse', words: 'frischkase ricotta mascarpone huttenkase', offen: 5 },
  { label: 'Mozzarella', words: 'mozzarella burrata', offen: 2 },
  { label: 'Feta', words: 'feta hirtenkase halloumi', offen: 5 },
  { label: 'Weichkäse', words: 'camembert brie weichkase', offen: 7 },
  { label: 'Käse in Scheiben', words: 'scheibenkase reibekase streukase geriebener_kase', offen: 7 },
  { label: 'Käse', words: 'kase gouda bergkase emmentaler', offen: 14 },
  { label: 'Parmesan', words: 'parmesan grana_padano', offen: 21 },
  // Fleisch, Fisch, Eier
  { label: 'Hackfleisch', words: 'hackfleisch hack mett', da: 1, offen: 1 },
  { label: 'Geflügel', words: 'hahnchen huhn hahnchenbrust pute putenbrust geflugel', da: 1, offen: 1 },
  { label: 'Fleisch', words: 'fleisch steak schnitzel gulasch', da: 2, offen: 1 },
  { label: 'Fisch', words: 'fisch lachs forelle garnele', da: 1, offen: 1 },
  { label: 'Räucherlachs', words: 'raucherlachs raucherforelle', offen: 1 },
  { label: 'Wurst und Schinken', words: 'wurst schinken salami aufschnitt', offen: 3 },
  { label: 'Eier', words: 'eier', da: 21 },
  { label: 'Tofu', words: 'tofu tempeh seitan', offen: 3 },
  // Glas, Dose, Aufstrich
  { label: 'Apfelmus', words: 'apfelmus apfelmark', offen: 4 },
  { label: 'Passierte Tomaten', words: 'passierte_tomate passata tomatensauce tomatensosse tomatensugo dosentomate gehackte_tomate', offen: 3 },
  { label: 'Tomatenmark', words: 'tomatenmark', offen: 60 },
  { label: 'Pesto', words: 'pesto', offen: 5 },
  { label: 'Hummus', words: 'hummus aufstrich brotaufstrich guacamole tzatziki dip', offen: 3 },
  { label: 'Konserve', words: 'mais kichererbse kidneybohne konserve', offen: 3 },
  { label: 'Oliven', words: 'olive antipasti', offen: 7 },
  { label: 'Marmelade', words: 'marmelade konfiture', offen: 28 },
  { label: 'Mayonnaise', words: 'mayonnaise mayo remoulade', offen: 28 },
  { label: 'Ketchup', words: 'ketchup grillsosse grillsauce bbq-sauce', offen: 60 },
  { label: 'Senf', words: 'senf', offen: 60 },
  // Getränke
  { label: 'Saft', words: 'saft', offen: 5 },
  { label: 'Smoothie', words: 'smoothie', da: 1, offen: 1 },
  { label: 'Wein', words: 'wein weisswein rotwein', offen: 3 },
  { label: 'Sekt', words: 'sekt prosecco', offen: 1 },
  // Gekochtes
  { label: 'Essensreste', words: 'rest essensrest suppe eintopf auflauf curry chili sosse sauce bolognese gekochte_kartoffel', da: 2 },
  { label: 'Gekochter Reis', words: 'gekochter_reis reisrest milchreis', da: 1 },
  { label: 'Gekochte Nudeln', words: 'gekochte_nudel nudelrest', da: 2 },
  { label: 'Nudel- oder Kartoffelsalat', words: 'nudelsalat kartoffelsalat', da: 2, offen: 2 },
  { label: 'Frische Teigwaren', words: 'gnocchi spatzle tortellini ravioli frische_pasta frische_nudel', da: 3, offen: 2 },
]

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('ß', 'ss')

const WORDS = FOODS.flatMap((food) => food.words.split(' ').map((w) => ({ food, word: w.replaceAll('_', ' ') })))
/** nur Beugung darf folgen, sonst wäre „Milchschokolade“ Milch und „Fischstäbchen“ Fisch */
const ENDING = '(?:e|n|en|es|er|s|chen)?'
const PATTERNS = WORDS.map(({ food, word }) => ({ food, word, re: new RegExp(`${word.replace('-', '\\-')}${ENDING}(?![a-z])`, 'g') }))
/** kurze Wörter nur am Wortanfang („Mais“ nicht in anderem, „Rest“, „Dip“, „Wein“ nicht in „Schwein“) */
const WHOLE = new Set(['dip', 'rest', 'mais', 'wein', 'hack', 'mett', 'brie', 'eier', 'chili', 'huhn', 'mayo', 'pute'])

export type ShelfLife = { label: string; days: number | null }

/**
 * Lebensmittel am Namen erkennen. Bei zusammengesetzten Wörtern zählt das Ende („Apfelsaft“ = Saft, „Salatgurke“ = Gurke),
 * bei mehreren Wörtern das letzte, ohne Zusätze wie „mit Erdbeeren“. `days` null = erkannt, aber kein Richtwert für diesen Fall.
 */
export function shelfLife(name: string, state: 'da' | 'offen'): ShelfLife | null {
  const text = fold(name).split(/\s(?:mit|ohne|von|vom|aus|in|im|fur)\s|[(,;]/)[0]
  if (/tiefkuhl|\btk\b|gefroren|getrocknet/.test(text)) return null
  let best: { food: Food; end: number; length: number } | null = null
  for (const { food, word, re } of PATTERNS)
    for (const m of text.matchAll(re)) {
      if (WHOLE.has(word) && /[a-z]/.test(text[m.index - 1] ?? '')) continue
      const end = m.index + m[0].length
      if (!best || end > best.end || (end === best.end && word.length > best.length)) best = { food, end, length: word.length }
    }
  return best && { label: best.food.label, days: best.food[state] ?? null }
}

/** Bescheid geben: bei einem Tag am selben Tag, bei langen Zeiten etwas früher */
export const suggestWarnDays = (days: number) => (days <= 1 ? 0 : days >= 14 ? 3 : 1)

/** Wortstamm für den Vergleich: „Äpfel“/„Apfel“, „Bananen“/„Banane“, „Grapefruits“/„Grapefruit“, „Bioäpfel“ */
const stem = (word: string) => word.replace(/^bio(?=.{4})/, '').replace(/(?<=.{3})(?:en|er|es|e|n|s)$/, '')
const stems = (text: string) =>
  fold(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(stem)

/**
 * Ist der Artikel aus Bring! dieses Lebensmittel? Ganze Wörter müssen passen: „Bio Äpfel“ ist „Apfel“, „Apfelsaft“ und
 * „Granatapfel“ nicht. Tiefgekühltes und Getrocknetes hält anders und zählt nicht.
 */
export function sameFood(item: { name: string; specification?: string }, food: string): boolean {
  if (/tiefkuhl|tiefgekuhl|\btk\b|gefroren|getrocknet/.test(fold(`${item.name} ${item.specification ?? ''}`))) return false
  const main = item.name.split(/\s(?:mit|ohne|von|vom|aus|für)\s|[(,;]/i)[0]
  const have = new Set(stems(main))
  const want = stems(food)
  if (!want.length || !want.every((w) => have.has(w))) return false
  // „Bananen Milch“ ist Milch
  const a = shelfLife(main, 'da')
  const b = shelfLife(food, 'da')
  return !a || !b || a.label === b.label
}
