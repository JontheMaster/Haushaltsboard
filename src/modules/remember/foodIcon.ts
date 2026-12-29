import { shelfLife } from './shelfLife'

// Passendes Symbol zum Lebensmittel (Namen aus ICONS in nfcStore), erkannt am Namen wie die Haltbarkeit

/** Genauer als die Haltbarkeits-Gruppe */
const BY_WORD: [RegExp, string][] = [
  [/baguette|ciabatta|fladenbrot/, 'Baguette'],
  [/croissant|breze/, 'Croissant'],
  [/erdbeer/, 'Strawberry'],
  [/kirsche/, 'Cherry'],
  [/pizza/, 'Pizza'],
]

const BY_LABEL: Record<string, string> = {
  Bananen: 'Banana',
  Beeren: 'Strawberry',
  Heidelbeeren: 'Grape',
  Trauben: 'Grape',
  Avocado: 'Avocado',
  Äpfel: 'Apple',
  Birnen: 'Pear',
  Zitrusfrüchte: 'Citrus',
  Kiwis: 'Kiwi',
  Steinobst: 'Apple',
  Obstsalat: 'Salad',
  Tomaten: 'Tomato',
  Gurke: 'Cucumber',
  Zucchini: 'Cucumber',
  Paprika: 'BellPepper',
  Salat: 'Salad',
  'Geschnittener Salat': 'LeafyGreen',
  Pilze: 'Mushroom',
  Brokkoli: 'LeafyGreen',
  Karotten: 'Carrot',
  Kräuter: 'LeafyGreen',
  Kartoffeln: 'Potato',
  Brot: 'Bread',
  Toast: 'Bread',
  Brötchen: 'Bread',
  Kuchen: 'CakeSlice',
  Milch: 'Milk',
  Pflanzendrink: 'Milk',
  Kokosmilch: 'Milk',
  Buttermilch: 'Milk',
  Sahne: 'Yogurt',
  Schmand: 'Yogurt',
  Joghurt: 'Yogurt',
  Quark: 'Yogurt',
  Frischkäse: 'Cheese',
  Mozzarella: 'Cheese',
  Feta: 'Cheese',
  Weichkäse: 'Cheese',
  'Käse in Scheiben': 'Cheese',
  Käse: 'Cheese',
  Parmesan: 'Cheese',
  Hackfleisch: 'Beef',
  Geflügel: 'Drumstick',
  Fleisch: 'Beef',
  Fisch: 'Fish',
  Räucherlachs: 'Fish',
  'Wurst und Schinken': 'Ham',
  Eier: 'Egg',
  Apfelmus: 'Jar',
  'Passierte Tomaten': 'Jar',
  Pesto: 'Jar',
  Hummus: 'Jar',
  Konserve: 'Jar',
  Oliven: 'Jar',
  Marmelade: 'Jar',
  Mayonnaise: 'Jar',
  Senf: 'Jar',
  Saft: 'CupSoda',
  Smoothie: 'CupSoda',
  Wein: 'BottleWine',
  Sekt: 'BottleWine',
  Essensreste: 'Soup',
  'Gekochter Reis': 'Soup',
  'Gekochte Nudeln': 'Soup',
  'Nudel- oder Kartoffelsalat': 'Salad',
  'Frische Teigwaren': 'Soup',
}

/** Symbol zum Namen, null = nicht erkannt */
export function foodIcon(name: string): string | null {
  const text = name.toLowerCase()
  // Zusätze wie „mit Erdbeeren“ zählen nicht
  const word = BY_WORD.find(([re]) => re.test(text.split(/\s(?:mit|ohne|aus)\s/)[0]))
  if (word) return word[1]
  const food = shelfLife(name, 'da')
  return (food && BY_LABEL[food.label]) ?? null
}

/** Nichtssagende Symbole: dann lieber das vom Lebensmittel */
const PLAIN = new Set(['Nfc', 'Utensils', 'Package', 'ShoppingCart'])

/** Selbst gewählte Symbole bleiben */
export const freshIcon = (f: { label: string; icon: string }) => (PLAIN.has(f.icon) ? (foodIcon(f.label) ?? f.icon) : f.icon)
