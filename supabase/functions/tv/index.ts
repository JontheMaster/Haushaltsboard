// Fernseh-Launcher (PlayStation-Modus, Wunsch Jonathan 14.12.2026, docs/fernseher-steuerung.md).
// Der Launcher fragt mit seinem Kurzbefehl-Token (Authorization: Bearer nfc_…) und bekommt immer HTTP 200 mit JSON (401 bei ungültigem Token):
//   POST { action: 'next', supports?: ['notice', 'notice_wake', 'watch'] }  → Long-Polling: wartet bis zu 25 s auf einen offenen Befehl, liefert ihn genau einmal aus
//                              { ok, command: { id, type, created_at, expires_at, payload } | null }
//                              type playstation | power_on | watch_live (payload { provider: 'joyn', channel: 'sport1', title }), sonst payload null
//                              notice (payload { kind, title, text, icon, seconds, wake, off_after_s }) nur, wenn der Launcher es in supports nennt
//   POST { action: 'ack', id, ok, state?, error? } → Rückmeldung zum Befehl speichern, Stand übernehmen
//   POST { action: 'watch', watch: { status: opened|playing|paused|stopped, app?, tmdb_id?, kind?: movie|show, position_s?, duration_s? } }
//                              → was gerade läuft (Kinomodus am Board, echte Endzeit des Filmabends)
//   POST { action: 'state', state: { playstation, screen, foreground? } } → aktueller Stand (PS4 an/aus, auch per Controller)
//                              mit supports 'foreground': bei jedem Wechsel der App im Vordergrund (Symbol am Board, _shared/tvFront.ts)
// Befehle legen App-Knopf und Alexa über die RPC tv_request an (verfallen nach 60 s, nie doppelt offen).
// verify_jwt aus, Schutz über den Token (member_tokens, nur SHA-256-Hash gespeichert).
import { adminClient } from '../_shared/http.ts'
import { launcherAllowed } from '../_shared/launcherAuth.ts'
import { liveKind, type Live } from '../_shared/tvFront.ts'
import { applyReport, endsAtOf, type Report, type Watch } from '../_shared/tvWatch.ts'

const db = adminClient()
const WAIT_MS = 25_000
const STEP_MS = 2_000

type State = { playstation?: string; screen?: string; foreground?: string }

/** Stand übernehmen; „seit“ nur neu setzen, wenn die PS4 gerade angeht */
async function saveState(state: State | undefined) {
  if (!state || typeof state !== 'object') return
  const { data: cur } = await db.from('tv_state').select('playstation, playstation_since, live').eq('id', 1).maybeSingle()
  const ps = state.playstation === 'on' || state.playstation === 'off' ? state.playstation : (cur?.playstation ?? null)
  const since = ps === 'on' ? (cur?.playstation === 'on' && cur.playstation_since ? cur.playstation_since : new Date().toISOString()) : null
  // Live-Sendung nur, solange ihre App vorn ist
  const front = typeof state.foreground === 'string' ? state.foreground.slice(0, 120) : undefined
  const left = front !== undefined && !!cur?.live && (cur.live as Live).app !== front
  await db.from('tv_state').upsert({
    id: 1,
    playstation: ps,
    screen: typeof state.screen === 'string' ? state.screen.slice(0, 20) : undefined,
    foreground: front,
    playstation_since: since,
    updated_at: new Date().toISOString(),
    // Fernseher aus: es läuft auch kein Film mehr
    ...(state.screen === 'off' ? { watch: null, live: null } : left ? { live: null } : {}),
  })
}

/** Was der Launcher kann (Hinweise, Aufwecken …), nur bei Änderung schreiben */
let knownSupports: string | null = null
async function saveSupports(list: unknown) {
  const supports = Array.isArray(list)
    ? [...new Set(list.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 30)))].sort().slice(0, 20)
    : []
  if (knownSupports === supports.join()) return
  await db.from('tv_state').update({ supports }).eq('id', 1)
  knownSupports = supports.join()
}

const SAME_NIGHT_MS = 12 * 3600_000

