// Anmeldung des Fernseh-Launchers: Kurzbefehl-Token einer Person (nur SHA-256-Hash gespeichert), nie das Tablet.
import { adminClient } from './http.ts'

const db = adminClient()

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// geprüfte Tokens 5 Min pro Instanz merken (Long-Polling fragt etwa alle 25 s)
const checked = new Map<string, number>()

export async function launcherAllowed(req: Request): Promise<boolean> {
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
