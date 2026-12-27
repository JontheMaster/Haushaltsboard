// Spotify „Läuft gerade“ und Musik starten. Pro Mitglied ein verbundenes Spotify-Konto; das Board fragt hier ab, was gerade läuft.
// Routen:
//   GET  ?action=now        → was gerade läuft (alle verbundenen Konten)
//   GET  ?action=status     → wer verbunden ist (und wer Musik starten darf), ob die App eingerichtet ist
//   GET  ?action=playlists  → alle Playlists der verbundenen Konten (zum Aussuchen)
//   GET  ?action=devices    → Lautsprecher, die Spotify gerade kennt
//   GET  ?action=music      → darf jemand abspielen? Erneuert nebenbei die Bilder (Links von Spotify laufen nach weniger als einem Tag ab)
//   POST {action:'play', uri, speaker}      → Playlist aus der Auswahl auf einem Lautsprecher starten (speaker = Name bei Spotify)
//   POST {action:'pause'|'resume'|'next', memberId} → laufende Wiedergabe steuern
//   POST {action:'move', memberId, speaker}  → laufende Musik auf einen anderen Lautsprecher umziehen
//   POST {action:'connect', returnTo} → Adresse der Spotify-Anmeldung
//   POST {action:'disconnect'}        → eigenes Konto trennen
//   GET  /callback          → Rückkehr von Spotify (ohne Login, daher verify_jwt aus; Schutz über state)
// Secrets: SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET
import { adminClient, corsHeaders, json, memberId } from '../_shared/http.ts'
import {
  type Account,
  accessToken,
  api,
  canPlay,
  devicesOf,
  LIST_SCOPE,
  loadAccounts,
  PLAY_ERRORS,
  playPlaylist,
  tokenRequest,
} from '../_shared/spotify.ts'
import { findDevice, musicConfig } from '../_shared/spotifyConfig.ts'

const db = adminClient()
const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative'
const CALLBACK = `${Deno.env.get('SUPABASE_URL')}/functions/v1/spotify/callback`
/** Nur zurück auf die eigene Seite */
const RETURN_PREFIXES = ['https://jonthemaster.github.io/Haushaltsboard/', 'http://localhost:5173/Haushaltsboard/']
const STATE_MAX_AGE_MS = 10 * 60 * 1000
/** So lange gilt eine Antwort von Spotify (Board und Handy fragen alle paar Sekunden) */
const CACHE_MS = 4000

type Playing = {
  memberId: string
  isPlaying: boolean
  title: string
  artists: string
  album: string
  image: string | null
  url: string | null
  progressMs: number
  durationMs: number
  device: string | null
  /** Woraus gespielt wird, z. B. die Playlist (Spotify-URI) */
  context: string | null
  /** Diese Anmeldung darf auch steuern (Pause, weiter) */
  canControl: boolean
  /** Zeitpunkt der Antwort, damit der Fortschritt im Browser weiterlaufen kann */
  at: number
}

function clientCreds(): { id: string; secret: string } | null {
  const id = Deno.env.get('SPOTIFY_CLIENT_ID')?.trim()
  const secret = Deno.env.get('SPOTIFY_CLIENT_SECRET')?.trim()
  return id && secret ? { id, secret } : null
}

// ───────── Was läuft ─────────

let cached: { at: number; body: unknown } | null = null

