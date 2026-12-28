import { Clapperboard, Pause, Tv } from 'lucide-react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { supabase } from '../../lib/supabase'
import { berlinHHMM, longDate, useNow } from '../../lib/time'
import { currentSeries, useMovieStore, type Movie } from '../movies/movieStore'
import { useEnabledModules } from '../useModules'
import { cinemaNow, progressOf, type Cinema } from './cinemaLogic'
import { useTv, useTvFront } from './Playstation'

// Kinomodus (Wunsch Jonathan 28.12.2026): Solange ein Film oder eure Serie läuft, sitzt unten links an Wand und Handy
// Popcorn (Film) bzw. ein kleiner Fernseher (Serie), wie beim Ast und der PlayStation. Statt des Bildschirmschoners
// kommt an der Wand ein Kino-Bildschirm mit Szenenbild und Schriftzug.
// Vorschau im Browser: ?kino=film oder ?kino=serie

export type RunningCinema = Cinema & { movie: Movie }

export function useCinema(): RunningCinema | null {
  const enabled = useEnabledModules()
  const { tv } = useTv()
  const front = useTvFront()
  const { movies, watched } = useMovieStore()
  const now = useNow(30_000).getTime()
  const [openedAt] = useState(() => Date.now())
  const preview = new URLSearchParams(location.search).get('kino')
  if (preview) {
    const movie =
      preview === 'serie'
        ? currentSeries(movies)
        : (movies.find((m) => m.id === watched[0]?.movie_id && m.kind === 'movie') ?? movies.find((m) => m.kind === 'movie'))
    if (!movie) return null
    const runtime = (movie.runtime ?? 100) * 60_000
    const film = movie.kind === 'movie'
    return {
      movie,
      movieId: movie.id,
      startedAt: new Date(openedAt - runtime * 0.4).toISOString(),
      endsAt: film ? new Date(openedAt + runtime * 0.6).toISOString() : null,
      paused: false,
    }
  }
  if (!enabled?.has('filme')) return null
  const tvOn = enabled.has('fernseher')
  const c = cinemaNow(tvOn ? (tv?.watch ?? null) : null, movies, watched, front?.over ?? null, now)
  const movie = c && movies.find((m) => m.id === c.movieId)
  return c && movie ? { ...c, movie } : null
}

/**
 * Unten links, was am Fernseher läuft: Popcorn (Film), Dartscheibe (Dart), kleiner Fernseher (Serie und alles andere).
 * Wächst herein, verschwindet sanft. Die PlayStation hat ihre eigene Zeichnung (PlaystationCorner).
 */
export function CinemaCorner({ variant, cinema }: { variant: 'wall' | 'phone'; cinema: RunningCinema | null }) {
  const front = useTvFront()
  const movie = cinema?.movie
  const kind = movie ? (movie.kind === 'tv' ? 'tv' : 'film') : front && front.kind !== 'ps' ? front.kind : null
  const label = movie ? `${movie.title} läuft` : kind === 'dart' ? 'Dart läuft' : 'Der Fernseher läuft'
  const [shown, setShown] = useState<'film' | 'tv' | 'dart' | null>(null)
  useEffect(() => {
    if (kind) return setShown(kind)
    const t = setTimeout(() => setShown(null), 600)
    return () => clearTimeout(t)
  }, [kind])
  // Handy: über der Reiterleiste (wie der Ast)
  const [bottom, setBottom] = useState<number | undefined>(undefined)
  useLayoutEffect(() => {
    if (variant !== 'phone' || !shown) return
    const bar = document.querySelector('.hb-tabbar')
    const measure = () => setBottom(bar ? bar.getBoundingClientRect().height : undefined)
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [variant, shown])
  if (!shown) return null
  return (
    <div
      key={shown}
      className={`hb-kino is-${variant} ${kind ? '' : 'is-leaving'} ${cinema?.paused ? 'is-paused' : ''}`}
      style={bottom !== undefined ? { bottom } : undefined}
      role="status"
      aria-label={label}
    >
      {shown === 'tv' ? <TvDrawing /> : shown === 'dart' ? <DartDrawing /> : <PopcornDrawing />}
    </div>
  )
}

/** Popcorntüte; ab und zu hüpft ein Popcorn heraus */
function PopcornDrawing() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <g className="hb-kino-pop">
        <circle cx="50" cy="46" r="7" />
        <circle cx="56" cy="42" r="6" />
        <circle cx="57" cy="49" r="6" />
      </g>
      <g className="hb-kino-corn">
        <circle cx="34" cy="58" r="9" />
        <circle cx="46" cy="51" r="10" />
        <circle cx="60" cy="47" r="11" />
        <circle cx="74" cy="51" r="10" />
        <circle cx="86" cy="58" r="9" />
        <circle cx="54" cy="60" r="10" />
        <circle cx="68" cy="60" r="10" />
      </g>
      <g className="hb-kino-corn-shade">
        <circle cx="49" cy="54" r="3" />
        <circle cx="64" cy="50" r="3" />
        <circle cx="77" cy="55" r="3" />
        <circle cx="38" cy="60" r="2.5" />
      </g>
      <path className="hb-kino-bag" d="M26 62 H94 L85 114 a4 4 0 0 1 -4 3 H39 a4 4 0 0 1 -4 -3 Z" />
      <path className="hb-kino-stripe" d="M39.600 62 H53.200 L55 117 H45 Z M66.800 62 H80.400 L75 117 H65 Z" />
      <path
        className="hb-kino-rim"
        d="M24 60 q5.800 7 11.700 0 q5.800 7 11.700 0 q5.800 7 11.700 0 q5.800 7 11.700 0 q5.800 7 11.700 0 q5.800 7 11.700 0 v7 H24 Z"
      />
    </svg>
  )
}

