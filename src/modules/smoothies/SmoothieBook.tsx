import { Check, ChevronLeft, ChevronRight, Lightbulb, Pencil, Plus, Search, ShoppingCart } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { PageHeader } from '../../components/PageHeader'
import { Sheet } from '../../components/Sheet'
import { sameFood } from '../../../supabase/functions/_shared/shelfLife'
import { useImageUrl } from '../meals/recipeStore'
import { useBring } from '../shopping/useBring'
import { matches, shopRows, splitLine } from './logic'
import { SmoothieEditor } from './SmoothieEditor'
import { useSmoothies, type Smoothie } from './smoothieStore'

type View = { kind: 'grid' } | { kind: 'page'; id: string } | { kind: 'edit'; id?: string }

/** Smoothie-Bibliothek (Handy, Reiter „Essen“, Glas-Symbol neben „Rezepte“): Übersicht mit Suche, dann zum Durchblättern je eine Seite */
export function SmoothieBook({ onBack, showToast }: { onBack: () => void; showToast: (m: string) => void }) {
  const { items, status } = useSmoothies()
  const [view, setView] = useState<View>({ kind: 'grid' })
  const [query, setQuery] = useState('')
  const [shop, setShop] = useState<Smoothie | null>(null)
  const shown = items.filter((s) => matches(s, query))
  const go = (v: View) => {
    setView(v)
    window.scrollTo({ top: 0 })
  }

  if (view.kind === 'edit') {
    return (
      <SmoothieEditor
        key={view.id ?? 'neu'}
        smoothie={items.find((s) => s.id === view.id)}
        onBack={() => go(view.id ? { kind: 'page', id: view.id } : { kind: 'grid' })}
        onSaved={(id) => {
          setQuery('')
          showToast('Smoothie gespeichert')
          go({ kind: 'page', id })
        }}
        onDeleted={() => {
          showToast('Smoothie gelöscht')
          go({ kind: 'grid' })
        }}
      />
    )
  }

  const sheet = shop && (
    <ShopSheet
      smoothie={shop}
      onClose={() => setShop(null)}
      onDone={(m) => {
        setShop(null)
        showToast(m)
      }}
    />
  )

  if (view.kind === 'page' && shown.some((s) => s.id === view.id)) {
    return (
      <>
        <Pager list={shown} startId={view.id} onBack={() => go({ kind: 'grid' })} onEdit={(id) => go({ kind: 'edit', id })} onShop={setShop} />
        {sheet}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <PageHeader title="Smoothies" onBack={onBack} />
        </div>
        <button type="button" className="hb-icon-btn" aria-label="Smoothie eintragen" onClick={() => go({ kind: 'edit' })}>
          <Icon icon={Plus} size={22} />
        </button>
      </div>
      {items.length > 0 && (
        <label className="hb-search">
          <Icon icon={Search} size={20} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name oder Zutat, z. B. Banane"
            aria-label="Smoothie oder Zutat suchen"
            enterKeyHint="search"
            type="search"
          />
        </label>
      )}
      {status === 'loading' && <p className="text-body text-ink-muted">Smoothies laden …</p>}
      {status === 'error' && (
        <p role="alert" className="rounded-md bg-urgent-soft px-4 py-3 text-label text-urgent">
          Smoothies gerade nicht erreichbar. Prüf die Verbindung und öffne sie noch mal.
        </p>
      )}
      {status === 'ready' && !shown.length && (
        <p className="text-body text-ink-muted">{items.length ? 'Nichts gefunden.' : 'Noch keine Smoothies. Trag oben mit dem Plus den ersten ein.'}</p>
      )}
      <div className="hb-smoothie-grid">
        {shown.map((s) => (
          <button key={s.id} type="button" className={`hb-smoothie-card hb-smoothie-${s.color}`} onClick={() => go({ kind: 'page', id: s.id })}>
            <SmoothieImage smoothie={s} />
            <span className="hb-smoothie-name">{s.title}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Foto oder, wenn keins da ist, ein gezeichnetes Glas in der Farbe des Smoothies */
function SmoothieImage({ smoothie, large }: { smoothie: Smoothie; large?: boolean }) {
  const url = useImageUrl(large ? smoothie.image_path : smoothie.thumb_path)
  return <span className="hb-smoothie-img">{url ? <img src={url} alt="" draggable={false} /> : !smoothie.image_path && <GlassArt />}</span>
}

function GlassArt() {
  return (
    <svg viewBox="0 0 120 80" className="hb-smoothie-art" aria-hidden="true">
      <path className="is-straw" d="M66 34 76 6l10-3" />
      <path className="is-drink" d="M42.6 26h34.8l-3.6 42a4 4 0 0 1-4 3.6H50.2a4 4 0 0 1-4-3.6Z" />
      <ellipse className="is-foam" cx="60" cy="26" rx="17.4" ry="3.6" />
      <path className="is-glass" d="M41 16h38l-4.6 53a5 5 0 0 1-5 4.6H50.6a5 5 0 0 1-5-4.6Z" />
      <circle className="is-foam" cx="53" cy="44" r="2.4" />
      <circle className="is-foam" cx="64" cy="54" r="1.8" />
      <circle className="is-foam" cx="57" cy="61" r="1.4" />
    </svg>
  )
}

/** Durchblättern: jede Seite ein ganzes Rezept, seitlich wischen oder Pfeile */
function Pager({
  list,
  startId,
  onBack,
  onEdit,
  onShop,
}: {
  list: Smoothie[]
  startId: string
  onBack: () => void
  onEdit: (id: string) => void
  onShop: (s: Smoothie) => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      list.findIndex((s) => s.id === startId),
    ),
  )
  const first = useRef(index)
  // beim Öffnen direkt auf der angetippten Seite stehen
  useEffect(() => {
    const el = track.current
    if (el) el.scrollTo({ left: first.current * el.clientWidth, behavior: 'instant' })
  }, [])
  const at = Math.min(index, list.length - 1)
  const turn = (d: number) => {
    const el = track.current
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el?.scrollTo({ left: (at + d) * el.clientWidth, behavior: calm ? 'instant' : 'smooth' })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <PageHeader title="Smoothies" onBack={onBack} />
        </div>
        <button type="button" className="hb-icon-btn" aria-label={`${list[at].title} bearbeiten`} onClick={() => onEdit(list[at].id)}>
          <Icon icon={Pencil} size={20} />
        </button>
      </div>
      <div
        ref={track}
        className="hb-smoothie-track"
        onScroll={(e) => {
          const el = e.currentTarget
          const i = Math.round(el.scrollLeft / el.clientWidth)
          if (i !== index) setIndex(i)
        }}
      >
        {list.map((s, i) => (
          <article key={s.id} className={`hb-smoothie-page hb-smoothie-${s.color}`} aria-label={s.title} inert={i !== at}>
            {/* nur Nachbarn laden ihr großes Bild */}
            <SmoothieImage smoothie={s} large={Math.abs(i - at) <= 1} />
            <div className="hb-smoothie-body">
              <h3 className="hb-smoothie-title">{s.title}</h3>
              <ul className="hb-smoothie-ings">
                {s.ingredients.map((line, k) => {
                  const { qty, name } = splitLine(line)
                  return (
                    <li key={k}>
                      <b>{qty}</b>
                      <span>{name}</span>
                    </li>
                  )
                })}
              </ul>
              {s.ingredients.length > 0 && (
                <Button className="hb-smoothie-shop" icon={<Icon icon={ShoppingCart} size={20} />} onClick={() => onShop(s)}>
                  Auf die Einkaufsliste
                </Button>
              )}
              {s.steps.length > 0 && (
                <ol className="hb-smoothie-steps">
                  {s.steps.map((t, k) => (
                    <li key={k}>{t}</li>
                  ))}
                </ol>
              )}
              {s.tip && (
                <p className="hb-smoothie-tip">
                  <Icon icon={Lightbulb} size={18} />
                  <span>{s.tip}</span>
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
      {list.length > 1 && (
        <div className="flex items-center justify-center gap-4">
          <button type="button" className="hb-icon-btn" aria-label="Voriger Smoothie" disabled={at === 0} onClick={() => turn(-1)}>
            <Icon icon={ChevronLeft} size={22} />
          </button>
          <span className="text-label text-ink-muted tabular-nums">
            {at + 1} von {list.length}
          </span>
          <button type="button" className="hb-icon-btn" aria-label="Nächster Smoothie" disabled={at === list.length - 1} onClick={() => turn(1)}>
            <Icon icon={ChevronRight} size={22} />
          </button>
        </div>
      )}
    </div>
  )
}

/** Zutaten ohne Mengen auf Bring!; was schon draufsteht, meist da ist oder freiwillig ist, ist nicht vorausgewählt */
function ShopSheet({ smoothie, onClose, onDone }: { smoothie: Smoothie; onClose: () => void; onDone: (m: string) => void }) {
  const { items: live, addMany } = useBring()
  // Stand beim Abschicken festhalten, sonst stünde beim Eintragen kurz alles als „schon auf der Liste“ da
  const [sent, setSent] = useState<typeof live>(null)
  const items = sent ?? live
  const rows = shopRows(smoothie.ingredients).map((r) => ({
    ...r,
    onList: (items ?? []).some((b) => b.name.toLowerCase() === r.name.toLowerCase() || sameFood(b, r.name)),
  }))
  const [changed, setChanged] = useState<Map<string, boolean>>(new Map())
  const isOn = (r: (typeof rows)[number]) => !r.onList && (changed.get(r.name) ?? (!r.usual && !r.optional))
  const picked = rows.filter(isOn)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function send() {
    setBusy(true)
    setSent(items)
    setFailed(false)
    const ok = await addMany(picked.map((r) => ({ name: r.name, specification: r.spec })))
    setBusy(false)
    if (!ok) {
      setSent(null)
      return setFailed(true)
    }
    onDone(`${picked.length} ${picked.length === 1 ? 'Zutat' : 'Zutaten'} auf der Einkaufsliste`)
  }

  return (
    <Sheet title="Was fehlt dir?" onClose={onClose}>
      <ul className="flex flex-col gap-1">
        {rows.map((r) => {
          const on = isOn(r)
          const hint = r.onList ? 'Steht schon auf der Liste' : r.usual ? 'Meist da' : r.optional ? 'Nur wenn du magst' : ''
          return (
            <li key={r.name}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={r.onList}
                className={`hb-pick ${on ? 'is-on' : ''}`}
                onClick={() => setChanged(new Map(changed).set(r.name, !on))}
              >
                <span className="hb-pick-box">{on && <Icon icon={Check} size={16} />}</span>
                <span className="flex min-w-0 flex-1 flex-col text-left">
                  <span className={`text-body ${r.onList ? 'text-ink-muted' : 'text-ink'}`}>{r.spec ? `${r.name} (${r.spec})` : r.name}</span>
                  {hint && <span className="text-caption text-ink-muted">{hint}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {failed && (
        <p role="alert" className="rounded-md bg-urgent-soft px-4 py-3 text-label text-urgent">
          Bring! gerade nicht erreichbar. Probier es gleich noch mal.
        </p>
      )}
      <Button variant="primary" size="lg" disabled={busy || items === null || !picked.length} icon={<Icon icon={ShoppingCart} size={22} />} onClick={send}>
        {busy ? 'Wird eingetragen …' : items === null ? 'Liste lädt …' : picked.length ? `${picked.length} auf die Einkaufsliste` : 'Nichts ausgewählt'}
      </Button>
    </Sheet>
  )
}
