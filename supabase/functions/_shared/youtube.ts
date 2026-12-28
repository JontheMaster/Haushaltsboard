// YouTube-Feeds lesen (neue Videos am Fernseher). Reine Rechnung ohne Imports, Tests in src/modules/tv/youtube.test.ts.

export type FeedVideo = { video_id: string; title: string; published_at: string }

/** So lange wird ein neues Video vorgeschlagen */
export const SHOW_DAYS = 4

/** Liste ohne Shorts und Livestreams (von YouTube nicht dokumentiert) */
export const longVideosFeed = (channelId: string) => `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${channelId.slice(2)}`
/** normale Liste des Kanals, falls es die andere nicht mehr gibt: Shorts erkennt man am Link */
export const channelFeed = (channelId: string) => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, dec, hex, name) =>
    dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : (ENTITIES[name] ?? all),
  )

export function parseFeed(xml: string): FeedVideo[] {
  return xml
    .split('<entry>')
    .slice(1)
    .flatMap((e) => {
      const id = /<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/.exec(e)?.[1]
      const title = /<title>([^<]*)<\/title>/.exec(e)?.[1]
      const at = Date.parse(/<published>([^<]+)<\/published>/.exec(e)?.[1] ?? '')
      if (!id || !title || Number.isNaN(at) || /href="[^"]*\/shorts\//.test(e)) return []
      return [{ video_id: id, title: decode(title).trim(), published_at: new Date(at).toISOString() }]
    })
}

/** Eingabe aus der App → Adresse der Kanalseite, immer auf youtube.com; null = damit können wir nichts anfangen */
export function channelPage(input: string): string | null {
  const text = input.trim()
  const id = /(?:^|\/channel\/)(UC[A-Za-z0-9_-]{22})(?:$|[/?#])/.exec(text)?.[1]
  if (id) return `https://www.youtube.com/channel/${id}`
  const fromLink = /youtube\.com\/@([^/?#\s]+)/i.exec(text)?.[1]
  if (!fromLink && /[/:]/.test(text)) return null
  let handle = fromLink ?? text.replace(/^@/, '').replace(/\s+/g, '')
  try {
    handle = decodeURIComponent(handle)
  } catch {
    return null
  }
  return /^[\p{L}\p{N}._·-]{3,30}$/u.test(handle) ? `https://www.youtube.com/@${encodeURIComponent(handle)}` : null
}

type Row = FeedVideo & { channel_id: string; opened_at: string | null }

/** Pro Kanal nur das neueste Video, höchstens SHOW_DAYS alt und noch nicht gestartet; neueste zuerst */
export function pickNew<T extends Row>(rows: T[], now: number): T[] {
  const newest = new Map<string, T>()
  for (const r of rows) {
    const cur = newest.get(r.channel_id)
    if (!cur || r.published_at > cur.published_at) newest.set(r.channel_id, r)
  }
  return [...newest.values()]
    .filter((r) => !r.opened_at && now - Date.parse(r.published_at) < SHOW_DAYS * 86_400_000)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
}
