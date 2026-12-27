// Eingekauft (Wunsch Jonathan 27.12.2026): Verschwindet etwas von der Bring!-Liste und steht unter „Zuletzt“, habt ihr es gekauft.
// Es landet in bought_items (Karte „Eingekauft“ zum Abgleichen). Gibt es dazu einen Tag „Ist da oder offen“ mit
// params.bring = true (z. B. Bananen), läuft ab dann die Haltbarkeit. Den Vergleich mit dem letzten Stand macht RPC bring_sync.
// Läuft bei jedem Laden der Liste mit; die Datenbank wird nur gefragt, wenn sich die Liste geändert hat, sonst alle 5 Min.
import { adminClient } from './http.ts'
import { sameFood } from './shelfLife.ts'

type Item = { name: string; specification: string }
const db = adminClient()
const KEEP_MS = 5 * 60_000

/** Lebensmittel, deren Tage von selbst starten (5 Min gemerkt); null = „Nicht vergessen“ ist aus */
let foods: { at: number; list: { id: string; title: string }[] | null } | null = null
async function watched() {
  if (foods && Date.now() - foods.at < KEEP_MS) return foods.list
  const [{ data: mod }, { data: tags, error }] = await Promise.all([
    db.from('modules').select('enabled').eq('id', 'nichtvergessen').maybeSingle(),
    db.from('nfc_actions').select('id, label, params').eq('type', 'fresh').eq('enabled', true).contains('params', { bring: true, state: 'da' }),
  ])
  if (error) throw new Error(error.message)
  const list = mod?.enabled ? (tags ?? []).map((t) => ({ id: t.id as string, title: String((t.params as { title?: string }).title || t.label) })) : null
  foods = { at: Date.now(), list }
  return list
}

/** Letzter Stand dieser Function-Instanz; der verbindliche liegt in bring_session.on_list (andere Instanzen schreiben mit) */
let last: { at: number; key: string } | null = null

export async function trackBought(list: { items: Item[]; recent: Item[] }): Promise<void> {
  try {
    const all = await watched()
    // ganz leer = Bring! hat nichts Brauchbares geliefert
    if (!all || (!list.items.length && !list.recent.length)) return
    const key = JSON.stringify(list.items.map((i) => i.name).sort())
    if (last && last.key === key && Date.now() - last.at < KEEP_MS) return
    const row = (i: Item) => ({ name: i.name, spec: i.specification, tag: all.find((f) => sameFood(i, f.title))?.id ?? null })
    const { error } = await db.rpc('bring_sync', { p_list: list.items.map(row), p_recent: list.recent.map(row) })
    if (error) throw new Error(error.message)
    last = { at: Date.now(), key }
  } catch (e) {
    // die Einkaufsliste soll trotzdem kommen
    console.error('Eingekauft', e)
  }
}
