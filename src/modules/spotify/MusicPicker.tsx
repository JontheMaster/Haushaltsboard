import { Check, Heart, Plus, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { Toggle } from '../../components/Toggle'
import { Cover } from './Cover'
import { loadPlaylists, loadSpeakers, saveMusic, shortSpeaker, useCanPlay, type MusicConfig, type Playlist, type Speaker } from './musicStore'

/** Playlists und Lautsprecher aussuchen (Wand und Handy). Jeder Tipp speichert sofort, gilt für beide und für Alexa. */
export function MusicPicker({ config, onClose }: { config: MusicConfig; onClose: () => void }) {
  const canPlay = useCanPlay()
  // eigener Stand, damit Tippen sofort wirkt; gespeichert wird im Hintergrund
  const [mine, setMine] = useState(config.playlists)
  const [ours, setOurs] = useState(config.ours)
  const [speakers, setSpeakers] = useState<Speaker[]>(config.speakers)
  const [shuffle, setShuffle] = useState(config.shuffle)
  const [all, setAll] = useState<Playlist[] | null>(null)
  const [names, setNames] = useState<string[] | null>(null)
  const [query, setQuery] = useState('')
  const [failed, setFailed] = useState(false)
  // Reihenfolge beim Öffnen: Ausgewähltes oben, danach springt nichts mehr
  const [first] = useState(() => new Set(config.playlists.map((p) => p.uri)))

  useEffect(() => {
    loadPlaylists().then((l) => setAll(l ?? []))
    loadSpeakers().then((l) => setNames(l ?? []))
  }, [])

  async function save(patch: Partial<MusicConfig>) {
    setFailed(!(await saveMusic(patch)))
  }
  function toggle(p: Playlist) {
    const on = mine.some((x) => x.uri === p.uri)
    const next = on ? mine.filter((x) => x.uri !== p.uri) : [...mine, p]
    setMine(next)
    if (on && ours === p.uri) {
      setOurs(null)
      save({ playlists: next, ours: null })
    } else save({ playlists: next })
  }
  function markOurs(p: Playlist) {
    const next = mine.some((x) => x.uri === p.uri) ? mine : [...mine, p]
    const value = ours === p.uri ? null : p.uri
    setMine(next)
    setOurs(value)
    save({ playlists: next, ours: value })
  }
  function toggleSpeaker(name: string) {
    const next = speakers.some((s) => s.name === name) ? speakers.filter((s) => s.name !== name) : [...speakers, { name, label: shortSpeaker(name) }]
    setSpeakers(next)
    save({ speakers: next })
  }
  function makeDefault(name: string) {
    const hit = speakers.find((s) => s.name === name) ?? { name, label: shortSpeaker(name) }
    const next = [hit, ...speakers.filter((s) => s.name !== name)]
    setSpeakers(next)
    save({ speakers: next })
  }

  // Gewählte bleiben sichtbar, auch wenn Spotify sie gerade nicht liefert
  const known = [...config.playlists, ...(all ?? []).filter((p) => !first.has(p.uri))]
  const q = query.trim().toLowerCase()
  const shown = q ? known.filter((p) => p.name.toLowerCase().includes(q)) : known
  const deviceNames = [...new Set([...speakers.map((s) => s.name), ...(names ?? [])])].sort()

  return createPortal(
    <Sheet title="Musik auswählen" onClose={onClose} tall>
      {failed && (
        <p role="status" className="rounded-md bg-urgent-soft px-3 py-2 text-label text-urgent">
          Speichern hat nicht geklappt. Prüf die Verbindung.
        </p>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="font-semibold text-ink">Lautsprecher</h3>
        <p className="text-label text-ink-muted">Der Haken zeigt ihn in der Kachel. Der Stern ist der Standard, auch für Alexa. „Überall“ ist eure Echo-Gruppe.</p>
        {names === null && <p className="text-label text-ink-muted">Lautsprecher laden …</p>}
        <ul className="hb-music-list">
          {deviceNames.map((name) => {
            const on = speakers.some((s) => s.name === name)
            const main = speakers[0]?.name === name
            return (
              <li key={name} className="hb-music-pick">
                <span className="hb-music-name">
                  <span className="hb-music-title">{speakers.find((s) => s.name === name)?.label ?? shortSpeaker(name)}</span>
                  <span className="hb-music-sub">{name}</span>
                </span>
                <button type="button" className={`hb-icon-btn hb-music-heart ${main ? 'is-on' : ''}`} aria-pressed={main} aria-label={`${name} als Standard`} onClick={() => makeDefault(name)}>
                  <Icon icon={Star} size={20} />
                </button>
                <button type="button" className={`hb-icon-btn hb-music-check ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={`${name} in der Kachel zeigen`} onClick={() => toggleSpeaker(name)}>
                  <Icon icon={on ? Check : Plus} size={20} />
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <Toggle
        label="Gemischt abspielen"
        checked={shuffle}
        onChange={(on) => {
          setShuffle(on)
          save({ shuffle: on })
        }}
      />

      <section className="flex flex-col gap-2">
        <h3 className="font-semibold text-ink">Playlists</h3>
        <p className="text-label text-ink-muted">Der Haken bringt eine Playlist in die Kachel. Das Herz macht sie zu „unserer Playlist“ für Alexa.</p>
        {known.length > 8 && (
          <input className="hb-input" type="search" placeholder="Playlist suchen" aria-label="Playlist suchen" value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        {all === null && <p className="text-label text-ink-muted">Playlists laden …</p>}
        {all?.length === 0 && (
          <p className="text-label text-ink-muted">
            {canPlay === false ? 'Verbinde Spotify am Handy einmal neu (Alle Funktionen → Musik), dann stehen hier eure Playlists.' : 'Spotify hat keine Playlists geliefert.'}
          </p>
        )}
        <ul className="hb-music-list">
          {shown.map((p) => {
            const on = mine.some((x) => x.uri === p.uri)
            const isOurs = ours === p.uri
            return (
              <li key={p.uri} className="hb-music-pick">
                <Cover image={p.image} />
                <span className="hb-music-name">
                  <span className="hb-music-title">{p.name}</span>
                  <span className="hb-music-sub">{[p.tracks ? `${p.tracks} Lieder` : '', p.owner].filter(Boolean).join(' · ')}</span>
                </span>
                <button type="button" className={`hb-icon-btn hb-music-heart ${isOurs ? 'is-on' : ''}`} aria-pressed={isOurs} aria-label={`${p.name} als unsere Playlist markieren`} onClick={() => markOurs(p)}>
                  <Icon icon={Heart} size={20} />
                </button>
                <button type="button" className={`hb-icon-btn hb-music-check ${on ? 'is-on' : ''}`} aria-pressed={on} aria-label={`${p.name} in der Kachel zeigen`} onClick={() => toggle(p)}>
                  <Icon icon={on ? Check : Plus} size={20} />
                </button>
              </li>
            )
          })}
        </ul>
        {all !== null && q && !shown.length && <p className="text-label text-ink-muted">Nichts gefunden.</p>}
      </section>
    </Sheet>,
    document.body,
  )
}
