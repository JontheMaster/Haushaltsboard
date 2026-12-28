// Startseite des Fernseh-Launchers (Wunsch Jonathan 28.12.2026, docs/fernseher-steuerung.md):
//   POST {} mit Bearer nfc_… → { ok, event, timers, series }: nächster Termin, laufende Timer, eure Serie.
//        Die Serie startet der Launcher über `movies` { action: 'play', current: true } (gleicher Weg wie am Handy).
//   POST { action: 'logos' } mit App-Anmeldung oder x-cron-key → fehlende Film-Schriftzüge von TMDB holen (Kino-Bildschirm)
// verify_jwt aus, Prüfung hier. Im Besuchsmodus fehlen versteckte Kalender wie am Board.
import { berlinDay, addDays, loadEvents } from '../_shared/calendar.ts'
import { adminClient, corsHeaders, json, memberId } from '../_shared/http.ts'
import { launcherAllowed } from '../_shared/launcherAuth.ts'

const db = adminClient()
const TMDB_IMG = 'https://image.tmdb.org/t/p'

const hhmm = (iso: string) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

/** laufender oder nächster Termin mit Uhrzeit, heute oder morgen */
async function nextEvent() {
  const { events } = await loadEvents()
  const now = Date.now()
  const today = berlinDay(new Date())
  const last = addDays(today, 1)
  const e = events.find((x) => !x.allDay && !x.shift && Date.parse(x.end) > now && berlinDay(new Date(x.start)) <= last)
  if (!e) return null
  const day = berlinDay(new Date(e.start))
  return {
    title: e.title,
    who: e.who ?? null,
    start: e.start,
    end: e.end,
    time: hhmm(e.start),
    day: day <= today ? 'heute' : 'morgen',
    now: Date.parse(e.start) <= now,
  }
}

async function timers() {
  const { data } = await db
    .from('timers')
    .select('label, started_at, ends_at')
    .is('finished_at', null)
    .is('cancelled_at', null)
    .gt('ends_at', new Date().toISOString())
    .order('ends_at')
    .limit(3)
  return (data ?? []).map((t) => ({ label: t.label, started_at: t.started_at, ends_at: t.ends_at, end: hhmm(t.ends_at) }))
}

async function series() {
  const { data: m } = await db.from('movies').select('title, tmdb_id, poster_path, backdrop_path, logo_path').not('watching_since', 'is', null).maybeSingle()
  if (!m) return null
  const img = (path: string | null, size: string) => (path ? `${TMDB_IMG}/${size}${path}` : null)
  return { title: m.title, tmdb_id: m.tmdb_id, poster: img(m.poster_path, 'w342'), backdrop: img(m.backdrop_path, 'w780'), logo: img(m.logo_path, 'w500') }
}

// ───────── Schriftzüge ─────────

type Logo = { file_path: string; iso_639_1: string | null; vote_average: number; aspect_ratio: number }

/** Schriftzug von TMDB: deutsch vor englisch vor ohne Sprache; nur PNG (SVG liefert TMDB nicht in Größen) */
function pickLogo(list: Logo[]): string | null {
  const rank = (l: Logo) => (l.iso_639_1 === 'de' ? 200 : l.iso_639_1 === 'en' ? 100 : 0) + l.vote_average
  return list.filter((l) => l.file_path.endsWith('.png')).sort((a, b) => rank(b) - rank(a))[0]?.file_path ?? null
}

async function logos() {
  const key = Deno.env.get('TMDB_API_KEY')?.trim()
  if (!key) return { checked: 0, found: 0 }
  const short = /^[0-9a-f]{32}$/i.test(key)
  const { data } = await db.from('movies').select('id, kind, tmdb_id').is('logo_checked_at', null).not('tmdb_id', 'is', null).limit(40)
  let checked = 0
  let found = 0
  for (const m of data ?? []) {
    const q = new URLSearchParams({ include_image_language: 'de,en,null', ...(short ? { api_key: key } : {}) })
    const r = await fetch(`https://api.themoviedb.org/3/${m.kind}/${m.tmdb_id}/images?${q}`, {
      headers: short ? {} : { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null)
    if (!r?.ok) continue // beim nächsten Mal wieder versuchen
    const logo = pickLogo((await r.json()).logos ?? [])
    await db.from('movies').update({ logo_path: logo, logo_checked_at: new Date().toISOString() }).eq('id', m.id)
    checked++
    if (logo) found++
  }
  return { checked, found }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, { ok: false, error: 'Nur POST' }, 405)
  try {
    const body = await req.json().catch(() => ({}))
    if (body?.action === 'logos') {
      const cronKey = req.headers.get('x-cron-key')
      const { data } = cronKey ? await db.from('push_config').select('cron_key').eq('id', 1).single() : { data: null }
      if (!(cronKey && data?.cron_key === cronKey) && !(await memberId(req))) return json(req, { ok: false, error: 'Nicht angemeldet' }, 401)
      return json(req, { ok: true, ...(await logos()) })
    }
    if (!(await launcherAllowed(req))) return json(req, { ok: false, error: 'Token ungültig oder widerrufen' }, 401)
    const { data: mods } = await db.from('modules').select('id').in('id', ['kalender', 'nfc', 'filme']).eq('enabled', true)
    const on = (id: string) => (mods ?? []).some((m) => m.id === id)
    const [event, running, show] = await Promise.all([
      on('kalender') ? nextEvent().catch((e) => (console.error('termin', e), null)) : null,
      on('nfc') ? timers() : [],
      on('filme') ? series() : null,
    ])
    return json(req, { ok: true, updated: new Date().toISOString(), event, timers: running, series: show })
  } catch (e) {
    console.error(e)
    return json(req, { ok: false, error: 'Board gerade nicht erreichbar' }, 502)
  }
})
