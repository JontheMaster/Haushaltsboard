// Was ist gerade am Fernseher zu sehen? Reine Rechnung ohne Imports (Function `tv` und App, Tests in src/modules/tv/tvFront.test.ts).
// Daraus wird das Symbol unten links: Controller, Dartscheibe, Fernseher. Filme und Serien kennt der Kinomodus (cinemaLogic.ts).

/** Live-Sendung, die über das Board gestartet wurde (tv_state.live) */
export type Live = { kind: 'dart' | 'sport'; title: string | null; app: string | null; since: string }

type Payload = { channel?: string; title?: string; topic?: string }

/** Dart? Der Knopf in der Dart-Kachel sagt es dazu (topic), Alexa erkennt man am Titel des Spieltags */
export function liveKind(p: Payload, dartTitle: string | null): Live['kind'] {
  const title = p.title ?? ''
  const dart = p.topic === 'dart' || (p.channel === 'sport1' && (/dart/i.test(title) || /^WM( ·|$)/.test(title) || (!!dartTitle && title === dartTitle)))
  return dart ? 'dart' : 'sport'
}

export type TvLike = {
  screen: string | null
  foreground: string | null
  playstation: string | null
  playstation_since: string | null
  updated_at: string
  live: Live | null
  /** `foreground` = der Launcher meldet jeden Wechsel der App im Vordergrund */
  supports: string[]
}
export type Front = {
  kind: 'ps' | 'dart' | 'tv'
  since: string | null
  /** gewinnt gegen einen Film, der früher anfing; null = nie (es könnte der Film selbst sein) */
  over: string | null
}

const HOUR = 3600_000
const PS_MAX = 8 * HOUR
const LIVE_MAX = 6 * HOUR
/** Der Launcher meldet sich alle 10 Min; ist er länger still, wissen wir nichts mehr */
const FRESH = 25 * 60_000

const isInput = (f: string) => f === 'org.droidtv.playtv' || f.startsWith('input:')
/** Startseite, Einstellungen, System und Musik sind kein Fernsehen */
const isApp = (f: string) =>
  !/^(com\.clean\.tvhome|android|com\.android\.|org\.droidtv\.|com\.spotify\.)/.test(f) &&
  !(f.startsWith('com.google.android.') && !f.startsWith('com.google.android.youtube'))

export function tvFront(tv: TvLike | null, now: number): Front | null {
  if (!tv || tv.screen === 'off') return null
  const ps = tv.playstation === 'on' && tv.playstation_since && now - Date.parse(tv.playstation_since) < PS_MAX ? tv.playstation_since : null
  const live = tv.live && now - Date.parse(tv.live.since) < LIVE_MAX ? tv.live : null
  const liveFront: Front | null = live && { kind: live.kind === 'dart' ? 'dart' : 'tv', since: live.since, over: live.since }

  if (tv.supports.includes('foreground')) {
    const f = tv.foreground
    if (!f || now - Date.parse(tv.updated_at) > FRESH) return null
    if (isInput(f))
      return ps ? { kind: 'ps', since: ps, over: new Date(now).toISOString() } : f === 'input:hdmi4' ? null : { kind: 'tv', since: null, over: null }
    if (!isApp(f)) return null
    return live && live.app === f ? liveFront : { kind: 'tv', since: null, over: null }
  }
  // Launcher meldet die App noch nicht: was zuletzt angefangen hat, zählt
  const psFront: Front | null = ps ? { kind: 'ps', since: ps, over: ps } : null
  if (!psFront || !liveFront) return psFront ?? liveFront
  return Date.parse(liveFront.since!) > Date.parse(ps!) ? liveFront : psFront
}
