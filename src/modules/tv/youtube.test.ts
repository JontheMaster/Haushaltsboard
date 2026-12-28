import { describe, expect, it } from 'vitest'
import { channelPage, parseFeed, pickNew } from '../../../supabase/functions/_shared/youtube'

const entry = (id: string, title: string, at: string, path = 'watch?v=') =>
  `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${path}${id}"/><published>${at}</published></entry>`

describe('parseFeed', () => {
  it('liest Videos, löst Sonderzeichen auf und lässt Shorts weg', () => {
    const xml = `<feed><title>Kanal</title>${entry('AAAAAAAAAAA', 'Tom &amp; Jerry &#39;neu&#39;', '2026-12-27T15:00:19+00:00')}${entry('BBBBBBBBBBB', 'Kurz', '2026-12-27T16:00:00+00:00', 'shorts/')}</feed>`
    expect(parseFeed(xml)).toEqual([{ video_id: 'AAAAAAAAAAA', title: "Tom & Jerry 'neu'", published_at: '2026-12-27T15:00:19.000Z' }])
  })
  it('kommt mit Unsinn klar', () => expect(parseFeed('<html>Fehler</html>')).toEqual([]))
})

describe('channelPage', () => {
  it('versteht Name, @Name und Links', () => {
    const want = 'https://www.youtube.com/@HandOfBlood'
    expect(channelPage('@HandOfBlood')).toBe(want)
    expect(channelPage('Hand Of Blood')).toBe(want)
    expect(channelPage('https://youtube.com/@HandOfBlood/videos?x=1')).toBe(want)
    expect(channelPage('https://www.youtube.com/channel/UC9YTp5M6yYgSd6t0SeL2GQw')).toBe('https://www.youtube.com/channel/UC9YTp5M6yYgSd6t0SeL2GQw')
  })
  it('lehnt fremde Adressen ab', () => {
    expect(channelPage('https://example.com/a')).toBeNull()
    expect(channelPage('')).toBeNull()
  })
})

describe('pickNew', () => {
  const now = Date.parse('2026-12-28T16:00:00Z')
  const v = (channel_id: string, video_id: string, published_at: string, opened_at: string | null = null) => ({
    channel_id,
    video_id,
    title: video_id,
    published_at,
    opened_at,
  })
  it('pro Kanal das neueste, neueste zuerst, höchstens 4 Tage alt', () => {
    const rows = [
      v('a', 'alt', '2026-12-26T10:00:00Z'),
      v('a', 'neu', '2026-12-27T10:00:00Z'),
      v('b', 'b', '2026-12-28T10:00:00Z'),
      v('c', 'c', '2026-12-24T15:00:00Z'),
    ]
    expect(pickNew(rows, now).map((r) => r.video_id)).toEqual(['b', 'neu'])
  })
  it('gestartet heißt weg, ein älteres rückt nicht nach', () => {
    expect(pickNew([v('a', 'alt', '2026-12-26T10:00:00Z'), v('a', 'neu', '2026-12-27T10:00:00Z', '2026-12-28T10:00:00Z')], now)).toEqual([])
  })
})
