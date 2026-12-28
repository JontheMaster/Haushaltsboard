import { describe, expect, it } from 'vitest'
import { liveKind, tvFront, type TvLike } from '../../../supabase/functions/_shared/tvFront'

const now = Date.parse('2026-12-28T20:00:00Z')
const ago = (min: number) => new Date(now - min * 60_000).toISOString()
const JOYN = 'de.prosiebensat1digital.seventv'
const dart = (min: number) => ({ kind: 'dart' as const, title: 'WM · Tag 2', app: JOYN, since: ago(min) })
const tv = (over: Partial<TvLike> = {}): TvLike => ({
  screen: 'on',
  foreground: null,
  playstation: 'off',
  playstation_since: null,
  updated_at: ago(1),
  live: null,
  supports: ['foreground'],
  ...over,
})
const kind = (over: Partial<TvLike>) => tvFront(tv(over), now)?.kind ?? null

describe('liveKind', () => {
  it('erkennt Dart aus Kachel und Alexa, Fußball nicht', () => {
    expect(liveKind({ channel: 'sport1', title: 'X', topic: 'dart' }, null)).toBe('dart')
    expect(liveKind({ channel: 'sport1', title: 'WM · Tag 2' }, null)).toBe('dart')
    expect(liveKind({ channel: 'sport1', title: 'Premier League Night 3' }, 'Premier League Night 3')).toBe('dart')
    expect(liveKind({ channel: 'sport1', title: 'Bayern – Dortmund' }, 'World Darts Championship Day 2')).toBe('sport')
    expect(liveKind({ channel: 'zdf', title: 'WM · Finale' }, null)).toBe('sport')
  })
})

describe('tvFront mit gemeldeter App', () => {
  it('Dart nur, solange die App vorn ist', () => {
    expect(kind({ foreground: JOYN, live: dart(30) })).toBe('dart')
    expect(kind({ foreground: 'com.netflix.ninja', live: dart(30) })).toBe('tv')
    expect(kind({ foreground: 'com.clean.tvhome', live: dart(30) })).toBeNull()
  })
  it('andere App = Fernseher, Startseite, Einstellungen und Musik nicht', () => {
    expect(kind({ foreground: 'com.google.android.youtube.tv' })).toBe('tv')
    for (const f of ['com.clean.tvhome', 'com.android.tv.settings', 'org.droidtv.settings', 'com.google.android.tvlauncher', 'com.spotify.tv.android'])
      expect(kind({ foreground: f })).toBeNull()
  })
  it('Controller nur am HDMI-Eingang, nicht wenn die PS4 nur nebenher an ist', () => {
    const ps = { playstation: 'on', playstation_since: ago(60) }
    expect(kind({ ...ps, foreground: 'input:hdmi4' })).toBe('ps')
    expect(kind({ ...ps, foreground: 'org.droidtv.playtv' })).toBe('ps')
    expect(kind({ ...ps, foreground: 'com.netflix.ninja' })).toBe('tv')
    expect(kind({ foreground: 'input:hdmi1' })).toBe('tv')
  })
  it('Fernseher aus oder Launcher lange still: nichts', () => {
    expect(kind({ foreground: JOYN, live: dart(30), screen: 'off' })).toBeNull()
    expect(kind({ foreground: JOYN, live: dart(30), updated_at: ago(40) })).toBeNull()
  })
})

describe('tvFront ohne gemeldete App', () => {
  it('was zuletzt anfing, zählt', () => {
    const old = { supports: [], updated_at: ago(300) }
    expect(kind({ ...old, live: dart(30) })).toBe('dart')
    expect(kind({ ...old, live: dart(30), playstation: 'on', playstation_since: ago(60) })).toBe('dart')
    expect(kind({ ...old, live: dart(60), playstation: 'on', playstation_since: ago(30) })).toBe('ps')
    expect(kind({ ...old, live: dart(400) })).toBeNull()
    expect(kind({ ...old, foreground: 'com.netflix.ninja' })).toBeNull()
  })
})
