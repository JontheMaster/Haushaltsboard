import { useMemo } from 'react'
import { musicConfig, type MusicConfig, type Playlist, type Speaker } from '../../../supabase/functions/_shared/spotifyConfig.ts'
import { createPoller } from '../../lib/sharedPoll'
import { supabase } from '../../lib/supabase'
import { setModuleConfig, useModuleConfig } from '../useModules'
import { refreshNowPlaying } from './useNowPlaying'

export type { MusicConfig, Playlist, Speaker }

const NO_CONFIG = {}

/** Eure Auswahl: Playlists, „unsere“, Lautsprecher, gemischt (live auf allen Geräten) */
export function useMusicConfig(): MusicConfig {
  const raw = useModuleConfig<Record<string, unknown>>('spotify', NO_CONFIG)
  return useMemo(() => musicConfig(raw), [raw])
}

// Speichern nacheinander, sonst überschreiben sich zwei schnelle Tipps gegenseitig
let saving: Promise<unknown> = Promise.resolve()
export function saveMusic(patch: Partial<MusicConfig>): Promise<boolean> {
  const next = saving.then(() => setModuleConfig('spotify', patch))
  saving = next.catch(() => {})
  return next
}

// Darf jemand abspielen? Der Server frischt dabei auch die Bilder auf (Links laufen nach weniger als einem Tag ab).
const access = createPoller<{ canPlay: string[] }>(
  async () => (await supabase.functions.invoke<{ canPlay: string[] }>('spotify?action=music', { method: 'GET' })).data,
  (v) => (v?.canPlay.length ? 6 * 3600_000 : 5 * 60_000),
)
/** null = noch nicht bekannt */
export function useCanPlay(): boolean | null {
  const v = access.use()
  return v ? v.canPlay.length > 0 : null
}

type Answer = { ok: boolean; message?: string }
async function send(body: Record<string, unknown>): Promise<Answer> {
  const { data } = await supabase.functions.invoke<Answer>('spotify', { body })
  refreshNowPlaying()
  return data ?? { ok: false, message: 'Spotify antwortet gerade nicht. Probier es gleich noch mal.' }
}
export const playPlaylist = (uri: string, speaker: string) => send({ action: 'play', uri, speaker })
export const controlMusic = (action: 'pause' | 'resume' | 'next', memberId: string) => send({ action, memberId })
/** Laufende Musik auf einen anderen Lautsprecher umziehen */
export const moveMusic = (memberId: string, speaker: string) => send({ action: 'move', memberId, speaker })

export async function loadPlaylists(): Promise<Playlist[] | null> {
  const { data } = await supabase.functions.invoke<{ playlists: Playlist[] }>('spotify?action=playlists', { method: 'GET' })
  return data?.playlists ?? null
}
export async function loadSpeakers(): Promise<string[] | null> {
  const { data } = await supabase.functions.invoke<{ devices: { name: string }[] }>('spotify?action=devices', { method: 'GET' })
  return data?.devices.map((d) => d.name) ?? null
}

/** Kurzer Name im Board: „Wohnbereich Echo Spot“ → „Wohnbereich“ */
export function shortSpeaker(name: string): string {
  return name.replace(/\s*\b(amazon\s+)?echo(\s+(spot|dot|show|studio|pop|flex|plus))?(\s+\d+)?\b\s*/i, ' ').trim() || name
}
