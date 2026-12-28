// Neue YouTube-Videos am Fernseher (Wunsch Jonathan 28.12.2026, docs/fernseher-steuerung.md).
// Launcher (Bearer nfc_…):
//   POST {} → { ok, videos: [{ id, channel, title, url, thumb, thumb_large, published_at, until }] }, pro Kanal höchstens das neueste
//   POST { action: 'opened', id } → gestartet: nicht mehr vorschlagen
// App (Anmeldung, nicht das Tablet):
//   POST { action: 'add', text } → Kanal hinzufügen (@Name, Name oder Link)
// Mit x-cron-key (nur Tests per SQL) geht die Abfrage und add ebenso.
// Kein Cron: nachgesehen wird bei der Abfrage, pro Kanal höchstens alle 30 Min. verify_jwt aus, Prüfung hier.
import { adminClient, corsHeaders, json, memberId } from '../_shared/http.ts'
import { launcherAllowed } from '../_shared/launcherAuth.ts'
import { channelFeed, channelPage, longVideosFeed, parseFeed, pickNew, SHOW_DAYS } from '../_shared/youtube.ts'

const db = adminClient()
const DAY = 86_400_000
const CHECK_MS = 30 * 60_000
const MAX_CHANNELS = 10

type Channel = { channel_id: string; name: string; checked_at: string | null }

async function text(url: string): Promise<string | null> {
  // SOCS = Hinweis „nur notwendige Cookies“, sonst kommt statt der Kanalseite die Cookie-Abfrage
  const r = await fetch(url, { headers: { 'Accept-Language': 'de', Cookie: 'SOCS=CAI' }, signal: AbortSignal.timeout(8000) }).catch(() => null)
  return r?.ok ? await r.text() : null
}

async function refresh(c: Channel) {
  // zuerst merken: zwei Abfragen gleichzeitig holen dieselbe Liste nicht doppelt, Fehler warten auch 30 Min
  await db.from('tv_channels').update({ checked_at: new Date().toISOString() }).eq('channel_id', c.channel_id)
  const xml = (await text(longVideosFeed(c.channel_id))) ?? (await text(channelFeed(c.channel_id)))
  if (xml === null) return console.warn('YouTube-Liste nicht erreichbar:', c.channel_id)
  const recent = parseFeed(xml).filter((v) => Date.now() - Date.parse(v.published_at) < 14 * DAY)
  if (!recent.length) return
  // opened_at bleibt beim Überschreiben erhalten
  const { error } = await db.from('tv_videos').upsert(recent.map((v) => ({ ...v, title: v.title.slice(0, 200), channel_id: c.channel_id })))
  if (error) console.error(error)
}

async function videos() {
  const { data } = await db.from('tv_channels').select('channel_id, name, checked_at')
  const channels = (data ?? []) as Channel[]
  const stale = channels.filter((c) => !c.checked_at || Date.now() - Date.parse(c.checked_at) > CHECK_MS)
  if (stale.length) {
    await Promise.all(stale.map(refresh))
    await db
      .from('tv_videos')
      .delete()
      .lt('published_at', new Date(Date.now() - 30 * DAY).toISOString())
  }
  const { data: rows } = await db
    .from('tv_videos')
    .select('video_id, channel_id, title, published_at, opened_at')
    .gt('published_at', new Date(Date.now() - SHOW_DAYS * DAY).toISOString())
  return pickNew(rows ?? [], Date.now()).map((v) => ({
    id: v.video_id,
    channel: channels.find((c) => c.channel_id === v.channel_id)?.name ?? 'YouTube',
    title: v.title,
    url: `https://www.youtube.com/watch?v=${v.video_id}`,
    thumb: `https://i.ytimg.com/vi/${v.video_id}/mqdefault.jpg`,
    thumb_large: `https://i.ytimg.com/vi/${v.video_id}/hq720.jpg`,
    published_at: v.published_at,
    until: new Date(Date.parse(v.published_at) + SHOW_DAYS * DAY).toISOString(),
  }))
}

async function add(input: string): Promise<{ ok: boolean; message: string }> {
  const page = channelPage(input)
  if (!page) return { ok: false, message: 'Das ist kein Kanalname. Nimm den Namen mit @ oder den Link zum Kanal.' }
  const { count } = await db.from('tv_channels').select('channel_id', { count: 'exact', head: true })
  if ((count ?? 0) >= MAX_CHANNELS) return { ok: false, message: `Mehr als ${MAX_CHANNELS} Kanäle gehen nicht.` }
  const html = await text(page)
  const id = html && /"externalId":"(UC[A-Za-z0-9_-]{22})"/.exec(html)?.[1]
  if (!id) return { ok: false, message: 'Kanal nicht gefunden. Nimm am besten den Link zum Kanal.' }
  // der Name steht im Feed sauber als Text
  const feed = await text(channelFeed(id))
  const name = feed && /<title>([^<]+)<\/title>/.exec(feed)?.[1]
  if (!name) return { ok: false, message: 'YouTube antwortet gerade nicht. Versuch es später noch einmal.' }
  const { error } = await db.from('tv_channels').upsert({ channel_id: id, name: name.replace(/&amp;/g, '&').slice(0, 80) })
  return error ? { ok: false, message: 'Hat nicht geklappt.' } : { ok: true, message: `${name.replace(/&amp;/g, '&')} ist dabei.` }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, { ok: false, error: 'Nur POST' }, 405)
  try {
    const body = await req.json().catch(() => ({}))
    const cronKey = req.headers.get('x-cron-key')
    const { data: cfg } = cronKey ? await db.from('push_config').select('cron_key').eq('id', 1).single() : { data: null }
    const internal = !!cronKey && cfg?.cron_key === cronKey
    if (body?.action === 'add') {
      const id = internal ? null : await memberId(req)
      const { data: m } = id ? await db.from('members').select('is_board').eq('id', id).maybeSingle() : { data: null }
      if (!internal && (!m || m.is_board)) return json(req, { ok: false, message: 'Nicht angemeldet' }, 401)
      return json(req, await add(typeof body.text === 'string' ? body.text.slice(0, 200) : ''))
    }
    if (!internal && !(await launcherAllowed(req))) return json(req, { ok: false, error: 'Token ungültig oder widerrufen' }, 401)
    if (body?.action === 'opened') {
      if (typeof body.id !== 'string') return json(req, { ok: false, error: 'id fehlt' })
      await db.from('tv_videos').update({ opened_at: new Date().toISOString() }).eq('video_id', body.id)
      return json(req, { ok: true })
    }
    const { data: mod } = await db.from('modules').select('enabled').eq('id', 'fernseher').maybeSingle()
    return json(req, { ok: true, videos: mod?.enabled ? await videos() : [] })
  } catch (e) {
    console.error(e)
    return json(req, { ok: false, error: 'Board gerade nicht erreichbar' }, 502)
  }
})
