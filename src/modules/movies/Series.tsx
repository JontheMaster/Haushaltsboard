import { ChevronRight, Flag, Tv } from 'lucide-react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { Tile } from '../../components/Tile'
import type { TileProps } from '../types'
import { currentSeries, finishSeries, openFilms, ourServices, PART_KEY, seasonNews, useFilmConfig, useMovieStore, type Movie } from './movieStore'
import { PosterCard, PosterImage } from './Poster'
import { Suggestions } from './Suggestions'
import { TvPlayButton } from './TvPlay'

// Serien (Wunsch Jonathan 20.12.2026): eine Serie „schauen wir gerade“ mit „Nächste Folge“ am Fernseher (die App des
// Dienstes weiß, welche Folge dran ist), gemerkte und geschaute Serien, Vorschläge. Keine Folgen, keine Bewertung.

/** „Netflix · Staffel 3“ bzw. mit Hinweis auf eine neue Staffel */
function seriesMeta(m: Movie, services: string[]): string {
  const service = ourServices(m, services)[0]
  const seasons = m.tv_info?.seasons
  return [service ?? 'bei keinem eurer Dienste', seasons ? (seasons === 1 ? '1 Staffel' : `${seasons} Staffeln`) : null].filter(Boolean).join(' · ')
}

/** Filme → Serien (Wand und Handy) */
export function SeriesPart({ wall, showToast, onOpen }: { wall: boolean; showToast: (m: string) => void; onOpen: (id: string) => void }) {
  const { movies, votes, loaded } = useMovieStore()
  const { services } = useFilmConfig()
  const current = currentSeries(movies)
  const list = movies.filter((m) => m.kind === 'tv' && m.status === 'merkliste' && m.id !== current?.id)
  const done = movies.filter((m) => m.kind === 'tv' && m.status === 'gesehen' && m.id !== current?.id)
  const badge = (m: Movie) => seasonNews(m) ?? ourServices(m, services)[0] ?? null
  const grid = (items: Movie[], dim = false) => (
    <div className={`hb-film-grid ${wall ? 'is-wall' : ''}`}>
      {items.map((m) => (
        <PosterCard key={m.id} movie={m} votes={votes} badge={badge(m)} dim={dim} onOpen={() => onOpen(m.id)} />
      ))}
    </div>
  )
  if (!loaded) return null
  return (
    <div className={wall ? 'min-h-0 flex-1 overflow-y-auto hb-scroll-quiet' : ''}>
      <div className="flex flex-col gap-5">
        {current ? (
          <NowCard m={current} wall={wall} meta={seriesMeta(current, services)} onOpen={() => onOpen(current.id)} showToast={showToast} />
        ) : (
          <div className="hb-series-now is-empty">
            <Icon icon={Tv} size={22} className="text-ink-muted" />
            <p className="text-body text-ink-muted">
              Noch keine Serie ausgewählt. Tippt unten eine Serie an und wählt „Schauen wir gerade“, oder merkt euch eine über „Merken“.
            </p>
          </div>
        )}
        {list.length > 0 && (
          <section className="flex flex-col gap-3">
            <h3 className="hb-sugg-head">Gemerkte Serien</h3>
            {grid(list)}
          </section>
        )}
        {done.length > 0 && (
          <section className="flex flex-col gap-3">
            <h3 className="hb-sugg-head">Schon geschaut</h3>
            {grid(done, true)}
          </section>
        )}
        <Suggestions wall={false} series showToast={showToast} onOpenMovie={onOpen} />
      </div>
    </div>
  )
}

function NowCard({ m, wall, meta, onOpen, showToast }: { m: Movie; wall: boolean; meta: string; onOpen: () => void; showToast: (t: string) => void }) {
  const { services } = useFilmConfig()
  const news = seasonNews(m)
  return (
    <section className={`hb-series-now ${wall ? 'is-wall' : ''}`}>
      <button type="button" className="hb-series-now-poster" onClick={onOpen} aria-label={`${m.title} öffnen`}>
        <PosterImage path={m.poster_path} title={m.title} size={wall ? 'w342' : 'w185'} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <span className="hb-series-kicker">Schauen wir gerade</span>
        <button type="button" className="hb-series-title text-left" onClick={onOpen}>
          {m.title}
        </button>
        <span className="text-label text-ink-muted">{meta}</span>
        {news && <span className="hb-series-news self-start">{news}</span>}
        <div className="mt-1 flex flex-wrap items-start gap-2">
          <TvPlayButton movieId={m.id} service={ourServices(m, services)[0] ?? null} size={wall ? 'lg' : undefined}>
            Nächste Folge
          </TvPlayButton>
          <Button
            variant="ghost"
            icon={<Icon icon={Flag} size={18} />}
            onClick={async () => {
              if (await finishSeries(m.id)) showToast(`${m.title} fertig geschaut`)
            }}
          >
            Fertig geschaut
          </Button>
        </div>
      </div>
    </section>
  )
}

const openSeries = (id?: string) => {
  try {
    localStorage.setItem(PART_KEY, 'serien')
  } catch {
    // nur Komfort
  }
  openFilms(id)
}

/** Handy-Startseite: „Unsere Serie“ mit Knopf „Nächste Folge“ */
export function SeriesTile({ delay }: TileProps) {
  const { movies, loaded } = useMovieStore()
  const { services } = useFilmConfig()
  const m = currentSeries(movies)
  const news = m ? seasonNews(m) : null
  return (
    <Tile
      title="Unsere Serie"
      icon={Tv}
      delay={delay}
      action={
        <button type="button" className="hb-icon-btn" aria-label="Serien öffnen" onClick={() => openSeries()}>
          <Icon icon={ChevronRight} size={20} />
        </button>
      }
    >
      {!loaded ? null : m ? (
        <div className="flex flex-col gap-3">
          <button type="button" className="hb-year-row w-full text-left" onClick={() => openSeries(m.id)}>
            <PosterImage path={m.poster_path} title={m.title} size="w92" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-semibold text-ink">{m.title}</span>
              <span className="text-label text-ink-muted">{seriesMeta(m, services)}</span>
              {news && <span className="hb-series-news mt-1 self-start">{news}</span>}
            </span>
          </button>
          <TvPlayButton movieId={m.id} service={ourServices(m, services)[0] ?? null} variant="default">
            Nächste Folge
          </TvPlayButton>
        </div>
      ) : (
        <button type="button" className="text-left text-body text-ink-muted" onClick={() => openSeries()}>
          Noch keine Serie ausgewählt. Antippen und eine wählen.
        </button>
      )}
    </Tile>
  )
}
