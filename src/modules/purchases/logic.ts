// Anschaffungsliste: Rechnen und Eingaben prüfen (Tests in logic.test.ts)

export type Priority = 'bald' | 'irgendwann' | 'idee'

export const PRIORITIES: { id: Priority; label: string }[] = [
  { id: 'bald', label: 'Bald' },
  { id: 'irgendwann', label: 'Irgendwann' },
  { id: 'idee', label: 'Nur eine Idee' },
]

/** „1.299“, „1.299,50 €“, „249.99“ → Zahl; leer → null; nicht lesbar → undefined */
export function parsePrice(text: string): number | null | undefined {
  let t = text.replace(/€|eur(o)?/gi, '').replace(/\s/g, '')
  if (!t) return null
  if (!/^\d[\d.,]*$/.test(t)) return undefined
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  // nur Punkte: Dreiergruppen sind Tausender (1.299), sonst Dezimalpunkt (249.99)
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) && n < 1e8 ? Math.round(n * 100) / 100 : undefined
}

/** „ikea.de/kallax“ → „https://ikea.de/kallax“; leer → null; keine Web-Adresse → undefined */
export function parseLink(text: string): string | null | undefined {
  const t = text.trim()
  if (!t) return null
  // Teilen aus Shops bringt oft Text und Link zusammen: den Link herausnehmen
  const found = t.match(/https?:\/\/\S+/i)?.[0] ?? (/\s/.test(t) ? '' : `https://${t}`)
  try {
    const u = new URL(found)
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && u.href.length <= 2000 ? u.href : undefined
  } catch {
    return undefined
  }
}

/** „249 €“, „1.299,50 €“ (Cent nur, wenn es welche gibt) */
export const price = (n: number) => `${n.toLocaleString('de-DE', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`

/** Summe der eingetragenen Preise und wie viele Einträge keinen haben */
export function sumOf(items: { price: number | null }[]): { total: number; missing: number } {
  return {
    total: Math.round(items.reduce((s, i) => s + (i.price ?? 0), 0) * 100) / 100,
    missing: items.filter((i) => i.price === null).length,
  }
}
