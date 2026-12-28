import type { Watch } from '../../../supabase/functions/_shared/tvWatch'

// Kinomodus (Wunsch Jonathan 28.12.2026): Läuft gerade ein Film oder eure Serie? Reine Rechnung, Tests in cinema.test.ts.
// Zwei Quellen: der Fernseher (tv_state.watch, was über das Board gestartet wurde) und der Filmabend („Den schauen wir“).

type MovieLike = { id: string; tmdb_id: number | null; kind: 'movie' | 'tv'; runtime: number | null }
type NightLike = { movie_id: string; started_at: string; ends_at: string }
export type Cinema = {
  movieId: string
  startedAt: string
  /** null = unbekannt (Serie, solange der Fernseher keine Länge meldet) */
  endsAt: string | null
  paused: boolean
}

const MIN = 60_000
/** Der Launcher meldet sich alle 5 Min; bleibt er so lange still, ist wohl Schluss */
const LIVE_MAX_AGE = 12 * MIN
/** Reserve, wenn wir nur wissen, dass der Titel geöffnet wurde */
const GRACE = 15 * MIN

export function cinemaNow(watch: Watch | null, movies: MovieLike[], nights: NightLike[], playstationSince: string | null, now: number): Cinema | null {
  const m = watch ? movies.find((x) => x.tmdb_id === watch.tmdb_id && x.kind === watch.kind) : undefined
  const nightOf = (id: string) =>
    nights.find((n) => n.movie_id === id && Date.parse(n.started_at) <= now + MIN && now - Date.parse(n.started_at) < 12 * 60 * MIN)
  let found: Cinema | null = null

  if (watch && m && watch.status !== 'stopped') {
    const at = Date.parse(watch.at)
    const runtime = (m.runtime ?? (m.kind === 'tv' ? 45 : 120)) * MIN
    const alive = watch.live ? now - at < LIVE_MAX_AGE : now - Date.parse(watch.since) < runtime + GRACE
    // echte Endzeit vom Fernseher, sonst die des Filmabends (Start plus Laufzeit)
    const ends =
      watch.left_s !== null && (watch.status === 'playing' || watch.status === 'paused')
        ? new Date((watch.status === 'paused' ? now : at) + watch.left_s * 1000).toISOString()
        : m.kind === 'movie'
          ? (nightOf(m.id)?.ends_at ?? null)
          : null
    if (alive) found = { movieId: m.id, startedAt: watch.since, endsAt: ends, paused: watch.status === 'paused' }
  }
  if (!found) {
    const n = nights.find((x) => Date.parse(x.started_at) <= now + MIN && now < Date.parse(x.ends_at))
    // am Fernseher schon wieder zugemacht: nicht weiter „Kino“ zeigen, nur weil die Laufzeit noch nicht um ist
    const closed = !!n && !!watch && m?.id === n.movie_id && watch.status === 'stopped' && Date.parse(watch.at) > Date.parse(n.started_at)
    if (n && !closed) found = { movieId: n.movie_id, startedAt: n.started_at, endsAt: n.ends_at, paused: false }
  }
  // Was zuletzt angefangen hat, zählt: nach dem Film an die PlayStation
  if (found && playstationSince && Date.parse(playstationSince) > Date.parse(found.startedAt)) return null
  return found
}

/** Anteil 0–1, wie weit der Film ist; null ohne Endzeit */
export function progressOf(c: Cinema, runtimeMin: number | null, now: number): number | null {
  if (!c.endsAt) return null
  const total = runtimeMin ? runtimeMin * MIN : Date.parse(c.endsAt) - Date.parse(c.startedAt)
  if (total <= 0) return null
  return Math.min(1, Math.max(0, 1 - (Date.parse(c.endsAt) - now) / total))
}
