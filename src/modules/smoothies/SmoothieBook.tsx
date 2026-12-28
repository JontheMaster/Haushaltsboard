import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Search, ShoppingCart } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { PageHeader } from '../../components/PageHeader'
import { Sheet } from '../../components/Sheet'
import { sameFood } from '../../../supabase/functions/_shared/shelfLife'
import { useBring } from '../shopping/useBring'
import { Fruit } from './Fruit'
import { fruitsOf, matches, shopRows } from './logic'
import { SmoothieEditor } from './SmoothieEditor'
import { SmoothieImage, SmoothiePage } from './SmoothiePage'
import { setMixing, useSmoothies, type Smoothie } from './smoothieStore'

type View = { kind: 'grid' } | { kind: 'page'; id: string } | { kind: 'edit'; id?: string }

/** Ohne Berührung bleibt eine Seite an der Wand so lange offen, dann geht es normal zurück zu „Heute“ */
const MIX_MS = 15 * 60_000

/**
 * Smoothie-Bibliothek hinter dem Glas-Symbol: Übersicht mit Suche, dann zum Durchblättern je eine Seite.
 * Handy: Reiter „Essen“ neben „Rezepte“. Wand: Ansicht „Essen“ neben dem Würfel, quer (Bild links) und nur zum Lesen.
 */
export function SmoothieBook({ onBack, showToast, wall = false }: { onBack: () => void; showToast: (m: string) => void; wall?: boolean }) {
  const { items, status } = useSmoothies()
  const [view, setView] = useState<View>({ kind: 'grid' })
  const [query, setQuery] = useState('')
  const [shop, setShop] = useState<Smoothie | null>(null)
  const shown = items.filter((s) => matches(s, query))
  // zuletzt offene Seite: ihr Bild verwandelt sich beim Öffnen und Schließen von der Karte in die Seite und zurück
  const [last, setLast] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const onPage = view.kind === 'page'
  useEffect(() => {
    if (!wall || !onPage) return
    let t: ReturnType<typeof setTimeout>
    const touch = () => {
      setMixing(true)
      clearTimeout(t)
      t = setTimeout(() => setMixing(false), MIX_MS)
    }
    touch()
    addEventListener('pointerdown', touch)
    return () => {
      clearTimeout(t)
      removeEventListener('pointerdown', touch)
      setMixing(false)
    }
  }, [wall, onPage])
  const go = (v: View) => {
    setView(v)
    root.current?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }
  const morph = (v: View, id: string) => {
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLast(id)
      return go(v)
    }
    flushSync(() => setLast(id))
    document.startViewTransition(() => {
      flushSync(() => go(v))
      if (v.kind === 'grid') document.getElementById(`smoothie-${id}`)?.scrollIntoView({ block: 'nearest' })
    })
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
        <Pager
          wall={wall}
          list={shown}
          startId={view.id}
          onBack={(id) => morph({ kind: 'grid' }, id)}
          onEdit={(id) => go({ kind: 'edit', id })}
          onShop={setShop}
        />
        {sheet}
      </>
    )
  }

  return (
    <div ref={root} className={wall ? 'hb-smoothie-wall hb-scroll-quiet' : 'flex flex-col gap-4'}>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <PageHeader title="Smoothies" onBack={onBack} />
        </div>
        {!wall && (
          <button type="button" className="hb-icon-btn" aria-label="Smoothie eintragen" onClick={() => go({ kind: 'edit' })}>
            <Icon icon={Plus} size={22} />
          </button>
        )}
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
        <p className="text-body text-ink-muted">
          {items.length
            ? 'Nichts gefunden.'
            : wall
              ? 'Noch keine Smoothies. Trag sie am Handy ein.'
              : 'Noch keine Smoothies. Trag oben mit dem Plus den ersten ein.'}
        </p>
      )}
      <div className="hb-smoothie-grid">
        {shown.map((s, i) => (
          <button
            key={s.id}
            id={`smoothie-${s.id}`}
            type="button"
            className={`hb-smoothie-card hb-smoothie-${s.color}`}
            style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
            onClick={() => morph({ kind: 'page', id: s.id }, s.id)}
          >
            <SmoothieImage smoothie={s} hero={s.id === last} />
            <span className="hb-smoothie-name">
              <span className="min-w-0 flex-1">{s.title}</span>
              {s.image_path && <Fruit id={fruitsOf(s)[0]} size={42} />}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/** Durchblättern: jede Seite ein ganzes Rezept, seitlich wischen oder Pfeile */
function Pager({
  wall,
  list,
  startId,
  onBack,
  onEdit,
  onShop,
}: {
  wall: boolean
  list: Smoothie[]
  startId: string
  onBack: (id: string) => void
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
  useLayoutEffect(() => {
    const el = track.current
    if (el) el.scrollTo({ left: first.current * el.clientWidth, behavior: 'instant' })
  }, [])
  const at = Math.min(index, list.length - 1)
  const turn = (d: number) => {
    const el = track.current
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el?.scrollTo({ left: (at + d) * el.clientWidth, behavior: calm ? 'instant' : 'smooth' })
  }

  const arrows = list.length > 1 && (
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
  )

  return (
    <div className={`flex flex-col gap-3 ${wall ? 'hb-smoothie-wallpage' : ''}`}>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <PageHeader title="Smoothies" onBack={() => onBack(list[at].id)} />
        </div>
        {wall ? (
          arrows
        ) : (
          <button type="button" className="hb-icon-btn" aria-label={`${list[at].title} bearbeiten`} onClick={() => onEdit(list[at].id)}>
            <Icon icon={Pencil} size={20} />
          </button>
        )}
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
          // nur Nachbarn laden ihr großes Bild
          <SmoothiePage key={s.id} smoothie={s} current={i === at} near={Math.abs(i - at) <= 1} onShop={() => onShop(s)} />
        ))}
      </div>
      {!wall && arrows}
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
