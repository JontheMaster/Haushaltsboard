import { ChevronDown, ExternalLink, Plus, Save, Sofa, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Choice } from '../../components/Choice'
import { EmptyFigure } from '../../components/EmptyFigure'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { TaskItem } from '../../components/TaskItem'
import { Tile } from '../../components/Tile'
import { Toast } from '../../components/Toast'
import { useMembers } from '../../lib/members'
import { parseLink, parsePrice, price, PRIORITIES, sumOf, type Priority } from './logic'
import { addPurchase, deletePurchase, restorePurchase, setBought, updatePurchase, usePurchases, type Purchase } from './purchaseStore'

const UNDO_MS = 5000

type Message = { id: number; message: string; action?: { label: string; run: () => void } }

/** Handy, Reiter „Einkauf“ → „Anschaffungen“: gemeinsame Liste nach Wichtigkeit, Gekauftes eingeklappt darunter */
export function PurchaseList() {
  const { items, status } = usePurchases()
  const { me, byId } = useMembers()
  const [sheet, setSheet] = useState<{ item?: Purchase } | null>(null)
  const [showBought, setShowBought] = useState(false)
  const [toast, setToast] = useState<Message | null>(null)
  const hideToast = useCallback(() => setToast(null), [])
  const say = (message: string, action?: Message['action']) => setToast({ id: Date.now(), message, action })

  // Gerade Abgehaktes bleibt 5 s mit „Rückgängig“ an seinem Platz, dann wandert es zu „Gekauft“
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const timers = useRef(new Map<string, number>())
  useEffect(() => {
    const running = timers.current
    return () => running.forEach((t) => clearTimeout(t))
  }, [])
  const endFresh = (id: string) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setFresh((s) => new Set([...s].filter((x) => x !== id)))
  }

  async function toggle(item: Purchase, done: boolean) {
    endFresh(item.id)
    if (done) {
      setFresh((s) => new Set(s).add(item.id))
      timers.current.set(
        item.id,
        window.setTimeout(() => endFresh(item.id), UNDO_MS),
      )
    }
    if (!(await setBought(item, done ? me.id : null))) {
      endFresh(item.id)
      say('Hat nicht geklappt. Prüf die Verbindung.')
    }
  }

  async function remove(item: Purchase) {
    setSheet(null)
    if (!(await deletePurchase(item.id))) return say('Löschen hat nicht geklappt.')
    say(`„${item.name}“ gelöscht`, {
      label: 'Rückgängig',
      run: async () => {
        setToast(null)
        if (!(await restorePurchase(item))) say('Wiederherstellen hat nicht geklappt.')
      },
    })
  }

  const open = items.filter((i) => !i.bought_at || fresh.has(i.id))
  const bought = items.filter((i) => i.bought_at && !fresh.has(i.id)).sort((a, b) => b.bought_at!.localeCompare(a.bought_at!))
  const soon = sumOf(items.filter((i) => !i.bought_at && i.priority === 'bald'))
  const nameOf = (id: string | null) => (id ? byId.get(id)?.name : undefined)

  const row = (i: Purchase) => {
    const who = i.bought_at ? nameOf(i.bought_by) : nameOf(i.created_by)
    const day = i.bought_at && new Date(i.bought_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Berlin' })
    const sub = i.bought_at ? [who && `gekauft von ${who}`, day] : [who && `von ${who}`, i.note]
    return (
      <li key={i.id} className="hb-buy-row">
        <TaskItem
          label={i.name}
          detail={i.price !== null ? price(i.price) : undefined}
          done={!!i.bought_at}
          showUndo={fresh.has(i.id)}
          onToggle={(d) => toggle(i, d)}
          onOpen={() => setSheet({ item: i })}
          sub={sub.filter(Boolean).join(' · ')}
        />
        {i.url && !fresh.has(i.id) && (
          <a className="hb-icon-btn" href={i.url} target="_blank" rel="noopener noreferrer" aria-label={`Link zu ${i.name} öffnen`}>
            <Icon icon={ExternalLink} size={18} />
          </a>
        )}
      </li>
    )
  }

  return (
    <>
      <Tile title="Anschaffungen" icon={Sofa}>
        <div className="flex flex-col gap-4">
          <Button variant="primary" icon={<Icon icon={Plus} size={20} />} onClick={() => setSheet({})}>
            Anschaffung eintragen
          </Button>
          {soon.total > 0 && (
            <p className="hb-buy-sum">
              <span>Bald zusammen</span>
              <b>{price(soon.total)}</b>
              {soon.missing > 0 && <small>{soon.missing} ohne Preis</small>}
            </p>
          )}
          {status === 'loading' && <p className="text-body text-ink-muted">Liste lädt …</p>}
          {status === 'error' && (
            <p role="status" className="rounded-md bg-urgent-soft px-3 py-2 text-label text-urgent">
              Die Liste lädt gerade nicht. Prüf die Verbindung und öffne sie noch mal.
            </p>
          )}
          {status === 'ready' && !open.length && (
            <EmptyFigure>
              <p className="text-body text-ink-muted">Noch nichts geplant. Trag ein, was ihr euch irgendwann kaufen wollt.</p>
            </EmptyFigure>
          )}
          {PRIORITIES.map((p) => {
            const list = open.filter((i) => i.priority === p.id)
            return (
              list.length > 0 && (
                <section key={p.id}>
                  <h3 className="hb-buy-head">{p.label}</h3>
                  <ul>{list.map(row)}</ul>
                </section>
              )
            )
          })}
          {bought.length > 0 && (
            <section>
              <button type="button" className="hb-buy-more" aria-expanded={showBought} onClick={() => setShowBought((v) => !v)}>
                Gekauft ({bought.length})
                <Icon icon={ChevronDown} size={18} />
              </button>
              {showBought && <ul>{bought.map(row)}</ul>}
            </section>
          )}
        </div>
      </Tile>
      {sheet && <PurchaseSheet item={sheet.item} onClose={() => setSheet(null)} onDelete={remove} onSaved={(m) => say(m)} />}
      {toast && <Toast key={toast.id} message={toast.message} action={toast.action} onDone={hideToast} />}
    </>
  )
}

