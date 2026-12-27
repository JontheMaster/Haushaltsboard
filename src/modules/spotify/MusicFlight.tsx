import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Cover } from './Cover'
import { useNowPlaying } from './useNowPlaying'

/** Größe des fliegenden Covers (wie in der Karte oben rechts) */
const SIZE = 64
// Dauern und Kurven aus den Tokens (dur-base, dur-slow, dur-calm, ease-out, ease-spring)
const BASE = 240
const SLOW = 420
const CALM = 1200
const OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
/** Nur für den Flug: hebt sanft ab und landet sanft (ease-out allein wäre nach 0,3 s fast da) */
const GLIDE = 'cubic-bezier(0.45, 0, 0.2, 1)'
/** So lange wartet das Cover oben, bis Spotify das neue Lied meldet */
const WAIT_MS = 14_000
/** Klangbalken entlang des Wegs: Stelle auf dem Bogen, Start in ms */
const TRAIL = [
  [0.12, 270],
  [0.3, 390],
  [0.5, 510],
  [0.68, 620],
  [0.84, 760],
]

export type Flight = { key: number; uri: string; image: string | null; from: DOMRect; state: 'starting' | 'ok' | 'failed'; okAt?: number }
type Point = { x: number; y: number }

const center = (r: DOMRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
/** Seiten-Zoom am Wand-Tablet; gemessen wird in Bildschirm-Pixeln, darum hebt die Ebene ihn auf (wie DragOverlay) */
const pageZoom = () => parseFloat(document.documentElement.style.zoom) || 1
const coverInHeader = () =>
  document.querySelector<HTMLElement>('.hb-header-slot .is-front .hb-np-cover') ?? document.querySelector<HTMLElement>('.hb-header-slot .hb-np-cover')

/** Wo das Cover wartet: auf dem Cover, das schon oben steht; sonst dort, wo die Karte gleich erscheint, ohne andere Karten zu verdecken */
function waitingSpot(z: number): Point | null {
  const cover = coverInHeader()?.getBoundingClientRect()
  if (cover?.width) return center(cover)
  const slot = document.querySelector('.hb-header-slot')
  const box = slot?.getBoundingClientRect()
  const header = slot?.closest('header')?.getBoundingClientRect()
  // links neben den Karten, über den Knöpfen
  if (header && box?.width) return { x: box.left - 48 * z, y: header.top + 36 * z }
  return header ? { x: header.right - 360 * z, y: header.top + header.height / 2 } : null
}

/**
 * Playlist an der Wand gestartet (27.12.2026, Wunsch Jonathan; keine Schallplatte, die passt nicht zu Spotify): Das Cover hebt ab,
 * fliegt im Bogen nach oben rechts und zieht Klangbalken hinter sich her. Dort pulsiert es im Takt, bis Spotify spielt, und dreht sich
 * in der Karte „Läuft gerade“ zum Cover des Lieds um. Klappt der Start nicht, fliegt es zurück.
 */
export function MusicFlight({ flight, onDone }: { flight: Flight; onDone: () => void }) {
  const { from, image, state, uri, okAt } = flight
  const cover = useRef<HTMLSpanElement>(null)
  const ring = useRef<HTMLSpanElement>(null)
  const trail = useRef<HTMLSpanElement>(null)
  const at = useRef<Point>(center(from))
  const [z] = useState(pageZoom)
  const [arrived, setArrived] = useState(false)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  const playing = useNowPlaying()
  const runs = state === 'ok' && playing.some((p) => p.at > (okAt ?? 0) && (!p.context || p.context === uri))

  const place = (p: Point, scale: number, tilt = 0, flip = 0) =>
    `translate(${p.x - (SIZE * z) / 2}px, ${p.y - (SIZE * z) / 2}px) perspective(400px) rotateY(${flip}deg) rotate(${tilt}deg) scale(${scale})`

  // Start: Cover hebt ab, dann im Bogen nach oben
  useLayoutEffect(() => {
    const start = center(from)
    const goal = waitingSpot(z)
    if (!goal || !cover.current) return done.current()
    // noch keine Musikkarte oben: sie erscheint erst, wenn das Cover landet
    if (!coverInHeader()) document.documentElement.dataset.musicFlight = '1'

    const small = from.width / (SIZE * z)
    const lift = small * 1.2
    const out = { x: start.x, y: start.y - 10 * z }
    const bend = { x: Math.min(start.x, goal.x) - 48 * z, y: out.y - (out.y - goal.y) * 0.25 }
    const on = (t: number): Point => ({
      x: (1 - t) ** 2 * out.x + 2 * (1 - t) * t * bend.x + t ** 2 * goal.x,
      y: (1 - t) ** 2 * out.y + 2 * (1 - t) * t * bend.y + t ** 2 * goal.y,
    })
    const up = cover.current.animate([{ transform: place(start, small) }, { transform: place(out, lift, -4) }], { duration: BASE, easing: OUT, fill: 'both' })
    const path = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24
      // unterwegs größer (kommt näher) und leicht in die Kurve gelegt
      return { transform: place(on(t), lift + (1 - lift) * t + 0.3 * Math.sin(Math.PI * t), -4 * (1 - t) - 10 * Math.sin(Math.PI * t)) }
    })
    const fly = cover.current.animate(path, { duration: CALM, delay: BASE, easing: GLIDE, fill: 'forwards' })
    const bars = [...(trail.current?.children ?? [])].map((el, i) => {
      const [t, delay] = TRAIL[i]
      const p = on(t)
      const pos = (sy: number) => `translate(${p.x}px, ${p.y}px) scale(${z}, ${sy * z})`
      return el.animate(
        [
          { transform: pos(0.2), opacity: 0 },
          { transform: pos(1), opacity: 1, offset: 0.25 },
          { transform: pos(0.8), opacity: 0.9, offset: 0.55 },
          { transform: pos(0.1), opacity: 0 },
        ],
        { duration: CALM, delay: BASE + delay, easing: OUT, fill: 'both' },
      )
    })
    fly.onfinish = () => {
      at.current = goal
      setArrived(true)
    }
    return () => {
      for (const a of [up, fly, ...bars]) a.cancel()
      delete document.documentElement.dataset.musicFlight
    }
    // läuft einmal pro Start (key = Start)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ende: landen, zurückfliegen oder (Spotify meldet nichts) leise ausblenden
  const end = !arrived ? null : state === 'failed' ? 'back' : runs ? 'land' : null
  useEffect(() => {
    const el = cover.current
    if (!arrived || !el) return
    const timers: ReturnType<typeof setTimeout>[] = []
    const fade = () => {
      delete document.documentElement.dataset.musicFlight
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SLOW, easing: OUT, fill: 'forwards' }).onfinish = () => done.current()
    }
    if (end === 'back') {
      const to = place(center(from), from.width / (SIZE * z))
      el.animate(
        [
          { transform: place(at.current, 1), opacity: 1 },
          { transform: to, opacity: 1, offset: 0.8 },
          { transform: to, opacity: 0 },
        ],
        { duration: SLOW, easing: OUT, fill: 'forwards' },
      ).onfinish = () => done.current()
    } else if (end === 'land') {
      // kurz warten, bis die Kopfzeile Platz gemacht hat
      timers.push(
        setTimeout(() => {
          const song = coverInHeader()
          const box = song?.getBoundingClientRect()
          if (!song || !box?.width) return fade()
          const spot = center(box)
          const size = box.width / (SIZE * z)
          if (document.documentElement.dataset.musicFlight) {
            delete document.documentElement.dataset.musicFlight
            song.closest('.hb-np')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SLOW, easing: OUT })
          }
          // auf das Cover der Karte, dort bis zur Kante drehen …
          el.animate(
            [
              { transform: place(at.current, 1), easing: OUT },
              { transform: place(spot, size), offset: 0.6, easing: 'ease-in' },
              { transform: place(spot, size, 0, 90) },
            ],
            { duration: SLOW, fill: 'forwards' },
          )
          // … und von der Kante aus als Cover des Lieds weiter
          song.animate(
            [
              { transform: 'perspective(400px) rotateY(-90deg)', opacity: 0 },
              { transform: 'perspective(400px) rotateY(-89deg)', opacity: 1, offset: 0.01 },
              { transform: 'perspective(400px) rotateY(0deg)', opacity: 1 },
            ],
            { duration: SLOW * 1.5, delay: SLOW, easing: SPRING, fill: 'backwards' },
          )
          ring.current?.animate(
            [
              { transform: place(spot, size), opacity: 0.7 },
              { transform: place(spot, size * 1.7), opacity: 0 },
            ],
            { duration: SLOW * 1.5, delay: SLOW, easing: OUT },
          )
          timers.push(setTimeout(() => done.current(), SLOW * 2.5))
        }, 80),
      )
    } else if (state === 'ok') timers.push(setTimeout(fade, WAIT_MS))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, end, state])

  return createPortal(
    <div className={`hb-flight ${arrived && !end ? 'is-waiting' : ''}`} style={z === 1 ? undefined : { zoom: 1 / z }} aria-hidden="true">
      <span ref={trail}>
        {TRAIL.map(([t]) => (
          <span key={t} className="hb-flight-bars">
            <i />
            <i />
            <i />
            <i />
          </span>
        ))}
      </span>
      <span ref={ring} className="hb-flight-ring" style={{ width: SIZE * z, height: SIZE * z }} />
      <span ref={cover} className="hb-flight-cover" style={{ width: SIZE * z, height: SIZE * z }}>
        <span className="hb-flight-beat">
          <Cover image={image} />
        </span>
      </span>
    </div>,
    document.body,
  )
}
