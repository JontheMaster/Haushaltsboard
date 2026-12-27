// Bring!-Einkaufsliste. GET liefert die Liste, POST hakt ab, setzt zurück oder fügt hinzu.
// Anbindung an Bring!: ../_shared/bring.ts
import { addItems, change, getItems, parseItems } from '../_shared/bring.ts'
import { trackBought } from '../_shared/bought.ts'
import { corsHeaders, json, requireMember } from '../_shared/http.ts'

/** Liste laden; nebenbei merken, welche Lebensmittel gerade gekauft wurden (Nicht vergessen) */
async function load() {
  const list = await getItems()
  await trackBought(list)
  return list
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })

  const denied = await requireMember(req)
  if (denied) return denied

  try {
    if (req.method === 'GET') return json(req, await load())

    if (req.method === 'POST') {
      const { action, name, specification = '', text, items } = await req.json()
      // mehrere Artikel auf einmal, z. B. Zutaten eines eingeplanten Essens
      if (action === 'addMany' && Array.isArray(items) && items.length && items.length <= 60) {
        const clean = items
          .filter((i) => i && typeof i.name === 'string' && i.name.trim())
          .map((i) => ({
            name: String(i.name).trim().slice(0, 80),
            specification: String(i.specification ?? '')
              .trim()
              .slice(0, 80),
          }))
        await addItems(clean)
        return json(req, await load())
      }
      // freier Text aus dem Eingabefeld, z. B. „Milch, 2 Liter“ oder „Milch und Eier“
      if (action === 'addText' && typeof text === 'string' && text.trim()) {
        await addItems(parseItems(text))
        return json(req, await load())
      }
      if (!['complete', 'add'].includes(action) || typeof name !== 'string' || !name) {
        return json(req, { error: 'action (complete|add|addText|addMany) und name, text bzw. items nötig' }, 400)
      }
      await change(action, name, specification)
      return json(req, await load())
    }

    return json(req, { error: 'Methode nicht erlaubt' }, 405)
  } catch (e) {
    console.error(e)
    return json(req, { error: 'Bring! gerade nicht erreichbar' }, 502)
  }
})