async function nowPlaying(a: Account): Promise<Playing | { memberId: string; error: string } | null> {
  try {
    const token = await accessToken(db, a)
    const resp = await fetch('https://api.spotify.com/v1/me/player?additional_types=episode', {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (resp.status === 204) return null
    if (resp.status === 403) return { memberId: a.member_id, error: 'not_allowed' }
    if (!resp.ok) return { memberId: a.member_id, error: `http_${resp.status}` }
    const p = await resp.json()
    const item = p.item
    if (!item) return null
    const isEpisode = p.currently_playing_type === 'episode'
    const images: { url: string; width: number | null }[] = (isEpisode ? item.images : item.album?.images) ?? []
    // Kleinstes Bild ab 200 px reicht für die Anzeige
    const image = [...images].sort((x, y) => (x.width ?? 0) - (y.width ?? 0)).find((i) => (i.width ?? 0) >= 200) ?? images[0]
    return {
      memberId: a.member_id,
      isPlaying: !!p.is_playing,
      title: item.name ?? '',
      artists: isEpisode ? (item.show?.name ?? '') : (item.artists ?? []).map((x: { name: string }) => x.name).join(', '),
      album: isEpisode ? (item.show?.publisher ?? '') : (item.album?.name ?? ''),
      image: image?.url ?? null,
      url: item.external_urls?.spotify ?? null,
      progressMs: p.progress_ms ?? 0,
      durationMs: item.duration_ms ?? 0,
      device: p.device?.name ?? null,
      context: p.context?.uri ?? null,
      canControl: canPlay(a),
      at: Date.now(),
    }
  } catch (e) {
    console.error(a.member_id, e)
    return { memberId: a.member_id, error: 'token' }
  }
}

async function handleNow(): Promise<unknown> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.body
  const results = await Promise.all((await loadAccounts(db)).map(nowPlaying))
  const body = {
    playing: results.filter((r): r is Playing => !!r && 'isPlaying' in r && r.isPlaying),
    errors: results.filter((r): r is { memberId: string; error: string } => !!r && 'error' in r),
  }
  cached = { at: Date.now(), body }
  return body
}

// ───────── Musik starten ─────────

const IMAGES_MAX_AGE_MS = 12 * 3600_000
// deno-lint-ignore no-explicit-any
const smallImage = (images: any[] | null | undefined): string | null =>
  ([...(images ?? [])].sort((x, y) => (x.width ?? 0) - (y.width ?? 0)).find((i) => (i.width ?? 0) >= 200) ?? images?.[0])?.url ?? null

async function loadMusic() {
  const { data } = await db.from('modules').select('config').eq('id', 'spotify').maybeSingle()
  return { raw: (data?.config ?? {}) as Record<string, unknown>, config: musicConfig(data?.config) }
}

/** Playlists aller verbundenen Konten, die sie freigegeben haben (neue Anmeldung), jede nur einmal */
async function handlePlaylists(): Promise<unknown> {
  const accounts = (await loadAccounts(db)).filter((a) => a.scopes.split(' ').includes(LIST_SCOPE))
  const found = new Map<string, unknown>()
  for (const a of accounts) {
    // höchstens 200 pro Person
    for (let offset = 0; offset < 200; offset += 50) {
      const r = await api(db, a, `/me/playlists?limit=50&offset=${offset}`)
      if (!r.ok) {
        console.error('playlists', r.status)
        break
      }
      const page = await r.json()
      for (const p of page.items ?? []) {
        if (!p?.uri || found.has(p.uri)) continue
        found.set(p.uri, {
          uri: p.uri,
          name: p.name ?? '',
          image: smallImage(p.images),
          owner: p.owner?.display_name ?? '',
          tracks: p.items?.total ?? p.tracks?.total ?? 0,
          memberId: a.member_id,
        })
      }
      if (!page.next) break
    }
  }
  return { playlists: [...found.values()] }
}

async function handleDevices(): Promise<unknown> {
  const accounts = await loadAccounts(db)
  const names = new Map<string, { name: string; type: string }>()
  for (const list of await Promise.all(accounts.map((a) => devicesOf(db, a).catch(() => [])))) {
    for (const d of list) if (d.id && !d.is_restricted && /speaker|avr|stb|tv/i.test(d.type)) names.set(d.name, { name: d.name, type: d.type })
  }
  return { devices: [...names.values()] }
}

async function handleMusic(): Promise<unknown> {
  const accounts = await loadAccounts(db)
  const { raw, config } = await loadMusic()
  const stale = !config.images_at || Date.now() - Date.parse(config.images_at) > IMAGES_MAX_AGE_MS
  if (stale && config.playlists.length && accounts.length) {
    const playlists = await Promise.all(
      config.playlists.map(async (p) => {
        const a = accounts.find((x) => x.member_id === p.memberId) ?? accounts[0]
        const r = await api(db, a, `/playlists/${p.uri.split(':').at(-1)}?fields=name,images,items(total),tracks(total)`).catch(() => null)
        if (!r?.ok) return p
        const d = await r.json()
        return { ...p, name: d.name || p.name, image: smallImage(d.images) ?? p.image, tracks: d.items?.total ?? d.tracks?.total ?? p.tracks }
      }),
    )
    // inzwischen am Handy geändert? Dann nichts überschreiben
    const again = await loadMusic()
    if (JSON.stringify(again.raw) === JSON.stringify(raw)) {
      await db.from('modules').update({ config: { ...raw, playlists, images_at: new Date().toISOString() } }).eq('id', 'spotify')
    }
  }
  return { canPlay: accounts.filter(canPlay).map((a) => a.member_id) }
}

/** Nur Playlists aus der Auswahl und nur eingestellte Lautsprecher */
async function handlePlay(uri: unknown, speakerName: unknown): Promise<unknown> {
  const { config } = await loadMusic()
  const list = config.playlists.find((p) => p.uri === uri)
  const speaker = config.speakers.find((s) => s.name === speakerName) ?? config.speakers[0]
  if (!list) return { ok: false, message: 'Diese Playlist ist nicht mehr in eurer Auswahl.' }
  if (!speaker) return { ok: false, message: 'Wähl zuerst einen Lautsprecher aus.' }
  const r = await playPlaylist(db, list, speaker, config.shuffle)
  cached = null
  return r.ok ? { ok: true } : { ok: false, reason: r.reason, message: PLAY_ERRORS[r.reason] }
}

async function handleControl(action: 'pause' | 'resume' | 'next', who: unknown): Promise<unknown> {
  const a = (await loadAccounts(db)).find((x) => x.member_id === who && canPlay(x))
  if (!a) return { ok: false, message: PLAY_ERRORS.reconnect }
  const r = action === 'next' ? await api(db, a, '/me/player/next', 'POST') : await api(db, a, `/me/player/${action === 'pause' ? 'pause' : 'play'}`, 'PUT')
  cached = null
  if (r.ok) return { ok: true }
  console.error('spotify', action, r.status, (await r.text()).slice(0, 200))
  return { ok: false, message: r.status === 404 ? 'Da läuft gerade nichts mehr.' : PLAY_ERRORS.spotify }
}

/** Läuft schon etwas: auf den anderen Lautsprecher umziehen (z. B. Wohnzimmer → Beide) */
async function handleMove(who: unknown, speakerName: unknown): Promise<unknown> {
  const a = (await loadAccounts(db)).find((x) => x.member_id === who && canPlay(x))
  if (!a) return { ok: false, message: PLAY_ERRORS.reconnect }
  const speaker = (await loadMusic()).config.speakers.find((s) => s.name === speakerName)
  const device = speaker && findDevice(await devicesOf(db, a), speaker.name)
  if (!device) return { ok: false, message: PLAY_ERRORS.speaker }
  const r = await api(db, a, '/me/player', 'PUT', { device_ids: [device.id], play: true })
  cached = null
  if (r.ok) return { ok: true }
  console.error('spotify move', r.status, (await r.text()).slice(0, 200))
  return { ok: false, message: PLAY_ERRORS.spotify }
}

// ───────── Anmelden ─────────

async function handleConnect(member: string, returnTo: unknown): Promise<unknown> {
  const c = clientCreds()
  if (!c) return { error: 'not_configured' }
  const back = typeof returnTo === 'string' && RETURN_PREFIXES.some((p) => returnTo.startsWith(p)) ? returnTo : RETURN_PREFIXES[0]
  const state = crypto.randomUUID()
  // alte, nie benutzte Schlüssel gleich mit aufräumen
  await db.from('spotify_auth_states').delete().lt('created_at', new Date(Date.now() - STATE_MAX_AGE_MS).toISOString())
  await db.from('spotify_auth_states').insert({ state, member_id: member, return_to: back })
  const url = new URL('https://accounts.spotify.com/authorize')
  url.search = new URLSearchParams({
    client_id: c.id,
    response_type: 'code',
    redirect_uri: CALLBACK,
    scope: SCOPES,
    state,
  }).toString()
  return { url: url.toString() }
}

function backTo(target: string, result: string): Response {
  const url = new URL(target)
  url.searchParams.set('spotify', result)
  return Response.redirect(url.toString(), 302)
}

async function handleCallback(url: URL): Promise<Response> {
  const state = url.searchParams.get('state') ?? ''
  const { data: row } = await db.from('spotify_auth_states').select('*').eq('state', state).maybeSingle()
  if (!row) return new Response('Anmeldung abgelaufen. Bitte in der App noch einmal auf „Spotify verbinden“ tippen.', { status: 400 })
  await db.from('spotify_auth_states').delete().eq('state', state)
  if (Date.now() - new Date(row.created_at).getTime() > STATE_MAX_AGE_MS) return backTo(row.return_to, 'expired')

  const code = url.searchParams.get('code')
  if (!code) return backTo(row.return_to, 'denied')
  try {
    const t = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: CALLBACK })
    await db.from('spotify_accounts').upsert({
      member_id: row.member_id,
      refresh_token: t.refresh_token!,
      access_token: t.access_token,
      expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
      connected_at: new Date().toISOString(),
      scopes: t.scope ?? '',
    })
    cached = null
    return backTo(row.return_to, 'ok')
  } catch (e) {
    console.error(e)
    return backTo(row.return_to, 'error')
  }
}

