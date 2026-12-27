import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { supabase } from '../../lib/supabase'
import { useModuleConfig } from '../useModules'
import { followed, type Game } from './logic'

// Spiele aus sport_games (füllt die Edge Function `sport`). Ein Stand pro Gerät: einmal laden, danach kommt jede
// Änderung als Zeile per Realtime (kein Neuladen, spart Datenverkehr).

const FIELDS =
  'id, source, league, sport, comp, round, start_at, time_known, follows, home, away, home_score, away_score, status, clock, details, broadcasts, tv_known, stream_url, watch_choice, ended_at'
const DAY = 86_400_000
/** so weit im Voraus; Länderspiele sind selten, sollen aber als „nächstes“ dastehen */
const AHEAD_DAYS = 100

type State = { games: Game[]; loaded: boolean }
let state: State = { games: [], loaded: false }
let loadedAt = 0
let started = false
const listeners = new Set<() => void>()
const set = (next: State) => {
  state = next
  listeners.forEach((l) => l())
}

function load() {
  loadedAt = Date.now()
  supabase
    .from('sport_games')
    .select(FIELDS)
    .gte('start_at', new Date(Date.now() - 10 * DAY).toISOString())
    .lte('start_at', new Date(Date.now() + AHEAD_DAYS * DAY).toISOString())
    .order('start_at')
    .then(({ data }) => {
      if (data) set({ games: data as unknown as Game[], loaded: true })
    })
}

function start() {
  if (started) return
  started = true
  load()
  supabase
    .channel('sport-games')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sport_games' }, (p) => {
      const id = (p.new as { id?: string })?.id ?? (p.old as { id?: string })?.id
      if (!id) return
      const rest = state.games.filter((g) => g.id !== id)
      set({ ...state, games: p.eventType === 'DELETE' ? rest : [...rest, p.new as Game] })
    })
    .subscribe()
  // im Hintergrund verpasst das Handy Live-Meldungen; das Wand-Tablet lädt zur Sicherheit alle 30 Min
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - loadedAt > 30_000) load()
  })
  setInterval(() => document.visibilityState === 'visible' && load(), 30 * 60_000)
}

const DEFAULTS: { follow: string[] } = { follow: [] }

/** Spiele, denen ihr folgt (Alle Funktionen → Sport, gilt für beide) */
export function useSport(): State & { follow: string[] } {
  useEffect(start, [])
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
  const { follow } = useModuleConfig('sport', DEFAULTS)
  return useMemo(() => ({ loaded: s.loaded, follow, games: followed(s.games, follow) }), [s, follow])
}

/** Anbieter von Hand wählen (null = wieder automatisch) */
export async function setWatchChoice(id: string, provider: string | null): Promise<boolean> {
  const before = state
  set({ ...state, games: state.games.map((g) => (g.id === id ? { ...g, watch_choice: provider } : g)) })
  const { error } = await supabase.rpc('sport_set_watch', { p_id: id, p_provider: provider })
  if (error) set(before)
  return !error
}
