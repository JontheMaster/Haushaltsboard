// Haltbarkeit beim Einkaufen starten (Wunsch Jonathan 27.12.2026): Verschwindet z. B. „Bananen“ von der Bring!-Liste und steht
// unter „Zuletzt“, habt ihr sie gekauft. Es gelten die Tage aus dem Tag „Ist da oder offen“ mit params.bring = true.
// Läuft bei jedem Laden der Liste mit; die Datenbank wird nur gefragt, wenn sich an diesen Lebensmitteln etwas geändert hat.
import { adminClient } from './http.ts'
import { sameFood } from './shelfLife.ts'

type Item = { name: string; specification: string }
const db = adminClient()
const KEEP_MS = 5 * 60_000

/** Lebensmittel, die von selbst starten (5 Min gemerkt) */
let foods: { at: number; list: { id: string; title: string }[] } | null = null
async function watched() {
  if (foods && Date.now() - foods.at < KEEP_MS) return foods.list
  const [{ data: mod }, { data: tags, error }] = await Promise.all([
    db.from('modules').select('enabled').eq('id', 'nichtvergessen').maybeSingle(),
    db.from('nfc_actions').select('id, label, params').eq('type', 'fresh').eq('enabled', true).contains('params', { bring: true, state: 'da' }),
  ])
  if (error) throw new Error(error.message)
  const list = mod?.enabled ? (tags ?? []).map((t) => ({ id: t.id as string, title: String((t.params as { title?: string }).title || t.label) })) : []
  foods = { at: Date.now(), list }
  return list
}

/** Letzter Stand dieser Function-Instanz; der verbindliche liegt in bring_session.watching (andere Instanzen schreiben mit) */
let last: { at: number; key: string } | null = null

export async function trackBought(list: { items: Item[]; recent: Item[] }): Promise<void> {
  try {
    const all = await watched()
    if (!all.length || (!list.items.length && !list.recent.length)) return
    const on = all.filter((f) => list.items.some((i) => sameFood(i, f.title))).map((f) => f.id)
    const key = on.sort().join()
    if (last && last.key === key && Date.now() - last.at < KEEP_MS) return
    const bought = all.filter((f) => !on.includes(f.id) && list.recent.some((i) => sameFood(i, f.title))).map((f) => f.id)
    const { error } = await db.rpc('bring_bought', { p_on: on, p_recent: bought })
    if (error) throw new Error(error.message)
    last = { at: Date.now(), key }
  } catch (e) {
    // die Einkaufsliste soll trotzdem kommen
    console.error('Haltbarkeit', e)
  }
}