/** Dartscheibe mit 20 Feldern; beim Erscheinen fliegen nacheinander drei Pfeile hinein, danach ist Ruhe */
function DartDrawing() {
  // Ring aus 20 gleich langen Strichen, jeder zweite sichtbar
  const dash = (r: number) => `${(2 * Math.PI * r) / 20} ${(2 * Math.PI * r) / 20}`
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <g transform="translate(58 64)">
        <circle r="50" className="hb-kino-db-rim" />
        <circle r="42" className="hb-kino-db-light" />
        <circle r="23" className="hb-kino-db-dark" strokeWidth="34" strokeDasharray={dash(23)} />
        <circle r="41" className="hb-kino-db-red" strokeWidth="4" />
        <circle r="41" className="hb-kino-db-green" strokeWidth="4" strokeDasharray={dash(41)} />
        <circle r="25" className="hb-kino-db-red" strokeWidth="4" />
        <circle r="25" className="hb-kino-db-green" strokeWidth="4" strokeDasharray={dash(25)} />
        <circle r="7" className="hb-kino-db-outer" />
        <circle r="3.5" className="hb-kino-db-bull" />
      </g>
      {[
        [58, 64],
        [66, 41],
        [40, 72],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g className="hb-kino-dart" style={{ animationDelay: `${500 + i * 320}ms` }}>
            <path className="hb-kino-dart-tip" d="M0 0 L9 -9" />
            <path className="hb-kino-dart-body" d="M8 -8 L20 -20" />
            <path className="hb-kino-dart-wing" d="M18 -18 L23 -33 L31 -36 L36 -31 L33 -23 Z" />
          </g>
        </g>
      ))}
    </svg>
  )
}

/** kleiner alter Fernseher mit Antenne; das Bild flimmert ganz leise */
function TvDrawing() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <path className="hb-kino-antenna" d="M58 46 L40 24 M62 46 L82 20" />
      <circle className="hb-kino-knob" cx="40" cy="24" r="3.500" />
      <circle className="hb-kino-knob" cx="82" cy="20" r="3.500" />
      <path className="hb-kino-legs" d="M34 108 L28 117 M86 108 L92 117" />
      <rect className="hb-kino-case" x="14" y="44" width="92" height="66" rx="14" />
      <rect className="hb-kino-glass" x="22" y="52" width="62" height="50" rx="10" />
      <path className="hb-kino-play" d="M47 67 L63 77 L47 87 Z" />
      <circle className="hb-kino-knob" cx="95" cy="64" r="4.500" />
      <circle className="hb-kino-knob" cx="95" cy="78" r="4.500" />
      <path className="hb-kino-grille" d="M91 90 h8 M91 95 h8" />
    </svg>
  )
}

let logosAsked = false

/** Kino-Bildschirm statt Bildschirmschoner: Szenenbild, Schriftzug, Endzeit. Antippen schließt ihn wie den Bildschirmschoner. */
export function CinemaScreen({ cinema, onClose }: { cinema: RunningCinema; onClose: () => void }) {
  const { movie, endsAt, paused } = cinema
  const now = useNow(1_000)
  const [noLogo, setNoLogo] = useState(false)
  const [noPicture, setNoPicture] = useState(false)
  // neuer Film ohne Schriftzug: einmal nachladen lassen, Realtime bringt ihn dann
  useEffect(() => {
    if (movie.logo_checked_at || logosAsked) return
    logosAsked = true
    supabase.functions.invoke('tv-home', { body: { action: 'logos' } })
  }, [movie.logo_checked_at])
  const img = (path: string, size: string) => `https://image.tmdb.org/t/p/${size}${path}`
  const progress = progressOf(cinema, movie.runtime, now.getTime())
  const leftMin = endsAt ? Math.max(1, Math.ceil((Date.parse(endsAt) - now.getTime()) / 60_000)) : null
  const line = paused ? (leftMin ? `Pause · noch ${leftMin} Min` : 'Pause') : endsAt ? `Fertig um ${berlinHHMM(endsAt)}` : null
  return (
    <div
      className="hb-saver hb-cinema"
      role="button"
      tabIndex={0}
      aria-label={`${movie.title} läuft, antippen zum Beenden`}
      onClick={onClose}
      onKeyDown={onClose}
    >
      {movie.backdrop_path && !noPicture && (
        <img className="hb-cinema-picture" src={img(movie.backdrop_path, 'w1280')} alt="" onError={() => setNoPicture(true)} />
      )}
      <div className="hb-cinema-shade" />
      <div className="hb-cinema-title">
        <span className="hb-cinema-kind">
          <Icon icon={paused ? Pause : movie.kind === 'tv' ? Tv : Clapperboard} size={20} />
          {movie.kind === 'tv' ? 'Unsere Serie' : 'Filmabend'}
        </span>
        {movie.logo_path && !noLogo ? (
          <img className="hb-cinema-logo" src={img(movie.logo_path, 'w500')} alt={movie.title} onError={() => setNoLogo(true)} />
        ) : (
          <span className="hb-cinema-name">{movie.title}</span>
        )}
        {line && <span className="hb-cinema-end">{line}</span>}
        {progress !== null && (
          <span className="hb-cinema-bar" aria-hidden="true">
            <i style={{ transform: `scaleX(${progress})` }} />
          </span>
        )}
      </div>
      <div className="hb-cinema-clock">
        <b>{berlinHHMM(now.toISOString())}</b>
        {longDate(now)}
      </div>
    </div>
  )
}
