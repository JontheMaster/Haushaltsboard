import { Music2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../components/Icon'
import { Cover } from './Cover'
import { useNowPlaying } from './useNowPlaying'

/** Größe der Schallplatte (wie das Cover in der Karte oben rechts) */
const DISC = 64
// Dauern und Kurven aus den Tokens (dur-base, dur-slow, dur-calm, ease-out, ease-spring)
const BASE = 240
const SLOW = 420
const CALM = 1200
const OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const SPRING = 'cubic-bezier(0.34, 1.56, 0.64, 1)'
/** Nur für den Flug: hebt sanft ab und landet sanft (ease-out allein wäre nach 0,3 s fast da) */
const GLIDE = 'cubic-bezier(0.45, 0, 0.2, 1)'
/** So lange wartet die Platte oben, bis Spotify das neue Lied meldet */
const WAIT_MS = 14_000
/** Noten entlang des Wegs: Stelle auf dem Bogen, Start in ms, Neigung */
const NOTES = [
  [0.2, 330, -14],
  [0.45, 480, 10],
  [0.65, 600, -8],
  [0.82, 740, 16],
  [0.94, 920, -12],
]

export type Flight = { key: number; uri: string; image: string | null; from: DOMRect; state: 'starting' | 'ok' | 'failed'; okAt?: number }
type Point = { x: number; y: number }

const center = (r: DOMRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
/** Seiten-Zoom am Wand-Tablet; gemessen wird in Bildschirm-Pixeln, darum hebt die Ebene ihn auf (wie DragOverlay) */
const pageZoom = () => parseFloat(document.documentElement.style.zoom) || 1
const coverInHeader = () =>
  document.querySelector<HTMLElement>('.hb-header-slot .is-front .hb-np-cover') ?? document.querySelector<HTMLElement>('.hb-header-slot .hb-np-cover')

/** Wo die Platte wartet: auf dem Cover, das schon oben steht; sonst dort, wo die Karte gleich erscheint, ohne andere Karten zu verdecken */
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
 * Playlist an der Wand gestartet (27.12.2026, Wunsch Jonathan): Eine Schallplatte rutscht aus dem Cover, fliegt im Bogen nach oben
 * rechts, dreht sich dort, bis Spotify spielt, und landet als Cover in der Karte „Läuft gerade“. Klappt es nicht, fliegt sie zurück.
 */
export function MusicFlight({ flight, onDone }: { flight: Flight; onDone: () => void }) {
  const { from, image, state, uri, okAt } = flight
  const disc = useRef<HTMLSpanElement>(null)
  const sleeve = useRef<HTMLSpanElement>(null)
  const ring = useRef<HTMLSpanElement>(null)
  const notes = useRef<HTMLSpanElement>(null)
  const at = useRef<Point>(center(from))
  const [z] = useState(pageZoom)
  const [arrived, setArrived] = useState(false)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })

  const playing = useNowPlaying()
  const runs = state === 'ok' && playing.some((p) => p.at > (okAt ?? 0) && (!p.context || p.context === uri))

  const place = (p: Point, scale: number) => `translate(${p.x - (DISC * z) / 2}px, ${p.y - (DISC * z) / 2}px) scale(${scale})`

  // Start: Platte aus der Hülle, dann im Bogen nach oben
  useLayoutEffect(() => {
    const start = center(from)
    const goal = waitingSpot(z)
    if (!goal || !disc.current || !sleeve.current) return done.current()
    // noch keine Musikkarte oben: sie erscheint erst, wenn die Platte landet
    if (!coverInHeader()) document.documentElement.dataset.musicFlight = '1'

    const small = from.width / (DISC * z)
    const out = { x: start.x, y: start.y - from.height * 0.6 }
    const bend = { x: Math.min(start.x, goal.x) - 48 * z, y: out.y - (out.y - goal.y) * 0.25 }
    const on = (t: number): Point => ({
      x: (1 - t) ** 2 * out.x + 2 * (1 - t) * t * bend.x + t ** 2 * goal.x,
      y: (1 - t) ** 2 * out.y + 2 * (1 - t) * t * bend.y + t ** 2 * goal.y,
    })
    const slide = disc.current.animate([{ transform: place(start, small * 0.9) }, { transform: place(out, small) }], { duration: BASE, easing: OUT, fill: 'both' })
    const path = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24
      return { transform: place(on(t), small + (1 - small) * t + 0.35 * Math.sin(Math.PI * t)) }
    })
    const fly = disc.current.animate(path, { duration: CALM, delay: BASE, easing: GLIDE, fill: 'forwards' })
    const cover = sleeve.current.animate(
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(1.08)', opacity: 1, offset: 0.4 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: SLOW, easing: OUT },
    )
    const trail = [...(notes.current?.children ?? [])].map((el, i) => {
      const [t, delay, tilt] = NOTES[i]
      const p = on(t)
      const pos = (dy: number, s: number) => `translate(${p.x}px, ${p.y - dy * z}px) rotate(${tilt}deg) scale(${s * z})`
      return el.animate(
        [
          { transform: pos(0, 0.4), opacity: 0 },
          { transform: pos(14, 1), opacity: 1, offset: 0.3 },
          { transform: pos(44, 0.9), opacity: 0 },
        ],
        { duration: CALM, delay: BASE + delay, easing: OUT, fill: 'both' },
      )
    })
    fly.onfinish = () => {
      at.current = goal
      setArrived(true)
    }
    return () => {
      for (const a of [slide, fly, cover, ...trail]) a.cancel()
      delete document.documentElement.dataset.musicFlight
    }
    // läuft einmal pro Start (key = Start)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ende: landen, zurückfliegen oder (Spotify meldet nichts) leise ausblenden
  const end = !arrived ? null : state === 'failed' ? 'back' : runs ? 'land' : null
  useEffect(() => {
    const el = disc.current
    if (!arrived || !el) return
    const timers: ReturnType<typeof setTimeout>[] = []
    const fade = () => {
      delete document.documentElement.dataset.musicFlight
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SLOW, easing: OUT, fill: 'forwards' }).onfinish = () => done.current()
    }
    if (end === 'back') {
      const to = place(center(from), from.width / (DISC * z))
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
          const cover = coverInHeader()
          const box = cover?.getBoundingClientRect()
          if (!cover || !box?.width) return fade()
          const spot = center(box)
          const size = box.width / (DISC * z)
          if (document.documentElement.dataset.musicFlight) {
            delete document.documentElement.dataset.musicFlight
            cover.closest('.hb-np')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SLOW, easing: OUT })
          }
          cover.animate(
            [
              { transform: 'scale(0.5)', opacity: 0 },
              { transform: 'scale(1)', opacity: 1 },
            ],
            { duration: SLOW, delay: BASE, easing: SPRING, fill: 'backwards' },
          )
          ring.current?.animate(
            [
              { transform: place(spot, size * 0.7), opacity: 0.7 },
              { transform: place(spot, size * 1.9), opacity: 0 },
            ],
            { duration: SLOW * 1.5, delay: BASE, easing: OUT },
          )
          el.animate(
            [
              { transform: place(at.current, 1), opacity: 1 },
              { transform: place(spot, size), opacity: 1, offset: 0.6 },
              { transform: place(spot, size * 0.9), opacity: 0 },
            ],
            { duration: SLOW, easing: OUT, fill: 'forwards' },
          )
          timers.push(setTimeout(() => done.current(), BASE + SLOW * 1.5))
        }, 80),
      )
    } else if (state === 'ok') timers.push(setTimeout(fade, WAIT_MS))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived, end, state])

  return createPortal(
    <div className={`hb-flight ${arrived && !end ? 'is-waiting' : ''}`} style={z === 1 ? undefined : { zoom: 1 / z }} aria-hidden="true">
      <span ref={ring} className="hb-flight-ring" style={{ width: DISC * z, height: DISC * z }} />
      <span ref={disc} className="hb-flight-disc" style={{ width: DISC * z, height: DISC * z }}>
        <span className="hb-vinyl">{image ? <img src={image} alt="" /> : <i />}</span>
        <Icon icon={Music2} size={18 * z} className="hb-flight-hum" />
        <Icon icon={Music2} size={14 * z} className="hb-flight-hum" />
      </span>
      {!arrived && (
        <span ref={sleeve} className="hb-flight-sleeve" style={{ left: from.left, top: from.top, width: from.width, height: from.height }}>
          <Cover image={image} />
        </span>
      )}
      <span ref={notes}>
        {NOTES.map(([t]) => (
          <span key={t} className="hb-flight-note">
            <Icon icon={Music2} size={22} />
          </span>
        ))}
      </span>
    </div>,
    document.body,
  )
}