// ───────── Handler ─────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  const url = new URL(req.url)
  if (url.pathname.endsWith('/callback')) return handleCallback(url)

  const member = await memberId(req)
  if (!member) return json(req, { error: 'Nicht angemeldet' }, 401)

  try {
    if (req.method === 'GET') {
      const action = url.searchParams.get('action') ?? 'now'
      if (action === 'now') return json(req, await handleNow())
      if (action === 'status') {
        const accounts = await loadAccounts(db)
        return json(req, {
          configured: !!clientCreds(),
          connected: accounts.map((a) => a.member_id),
          canPlay: accounts.filter(canPlay).map((a) => a.member_id),
        })
      }
      if (action === 'music') return json(req, await handleMusic())
      if (action === 'playlists') return json(req, await handlePlaylists())
      if (action === 'devices') return json(req, await handleDevices())
    }
    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}))
      if (body.action === 'connect') return json(req, await handleConnect(member, body.returnTo))
      if (body.action === 'play') return json(req, await handlePlay(body.uri, body.speaker))
      if (body.action === 'move') return json(req, await handleMove(body.memberId, body.speaker))
      if (['pause', 'resume', 'next'].includes(body.action)) return json(req, await handleControl(body.action, body.memberId))
      if (body.action === 'disconnect') {
        await db.from('spotify_accounts').delete().eq('member_id', member)
        cached = null
        return json(req, { ok: true })
      }
    }
    return json(req, { error: 'Unbekannte Aktion' }, 400)
  } catch (e) {
    console.error(e)
    return json(req, { error: 'Spotify gerade nicht erreichbar' }, 502)
  }
})