function PurchaseSheet({
  item,
  onClose,
  onDelete,
  onSaved,
}: {
  item?: Purchase
  onClose: () => void
  onDelete: (item: Purchase) => void
  onSaved: (message: string) => void
}) {
  const { me } = useMembers()
  const [name, setName] = useState(item?.name ?? '')
  const [priority, setPriority] = useState<Priority>(item?.priority ?? 'irgendwann')
  const [cost, setCost] = useState(item?.price != null ? price(item.price).replace(' €', '') : '')
  const [url, setUrl] = useState(item?.url ?? '')
  const [note, setNote] = useState(item?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!name.trim()) return setError('Schreib dazu, was es ist.')
    const amount = parsePrice(cost)
    if (amount === undefined) return setError('Den Preis kann ich nicht lesen. Schreib ihn z. B. so: 1.299 oder 49,90.')
    const link = parseLink(url)
    if (link === undefined) return setError('Der Link stimmt nicht. Kopier die ganze Adresse aus dem Browser.')
    setBusy(true)
    const input = { name: name.trim(), price: amount, url: link, note: note.trim() || null, priority }
    const ok = item ? await updatePurchase(item.id, input) : await addPurchase(input, me.id)
    setBusy(false)
    if (!ok) return setError('Speichern hat nicht geklappt. Prüf die Verbindung und probier es noch mal.')
    onSaved(`„${input.name}“ ${item ? 'gespeichert' : 'eingetragen'}`)
    onClose()
  }

  return (
    <Sheet title={item ? 'Anschaffung bearbeiten' : 'Neue Anschaffung'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="text-label text-ink">Was</span>
          <input
            autoFocus={!item}
            className="hb-input"
            value={name}
            maxLength={120}
            placeholder="z. B. Neues Sofa"
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <Choice<Priority>
          label="Wie wichtig"
          options={PRIORITIES.map((p) => ({ value: p.id, label: p.label }))}
          isSelected={(v) => v === priority}
          onSelect={setPriority}
        />
        <label className="flex flex-col gap-2">
          <span className="text-label text-ink">Preis in € (optional)</span>
          <input className="hb-input" value={cost} inputMode="decimal" maxLength={20} placeholder="z. B. 899" onChange={(e) => setCost(e.target.value)} />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-label text-ink">Link (optional)</span>
          <input
            className="hb-input"
            value={url}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="Adresse aus dem Shop einfügen"
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-label text-ink">Notiz (optional)</span>
          <input className="hb-input" value={note} maxLength={500} placeholder="z. B. in Grün, höchstens 2 m breit" onChange={(e) => setNote(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="rounded-md bg-urgent-soft px-4 py-3 text-label text-urgent">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2">
          <Button type="submit" variant="primary" size="lg" disabled={busy} icon={<Icon icon={item ? Save : Plus} size={22} />}>
            {item ? 'Speichern' : 'Eintragen'}
          </Button>
          {item && (
            <Button variant="ghost" disabled={busy} className="hb-btn-danger" icon={<Icon icon={Trash2} size={18} />} onClick={() => onDelete(item)}>
              Löschen
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  )
}
