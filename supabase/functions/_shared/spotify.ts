// Spotify: Anmeldung erneuern und Musik starten (genutzt von `spotify` = Kachel „Musik“ und `alexa` = „spiel unsere Playlist“).
// Geräte-IDs sind laut Spotify nicht von Dauer, darum merkt sich das Board nur den Namen und sucht das Gerät jedes Mal neu.
// deno-lint-ignore-file no-explicit-any

import { findDevice, type Playlist, type Speaker, type SpotifyDevice } from './spotifyConfig.ts'

type Db = any
export type Account = { member_id: string; refresh_token: string; access_token: string | null; expires_at: string | null; scopes: string }
const API = 'https://api.spotify.com/v1'
export const PLAY_SCOPE = 'user-modify-playback-state'
export const LIST_SCOPE = 'playlist-read-private'
export const canPlay = (a: Pick<Account, 'scopes'>) => a.scopes.split(' ').includes(PLAY_SCOPE)

export type PlayResult = { ok: true; speaker: string; memberId: string } | { ok: false; reason: 'reconnect' | 'speaker' | 'premium' | 'spotify' }

/** Was man der Person sagt (Kachel und Alexa) */
export const PLAY_ERRORS: Record<'reconnect' | 'speaker' | 'premium' | 'spotify', string> = {
  reconnect: 'Verbinde Spotify am Handy einmal neu, dann darf das Board Musik starten.',
  speaker: 'Der Lautsprecher ist bei Spotify gerade nicht zu finden.',
  premium: 'Spotify lässt das Abspielen dort gerade nicht zu.',
  spotify: 'Spotify antwortet gerade nicht. Probier es gleich noch mal.',
}

export async function loadAccounts(db: Db): Promise<Account[]> {
  const { data } = await db.from('spotify_accounts').select('member_id, refresh_token, access_token, expires_at, scopes')
  return data ?? []
}

export async function tokenRequest(body: Record<string, string>) {
  const id = Deno.env.get('SPOTIFY_CLIENT_ID')?.trim()
  const secret = Deno.env.get('SPOTIFY_CLIENT_SECRET')?.trim()
  const resp = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${btoa(`${id}:${secret}`)}` },
    body: new URLSearchParams(body),
  })
  const data = await resp.json().catch(() => ({}))
  if (!resp.ok) throw new Error(`Spotify-Token: ${resp.status} ${data.error ?? ''}`)
  return data as { access_token: string; refresh_token?: string; expires_in: number; scope?: string }
}

/** Gültiger Zugangsschlüssel; läuft er ab, mit dem refresh_token erneuern */
export async function accessToken(db: Db, a: Account): Promise<string> {
  if (a.access_token && a.expires_at && new Date(a.expires_at).getTime() > Date.now() + 60_000) return a.access_token
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: a.refresh_token })
  const patch = {
    access_token: t.access_token,
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    // Spotify schickt manchmal einen neuen refresh_token mit
    ...(t.refresh_token ? { refresh_token: t.refresh_token } : {}),
  }
  await db.from('spotify_accounts').update(patch).eq('member_id', a.member_id)
  Object.assign(a, patch)
  return t.access_token
}

/** Aufruf bei Spotify mit dem Konto einer Person */
export async function api(db: Db, a: Account, path: string, method = 'GET', body?: unknown): Promise<Response> {
  return await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken(db, a)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
}

export async function devicesOf(db: Db, a: Account): Promise<SpotifyDevice[]> {
  const r = await api(db, a, '/me/player/devices')
  return r.ok ? ((await r.json()).devices ?? []) : []
}

/**
 * Playlist auf einem Lautsprecher starten. Zuerst mit dem Konto, aus dem die Playlist kommt (private Playlists),
 * sonst mit dem anderen. Gemischt: bei einem zufälligen Lied anfangen, damit nicht jedes Mal dasselbe zuerst läuft.
 */
export async function playPlaylist(db: Db, list: Playlist, speaker: Speaker, shuffle: boolean): Promise<PlayResult> {
  const accounts = (await loadAccounts(db)).filter(canPlay).sort((a, b) => Number(b.member_id === list.memberId) - Number(a.member_id === list.memberId))
  if (!accounts.length) return { ok: false, reason: 'reconnect' }
  let reason: 'speaker' | 'premium' | 'spotify' = 'speaker'
  for (const a of accounts) {
    try {
      const device = findDevice(await devicesOf(db, a), speaker.name)
      if (!device) continue
      const target = `device_id=${encodeURIComponent(device.id!)}`
      const start = (body: unknown) => api(db, a, `/me/player/play?${target}`, 'PUT', body)
      const position = shuffle && list.tracks > 1 ? Math.floor(Math.random() * list.tracks) : 0
      let r = await start({ context_uri: list.uri, ...(position ? { offset: { position } } : {}) })
      // Lied an dieser Stelle nicht spielbar oder Playlist inzwischen kürzer: von vorn
      if (!r.ok && position && r.status !== 401 && r.status !== 429) r = await start({ context_uri: list.uri })
      if (!r.ok) {
        console.error('spotify play', r.status, (await r.text()).slice(0, 200))
        reason = r.status === 403 ? 'premium' : r.status === 404 ? 'speaker' : 'spotify'
        continue
      }
      // Spotify garantiert keine Reihenfolge der Befehle, darum erst kurz warten; klappt es nicht, läuft die Musik trotzdem
      await new Promise((done) => setTimeout(done, 700))
      const s = await api(db, a, `/me/player/shuffle?state=${shuffle}&${target}`, 'PUT').catch(() => null)
      if (s && !s.ok) console.error('spotify shuffle', s.status)
      return { ok: true, speaker: speaker.label, memberId: a.member_id }
    } catch (e) {
      console.error('spotify play', e)
      reason = 'spotify'
    }
  }
  return { ok: false, reason }
}
