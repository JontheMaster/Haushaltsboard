// Einstellungen der Kachel „Musik“ (modules.config von „spotify“) und Suche nach dem Lautsprecher.
// Ohne Imports und ohne Deno, auch vom Browser genutzt (src/modules/spotify/musicStore.ts).
// deno-lint-ignore-file no-explicit-any

export type SpotifyDevice = { id: string | null; name: string; type: string; is_restricted?: boolean }
/** Gewählte Playlist (modules.config.playlists von „spotify“); memberId = aus wessen Spotify sie kommt */
export type Playlist = { uri: string; name: string; image: string | null; owner: string; tracks: number; memberId: string }
/** Lautsprecher: `name` wie bei Spotify, `label` wie im Board. Der erste ist der Standard. */
export type Speaker = { name: string; label: string }
export type MusicConfig = { playlists: Playlist[]; ours: string | null; speakers: Speaker[]; shuffle: boolean; images_at?: string }

export function musicConfig(raw: any): MusicConfig {
  const c = raw && typeof raw === 'object' ? raw : {}
  return {
    playlists: Array.isArray(c.playlists) ? c.playlists : [],
    ours: typeof c.ours === 'string' ? c.ours : null,
    speakers: Array.isArray(c.speakers) ? c.speakers : [],
    shuffle: c.shuffle !== false,
    images_at: c.images_at,
  }
}

const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Gesagter Ort („Wohnzimmer“, „Überall“) → eingestellter Lautsprecher; ohne Angabe der Standard */
export function speakerFor(speakers: Speaker[], said: string): Speaker | null {
  const s = key(said)
  if (!s) return speakers[0] ?? null
  const all = /^(ueberall|beide|beiden|alle)\b/.test(s)
  return speakers.find((x) => (all ? /ueberall|beide|everywhere/.test(`${key(x.name)} ${key(x.label)}`) : key(x.label).includes(s) || key(x.name).includes(s))) ?? null
}

export function findDevice(devices: SpotifyDevice[], name: string): SpotifyDevice | null {
  return devices.find((d) => d.id && !d.is_restricted && key(d.name) === key(name)) ?? null
}
