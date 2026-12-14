// Fernseh-Launcher (PlayStation-Modus, Wunsch Jonathan 14.12.2026, docs/fernseher-steuerung.md).
// Der Launcher fragt mit seinem Kurzbefehl-Token (Authorization: Bearer nfc_…) und bekommt immer HTTP 200 mit JSON (401 bei ungültigem Token):
//   POST { action: 'next' }  → Long-Polling: wartet bis zu 25 s auf einen offenen Befehl, liefert ihn genau einmal aus
//                              { ok, command: { id, type, created_at, expires_at, payload } | null }
//                              type playstation | power_on | watch_live (payload { provider: 'joyn', channel: 'sport1', title }), sonst payload null
//   POST { action: 'ack', id, ok, state?, error? } → Rückmeldung zum Befehl speichern, Stand übernehmen
//   POST { action: 'state', state: { playstation, screen, foreground? } } → aktueller Stand (PS4 an/aus, auch per Controller)
// Befehle legen App-Knopf und Alexa über die RPC tv_request an (verfallen nach 60 s, nie doppelt offen).
// verify_jwt aus, Schutz über den Token (member_tokens, nur SHA-256-Hash gespeichert).
import { adminClient } from '../_shared/http.ts'

const db = adminClient()
const WAIT_MS = 25_000
const STEP_MS = 2_000

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// geprüfte Tokens 5 Min pro Instanz merken (Long-Polling fragt etwa alle 25 s)
const checked = new Map<string, number>()

/** gültiger Token einer Person (nicht das Tablet) */
async function allowed(req: Request): Promise<boolean> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!/^nfc_[0-9a-f]{48}$/.test(token)) return false
  if ((checked.get(token) ?? 0) > Date.now()) return true
  const { data } = await db
    .from('member_tokens')
    .select('id, member')
    .eq('token_hash', await sha256Hex(token))
    .eq('revoked', false)
    .maybeSingle()
  if (!data) return false
  const { data: m } = await db.from('members').select('is_board').eq('id', data.member).maybeSingle()
  if (!m || m.is_board) return false
  // last_used_at höchstens alle 10 Min schreiben (Long-Polling fragt sehr oft)
  await db
    .from('member_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id)
    .or(`last_used_at.is.null,last_used_at.lt.${new Date(Date.now() - 10 * 60_000).toISOString()}`)
  if (checked.size > 50) checked.clear()
  checked.set(token, Date.now() + 5 * 60_000)
  return true
}

type State = { playstation?: string; screen?: string; foreground?: string }

/** Stand übernehmen; „seit“ nur neu setzen, wenn die PS4 gerade angeht */
async function saveState(state: State | undefined) {
  if (!state || typeof state !== 'object') return
  const { data: cur } = await db.from('tv_state').select('playstation, playstation_since').eq('id', 1).maybeSingle()
  const ps = state.playstation === 'on' || state.playstation === 'off' ? state.playstation : (cur?.playstation ?? null)
  const since = ps === 'on' ? (cur?.playstation === 'on' && cur.playstation_since ? cur.playstation_since : new Date().toISOString()) : null
  await db.from('tv_state').upsert({
    id: 1,
    playstation: ps,
    screen: typeof state.screen === 'string' ? state.screen.slice(0, 20) : undefined,
    foreground: typeof state.foreground === 'string' ? state.foreground.slice(0, 120) : undefined,
    playstation_since: since,
    updated_at: new Date().toISOString(),
  })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function next() {
  const until = Date.now() + WAIT_MS
  while (true) {
    const { data } = await db.rpc('tv_claim_command')
    const c = (data as { id: string; type: string; created_at: string; expires_at: string; payload: unknown }[] | null)?.[0]
    if (c) return { ok: true, command: { id: c.id, type: c.type, created_at: c.created_at, expires_at: c.expires_at, payload: c.payload ?? null } }
    if (Date.now() + STEP_MS > until) return { ok: true, command: null }
    await sleep(STEP_MS)
  }
}

const reply = (body: unknown, status = 200) => Response.json(body, { status })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ ok: false, error: 'Nur POST' }, 405)
  try {
    if (!(await allowed(req))) return reply({ ok: false, error: 'Token ungültig oder widerrufen' }, 401)
    const body = await req.json().catch(() => ({}))
    if (body.action === 'next') return reply(await next())
    if (body.action === 'ack') {
      if (typeof body.id !== 'string') return reply({ ok: false, error: 'id fehlt' })
      await db
        .from('tv_commands')
        .update({
          acked_at: new Date().toISOString(),
          ok: body.ok === true,
          error: typeof body.error === 'string' ? body.error.slice(0, 300) : null,
          state: body.state ?? null,
        })
        .eq('id', body.id)
      await saveState(body.state)
      return reply({ ok: true })
    }
    if (body.action === 'state') {
      await saveState(body.state)
      return reply({ ok: true })
    }
    return reply({ ok: false, error: 'Unbekannte Aktion' })
  } catch (e) {
    console.error(e)
    return reply({ ok: false, error: 'Board gerade nicht erreichbar' }, 502)
  }
})
