// Was läuft gerade am Fernseher? Reine Rechnung ohne Imports (Function `tv`, Tests im Browser-Projekt).
// Der Launcher meldet „läuft / Pause / zu“, daraus wird der Kinomodus am Board und die echte Endzeit.

export type WatchStatus = 'opened' | 'playing' | 'paused' | 'stopped'
/** gespeichert in tv_state.watch */
export type Watch = {
  tmdb_id: number
  kind: 'movie' | 'tv'
  app: string | null
  status: WatchStatus
  since: string
  /** letzte Meldung */
  at: string
  /** true = der Launcher meldet sich laufend; false = wir wissen nur, dass der Titel geöffnet wurde */
  live: boolean
  /** bisher gesehene Sekunden, nur gezählt, solange es lief */
  played_s: number
  /** verbleibende Sekunden, null = unbekannt */
  left_s: number | null
}
export type Report = {
  status: WatchStatus
  app?: string | null
  tmdb_id?: number | null
  kind?: 'movie' | 'tv' | null
  position_s?: number | null
  duration_s?: number | null
}

/** Der Launcher meldet sich alle 5 Min; länger als das zählt eine Lücke nicht als gesehen */
const MAX_GAP_S = 12 * 60

/** Länge aus der App glaubwürdig? Vorspann, Werbung und Trailer sind viel kürzer als der Film */
function plausible(kind: Watch['kind'], duration: number, runtimeS: number | null): boolean {
  if (kind === 'tv') return duration >= 8 * 60 && duration <= 4 * 3600
  return runtimeS ? duration >= runtimeS * 0.75 && duration <= runtimeS * 1.4 : duration >= 40 * 60
}

/** Neue Meldung einrechnen; null = es läuft nichts, was wir kennen */
export function applyReport(prev: Watch | null, r: Report, runtimeMin: number | null, now: number): Watch | null {
  const inherit = !!prev && !r.tmdb_id && (!r.app || !prev.app || r.app === prev.app)
  const tmdb = r.tmdb_id ?? (inherit ? prev!.tmdb_id : null)
  const kind = r.tmdb_id ? (r.kind ?? 'movie') : inherit ? prev!.kind : null
  if (!tmdb || !kind) return null
  const same = !!prev && prev.tmdb_id === tmdb && prev.kind === kind && prev.status !== 'stopped' && now - Date.parse(prev.at) < 6 * 3600_000
  const at = new Date(now).toISOString()
  const gap = same ? (now - Date.parse(prev!.at)) / 1000 : 0
  const played = same ? prev!.played_s + (prev!.status === 'playing' && gap <= MAX_GAP_S ? gap : 0) : 0
  const base = { tmdb_id: tmdb, kind, app: r.app ?? (same ? prev!.app : null), status: r.status, since: same ? prev!.since : at, at, live: true }
  const runtimeS = runtimeMin ? runtimeMin * 60 : null

  const pos = typeof r.position_s === 'number' && r.position_s >= 0 ? r.position_s : null
  const dur = typeof r.duration_s === 'number' && r.duration_s > 0 ? r.duration_s : null
  let left: number | null
  if (dur !== null && !plausible(kind, dur, runtimeS))
    left = same ? prev!.left_s : null // Werbung oder Trailer
  else if (dur !== null && pos !== null) left = dur - pos
  // Serien ohne Länge: die Folge kennen wir nicht, also keine Endzeit
  else if (kind === 'tv' || !runtimeS) left = null
  else if (pos !== null) left = runtimeS - pos
  else left = played > 0 || r.status === 'playing' ? runtimeS - played : null
  return { ...base, played_s: Math.round(played), left_s: left === null ? null : Math.max(0, Math.round(left)) }
}

/** Ende als Zeitpunkt (bei Pause wandert es mit), null = unbekannt */
export const endsAtOf = (w: Watch, now: number): string | null =>
  w.left_s === null || (w.status !== 'playing' && w.status !== 'paused') ? null : new Date(now + w.left_s * 1000).toISOString()
