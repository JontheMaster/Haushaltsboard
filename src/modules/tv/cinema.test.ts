import { describe, expect, it } from 'vitest'
import { applyReport, endsAtOf, type Watch } from '../../../supabase/functions/_shared/tvWatch'
import { cinemaNow, progressOf } from './cinemaLogic'

const T0 = Date.parse('2026-12-28T19:00:00Z')
const at = (min: number) => T0 + min * 60_000
const iso = (min: number) => new Date(at(min)).toISOString()
const film = { id: 'f', tmdb_id: 1, kind: 'movie' as const, runtime: 100 }
const serie = { id: 's', tmdb_id: 2, kind: 'tv' as const, runtime: 42 }
const night = { movie_id: 'f', started_at: iso(0), ends_at: iso(100) }
const start = (over: Partial<Watch> = {}): Watch => ({
  tmdb_id: 1,
  kind: 'movie',
  app: 'netflix',
  status: 'opened',
  since: iso(0),
  at: iso(0),
  live: false,
  played_s: 0,
  left_s: null,
  ...over,
})

describe('applyReport', () => {
  it('nimmt Stand und Länge aus der App', () => {
    const w = applyReport(start(), { status: 'playing', app: 'netflix', position_s: 600, duration_s: 6000 }, 100, at(5))!
    expect(w.left_s).toBe(5400)
    expect(endsAtOf(w, at(5))).toBe(iso(95))
  })
  it('zählt ohne Stand nur, was wirklich lief: Pause schiebt das Ende', () => {
    let w = applyReport(start(), { status: 'playing', app: 'netflix' }, 100, at(4))!
    expect(endsAtOf(w, at(4))).toBe(iso(104))
    w = applyReport(w, { status: 'playing', app: 'netflix' }, 100, at(9))!
    w = applyReport(w, { status: 'paused', app: 'netflix' }, 100, at(14))!
    expect(w.left_s).toBe(90 * 60)
    w = applyReport(w, { status: 'playing', app: 'netflix' }, 100, at(34))!
    expect(endsAtOf(w, at(34))).toBe(iso(124))
  })
  it('lässt sich von Werbung und Trailern nicht täuschen', () => {
    const w = applyReport(start(), { status: 'playing', app: 'netflix', position_s: 5, duration_s: 30 }, 100, at(1))!
    expect(w.left_s).toBeNull()
  })
  it('kennt bei Serien ohne Länge kein Ende, mit Länge schon', () => {
    const s = start({ tmdb_id: 2, kind: 'tv' })
    expect(applyReport(s, { status: 'playing', app: 'netflix' }, 42, at(3))!.left_s).toBeNull()
    expect(applyReport(s, { status: 'playing', app: 'netflix', position_s: 60, duration_s: 2520 }, 42, at(3))!.left_s).toBe(2460)
  })
  it('andere App ohne Titel: wir wissen nicht, was läuft', () => {
    expect(applyReport(start(), { status: 'playing', app: 'youtube' }, 100, at(3))).toBeNull()
  })
})

describe('cinemaNow', () => {
  const now = (w: Watch | null, min: number, nights = [night], ps: string | null = null) => cinemaNow(w, [film, serie], nights, ps, at(min))
  it('Filmabend allein reicht, bis zum Ende', () => {
    expect(now(null, 50)?.movieId).toBe('f')
    expect(now(null, 101)).toBeNull()
  })
  it('Serie vom Board gestartet: ohne Rückmeldung eine Folge lang, ohne Endzeit', () => {
    const w = start({ tmdb_id: 2, kind: 'tv' })
    expect(now(w, 40, [])).toMatchObject({ movieId: 's', endsAt: null })
    expect(now(w, 60, [])).toBeNull()
  })
  it('mit laufenden Meldungen so lange, wie sie kommen', () => {
    const w = start({ tmdb_id: 2, kind: 'tv', live: true, status: 'playing', at: iso(150) })
    expect(now(w, 155, [])?.movieId).toBe('s')
    expect(now(w, 163, [])).toBeNull()
  })
  it('zugemacht heißt Schluss, auch wenn der Filmabend noch liefe', () => {
    expect(now(start({ live: true, status: 'stopped', at: iso(30) }), 31)).toBeNull()
  })
  it('Pause: Ende wandert mit', () => {
    const c = now(start({ live: true, status: 'paused', at: iso(20), left_s: 4800 }), 25)!
    expect(c).toMatchObject({ paused: true, endsAt: iso(105) })
    expect(progressOf(c, 100, at(25))).toBeCloseTo(0.2)
  })
  it('PlayStation danach gewinnt, PlayStation davor nicht', () => {
    expect(now(null, 50, [night], iso(40))).toBeNull()
    expect(now(null, 50, [night], iso(-30))?.movieId).toBe('f')
  })
})
