import type { TvType } from '../tv/Playstation'
import type { Game } from './logic'

// Wo man ein Spiel schauen kann (27.12.2026). DAZN fehlt bewusst (Wunsch Jonathan), Sky auch.
// Joyn hat die Livestreams von ARD, ZDF, ProSieben, Sat.1 und Sport1; RTL ist dort nicht dabei.

export type Provider = {
  id: string
  name: string
  /** frei = kostet nichts, dabei = habt ihr schon, extra = kostet zusätzlich */
  cost: 'frei' | 'dabei' | 'extra'
  /** App, die am Fernseher aufgeht; fehlt sie, gibt es keinen Knopf */
  app?: string
}

export const PROVIDERS: Provider[] = [
  { id: 'ard', name: 'Das Erste', cost: 'frei', app: 'Joyn' },
  { id: 'zdf', name: 'ZDF', cost: 'frei', app: 'Joyn' },
  { id: 'prosieben', name: 'ProSieben', cost: 'frei', app: 'Joyn' },
  { id: 'prosiebenmaxx', name: 'ProSieben Maxx', cost: 'frei', app: 'Joyn' },
  { id: 'sat1', name: 'Sat.1', cost: 'frei', app: 'Joyn' },
  { id: 'sport1', name: 'Sport1', cost: 'frei', app: 'Joyn' },
  { id: 'rtl', name: 'RTL', cost: 'frei' },
  { id: 'prime', name: 'Prime Video', cost: 'dabei', app: 'Prime Video' },
  { id: 'magentasport', name: 'MagentaSport', cost: 'dabei', app: 'MagentaSport' },
  { id: 'magentatv', name: 'MagentaTV', cost: 'extra' },
  // geht am Fernseher nicht (Launcher 28.12.2026), darum dort nur der Link fürs Handy (GameWatch)
  { id: 'sporteurope', name: 'Sporteurope.TV', cost: 'extra' },
]
const BY_ID = new Map(PROVIDERS.map((p) => [p.id, p]))
const RANK = { frei: 0, dabei: 1, extra: 2 }

export const costText = (p: Provider) => (p.cost === 'frei' ? 'kostenlos' : p.cost === 'dabei' ? 'bei euch dabei' : 'kostet extra')

/** Alle Anbieter eines Spiels, am günstigsten zuerst; eine Wahl am Handy geht vor („none“ = läuft nicht bei uns) */
export function providersOf(g: Pick<Game, 'broadcasts' | 'watch_choice'>): Provider[] {
  const ids = g.watch_choice === 'none' ? [] : g.watch_choice ? [g.watch_choice] : g.broadcasts
  return ids.flatMap((id) => BY_ID.get(id) ?? []).sort((a, b) => RANK[a.cost] - RANK[b.cost])
}

/** Der Anbieter für die Kachel; beim Fernseher-Knopf zählt der erste mit App */
export const bestProvider = (g: Pick<Game, 'broadcasts' | 'watch_choice'>): Provider | null => providersOf(g)[0] ?? null
export const tvProvider = (g: Pick<Game, 'broadcasts' | 'watch_choice'>): Provider | null => providersOf(g).find((p) => p.app) ?? null

/** Stream fürs Handy, wenn es am Fernseher keine App dafür gibt (Sporteurope.TV) */
export const phoneStream = (g: Pick<Game, 'broadcasts' | 'watch_choice' | 'stream_url'>): string | null =>
  !tvProvider(g) && providersOf(g).some((p) => p.id === 'sporteurope') ? g.stream_url : null

export type TvOrder = { type: TvType; payload: Record<string, string>; app: string }

/** Befehl für den Fernseh-Launcher (docs/fernseher-steuerung.md): Sender live über Joyn, sonst App bzw. Seite des Anbieters */
export function tvOrder(p: Provider, title: string): TvOrder | null {
  if (!p.app) return null
  if (p.app === 'Joyn') return { type: 'watch_live', app: p.app, payload: { provider: 'joyn', channel: p.id, title } }
  const url = p.id === 'magentasport' ? 'https://www.magentasport.de' : null
  // Prime: für Live-Spiele gibt es keinen festen Link, ohne url öffnet der Launcher die Suche mit dem Titel
  return { type: 'watch_title', app: p.app, payload: { provider: p.id, service: p.name, title, kind: 'live', mode: 'play', ...(url ? { url } : {}) } }
}