/** Meldung vom Fernseher einrechnen und die Endzeit des laufenden Filmabends anpassen */
async function saveWatch(report: Report, live = true) {
  const now = Date.now()
  const { data: cur } = await db.from('tv_state').select('watch').eq('id', 1).maybeSingle()
  const prev = (cur?.watch ?? null) as Watch | null
  const id = report.tmdb_id ?? prev?.tmdb_id
  const kind = report.tmdb_id ? (report.kind ?? 'movie') : prev?.kind
  const { data: movie } = id ? await db.from('movies').select('id, runtime').eq('tmdb_id', id).eq('kind', kind).maybeSingle() : { data: null }
  const next = movie ? applyReport(prev, report, movie.runtime, now) : null
  await db
    .from('tv_state')
    .update({ watch: next ? { ...next, live } : null })
    .eq('id', 1)
  const ends = next?.kind === 'movie' && live ? endsAtOf(next, now) : null
  if (!ends || !movie) return
  const { data: night } = await db
    .from('movie_watched')
    .select('id, ends_at')
    .eq('movie_id', movie.id)
    .gt('started_at', new Date(now - SAME_NIGHT_MS).toISOString())
    .order('started_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  // kleine Abweichungen nicht schreiben (jede Änderung lädt die Filme auf allen Geräten neu)
  if (night && Math.abs(Date.parse(night.ends_at) - Date.parse(ends)) >= 60_000) await db.from('movie_watched').update({ ends_at: ends }).eq('id', night.id)
}

/** Live gestartet (Dart, Sport): merken, was läuft; ein Film läuft dann nicht mehr */
async function saveLive(payload: { channel?: string; title?: string; topic?: string }, app: unknown) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())
  const { data: day } = await db.from('darts_days').select('title').eq('day', today).limit(1).maybeSingle()
  const live: Live = {
    kind: liveKind(payload, day?.title ?? null),
    title: payload.title?.slice(0, 120) ?? null,
    app: typeof app === 'string' ? app.slice(0, 120) : null,
    since: new Date().toISOString(),
  }
  await db.from('tv_state').update({ watch: null, live }).eq('id', 1)
}

const STATUSES = ['opened', 'playing', 'paused', 'stopped']
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function readReport(w: Record<string, unknown> | undefined): Report | null {
  if (!w || !STATUSES.includes(String(w.status))) return null
  return {
    status: w.status as Report['status'],
    app: typeof w.app === 'string' ? w.app.slice(0, 120) : null,
    tmdb_id: num(w.tmdb_id),
    kind: w.kind === 'show' || w.kind === 'tv' ? 'tv' : w.kind === 'movie' ? 'movie' : null,
    position_s: num(w.position_s),
    duration_s: num(w.duration_s),
  }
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
    if (!(await launcherAllowed(req))) return reply({ ok: false, error: 'Token ungültig oder widerrufen' }, 401)
    const body = await req.json().catch(() => ({}))
    if (body.action === 'next') {
      await saveSupports(body.supports)
      return reply(await next())
    }
    if (body.action === 'ack') {
      if (typeof body.id !== 'string') return reply({ ok: false, error: 'id fehlt' })
      const { data: cmd } = await db
        .from('tv_commands')
        .update({
          acked_at: new Date().toISOString(),
          ok: body.ok === true,
          error: typeof body.error === 'string' ? body.error.slice(0, 300) : null,
          state: body.state ?? null,
        })
        .eq('id', body.id)
        .select('type, payload')
        .maybeSingle()
      await saveState(body.state)
      // Titel geöffnet: ab jetzt Kinomodus, bis der Launcher etwas anderes meldet. Sport und PlayStation beenden ihn.
      if (cmd && body.ok === true) {
        const p = (cmd.payload ?? {}) as { tmdb_id?: number; kind?: string }
        if (cmd.type === 'watch_title' && p.tmdb_id)
          await saveWatch(
            {
              status: body.state?.playback === 'playing' ? 'playing' : 'opened',
              app: typeof body.state?.foreground === 'string' ? body.state.foreground : null,
              tmdb_id: p.tmdb_id,
              kind: p.kind === 'show' ? 'tv' : 'movie',
            },
            false,
          )
        else if (cmd.type === 'watch_live') await saveLive(cmd.payload ?? {}, body.state?.foreground)
        else if (cmd.type === 'playstation') await db.from('tv_state').update({ watch: null, live: null }).eq('id', 1)
      }
      return reply({ ok: true })
    }
    if (body.action === 'watch') {
      const report = readReport(body.watch)
      if (!report) return reply({ ok: false, error: 'watch.status fehlt' })
      await saveWatch(report)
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
