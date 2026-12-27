import { Heart, ListMusic, Music, Pause, Play, SkipForward, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { Tile } from '../../components/Tile'
import { useDevice } from '../../lib/device'
import type { TileProps } from '../types'
import { Cover } from './Cover'
import { MusicFlight, type Flight } from './MusicFlight'
import { MusicPicker } from './MusicPicker'
import { controlMusic, moveMusic, playPlaylist, useCanPlay, useMusicConfig, type Playlist } from './musicStore'
import { useNowPlaying, type Playing } from './useNowPlaying'

/** an der Wand gilt ein anderer Lautsprecher so lange, danach wieder der Standard */
const WALL_PICK_MS = 2 * 60_000
/** so lange bleibt Pausiertes zum Weiterspielen stehen */
const PAUSED_MS = 10 * 60_000

/**
 * Kachel „Musik“ (27.12.2026, Wunsch Jonathan): was gerade läuft und eure ausgewählten Playlists, ein Tipp startet sie auf dem Echo.
 * An der Wand die zweite Karte im Stapel auf dem Wetter, am Handy über „Startseite anpassen“.
 */
export function MusicTile({ delay }: TileProps) {
  const wall = useDevice().device !== 'phone'
  const config = useMusicConfig()
  const canPlay = useCanPlay()
  const playing = useNowPlaying()
  const [picker, setPicker] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [starting, setStarting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [flight, setFlight] = useState<Flight | null>(null)
  const [paused, setPaused] = useState<Playing | null>(null)

  // zuerst, was auf euren Lautsprechern läuft
  const atHome = (p: Playing) => config.speakers.some((s) => s.name === p.device)
  const live = playing.find(atHome) ?? playing[0]
  const current = live ?? paused
  // gewählt ist, was man antippt, sonst der Lautsprecher, auf dem gerade etwas läuft, sonst der Standard
  const speaker = config.speakers.find((s) => s.name === picked) ?? config.speakers.find((s) => s.name === live?.device) ?? config.speakers[0]

  useEffect(() => {
    if (!wall || !picked) return
    const t = setTimeout(() => setPicked(null), WALL_PICK_MS)
    return () => clearTimeout(t)
  }, [wall, picked])
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 10_000)
    return () => clearTimeout(t)
  }, [error])
  useEffect(() => {
    if (!paused) return
    const t = setTimeout(() => setPaused(null), PAUSED_MS)
    return () => clearTimeout(t)
  }, [paused])

  async function start(p: Playlist, row: HTMLElement) {
    if (starting) return
    if (!speaker) return setPicker(true)
    setError(null)
    setStarting(p.uri)
    // an der Wand fliegt eine Schallplatte zur Karte oben rechts
    const cover = row.querySelector('.hb-music-cover')
    const key = (flight?.key ?? 0) + 1
    if (wall && cover && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFlight({ key, uri: p.uri, image: p.image, from: cover.getBoundingClientRect(), state: 'starting' })
    }
    const r = await playPlaylist(p.uri, speaker.name)
    setStarting(null)
    setFlight((f) => (f?.key === key ? { ...f, state: r.ok ? 'ok' : 'failed', okAt: Date.now() } : f))
    if (r.ok) setPaused(null)
    else setError(r.message ?? null)
  }

  async function pickSpeaker(name: string) {
    setPicked(name)
    if (!live?.canControl || !atHome(live) || live.device === name) return
    setError(null)
    const r = await moveMusic(live.memberId, name)
    if (!r.ok) {
      setError(r.message ?? null)
      setPicked(null)
    }
  }

  async function control(action: 'pause' | 'resume' | 'next', p: Playing) {
    setError(null)
    const r = await controlMusic(action, p.memberId)
    if (!r.ok) return setError(r.message ?? null)
    if (action === 'pause') setPaused(p)
    if (action === 'resume') setPaused(null)
  }

  // eure Playlist steht immer zuerst
  const lists = [...config.playlists].sort((a, b) => Number(b.uri === config.ours) - Number(a.uri === config.ours))

  return (
    <>
      <Tile
        title="Musik"
        icon={Music}
        delay={delay}
        className={`hb-music ${wall ? 'is-wall' : ''}`}
        action={
          <button type="button" className="hb-icon-btn" aria-label="Playlists und Lautsprecher auswählen" onClick={() => setPicker(true)}>
            <Icon icon={SlidersHorizontal} size={20} />
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          {current && <Now p={current} paused={!live} canControl={!!current.canControl && atHome(current)} onControl={control} />}
          {error && (
            <p role="status" className="rounded-md bg-urgent-soft px-3 py-2 text-label text-urgent">
              {error}
            </p>
          )}
          {canPlay === false && <p className="text-label text-ink-muted">Verbinde Spotify am Handy einmal neu, dann kann das Board Musik starten.</p>}
          {lists.length === 0 && canPlay === false ? null : lists.length === 0 ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-body text-ink-muted">Noch keine Playlists ausgewählt.</p>
              <Button icon={<Icon icon={ListMusic} size={20} />} onClick={() => setPicker(true)}>
                Playlists auswählen
              </Button>
            </div>
          ) : (
            <>
              {config.speakers.length > 1 && (
                <div className="hb-seg is-small hb-music-where" role="group" aria-label="Lautsprecher">
                  {config.speakers.map((s) => (
                    <button key={s.name} type="button" aria-pressed={s === speaker} className={s === speaker ? 'is-on' : ''} onClick={() => pickSpeaker(s.name)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
              <ul className="hb-music-list">
                {lists.map((p) => {
                  const on = live?.context === p.uri
                  return (
                    <li key={p.uri}>
                      <button
                        type="button"
                        className={`hb-music-row ${starting === p.uri ? 'is-busy' : ''}`}
                        disabled={!!starting || canPlay === false}
                        aria-label={`${p.name} abspielen${speaker ? `, ${speaker.label}` : ''}`}
                        onClick={(e) => start(p, e.currentTarget)}
                      >
                        <Cover image={p.image} />
                        <span className="hb-music-name">
                          <span className="hb-music-title">{p.name}</span>
                          {p.uri === config.ours && (
                            <span className="hb-music-ours">
                              <Icon icon={Heart} size={13} /> Unsere Playlist
                            </span>
                          )}
                        </span>
                        <span className="hb-music-play">{on ? <Eq /> : starting === p.uri ? '…' : <Icon icon={Play} size={18} />}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      </Tile>
      {flight && <MusicFlight key={flight.key} flight={flight} onDone={() => setFlight(null)} />}
      {picker && <MusicPicker config={config} onClose={() => setPicker(false)} />}
    </>
  )
}

function Now({ p, paused, canControl, onControl }: { p: Playing; paused: boolean; canControl: boolean; onControl: (a: 'pause' | 'resume' | 'next', p: Playing) => void }) {
  return (
    <div className="hb-music-now">
      <Cover image={p.image} />
      <span className="hb-music-name">
        <span className="hb-music-title">{p.title}</span>
        <span className="hb-music-sub">{paused ? 'Pausiert' : p.artists}</span>
      </span>
      {canControl && (
        <span className="flex flex-none">
          <button type="button" className="hb-icon-btn" aria-label={paused ? 'Weiterspielen' : 'Pausieren'} onClick={() => onControl(paused ? 'resume' : 'pause', p)}>
            <Icon icon={paused ? Play : Pause} size={22} />
          </button>
          {!paused && (
            <button type="button" className="hb-icon-btn" aria-label="Nächstes Lied" onClick={() => onControl('next', p)}>
              <Icon icon={SkipForward} size={20} />
            </button>
          )}
        </span>
      )}
    </div>
  )
}

function Eq() {
  return (
    <span className="hb-np-eq" aria-label="Läuft gerade">
      <i />
      <i />
      <i />
    </span>
  )
}
