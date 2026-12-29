import { CalendarPlus, Check, Minus, Plus, ShoppingBag, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { addDays, useToday } from '../../lib/time'
import { iconOf } from '../nfc/nfcStore'
import { freshIcon } from './foodIcon'
import { markSeen, setBoughtDays, useBought, type BoughtRow } from './boughtStore'
import { daysBetween, freshText, packDate, runningText, showBought } from './logic'
import type { FreshItem } from './rememberStore'
import { shelfLife, suggestWarnDays } from './shelfLife'

/** Vorschlag, wenn kein Richtwert bekannt ist */
const DEFAULT_DAYS = 7

/**
 * Nach dem Einkauf oben an Wand und Handy (Wunsch Jonathan 27.12.2026): bleibt stehen, bis jemand „Passt so“ tippt, höchstens
 * bis zum Ende des nächsten Tages. Antippen zeigt alles Eingekaufte und wo Tage laufen, zum Abgleichen zuhause.
 */
export function BoughtCard() {
  const rows = useBought()
  const today = useToday()
  const [open, setOpen] = useState(false)
  const running = runningText(rows, today)
  return (
    <>
      {showBought(rows) && (
        <button type="button" className="hb-meal-card hb-bought-card hb-slot-item" data-kind="meal" onClick={() => setOpen(true)}>
          <span className="hb-recipe-img hb-meal-card-img hb-remember-img">
            <Icon icon={ShoppingBag} size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="hb-meal-card-when">
              Eingekauft · {rows.length} {rows.length === 1 ? 'Sache' : 'Sachen'}
            </span>
            <span className="hb-meal-card-title">{running || 'Noch keine Tage gestartet'}</span>
          </span>
          <span className="hb-meal-card-go">
            <Icon icon={Check} size={18} />
            <span className="hb-bought-go">Abgleichen</span>
          </span>
        </button>
      )}
      {open && <BoughtSheet rows={rows} today={today} onClose={() => setOpen(false)} />}
    </>
  )
}

function BoughtSheet({ rows, today, onClose }: { rows: BoughtRow[]; today: string; onClose: () => void }) {
  const [failed, setFailed] = useState(false)
  const running = rows.filter((r): r is BoughtRow & { fresh: FreshItem } => !!r.fresh)
  const rest = rows.filter((r) => !r.fresh)
  const change = async (id: string, name: string, days: number | null, warn?: number) => {
    const ok = await setBoughtDays(id, name, days, warn)
    setFailed(!ok)
    return ok
  }

  async function confirmAll() {
    const ok = await markSeen(rows.map((r) => r.id))
    setFailed(!ok)
    if (ok) onClose()
  }

  return (
    <Sheet title="Eingekauft" onClose={onClose}>
      {running.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-label text-ink-muted">Hier laufen Tage</h3>
          <ul className="hb-fresh-list">
            {running.map((r) => (
              <RunningRow key={r.id} row={r} today={today} onDays={(d) => change(r.id, r.name, d)} />
            ))}
          </ul>
        </section>
      )}
      {rest.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-label text-ink-muted">Ohne Tage</h3>
          <ul className="hb-fresh-list">
            {rest.map((r) => {
              const days = shelfLife(r.name, 'da')?.days ?? DEFAULT_DAYS
              return (
                <li key={r.id}>
                  <Name row={r} />
                  <button
                    type="button"
                    className="hb-remember-btn"
                    aria-label={`${r.name}: ${days} Tage starten`}
                    onClick={() => change(r.id, r.name, days, suggestWarnDays(days))}
                  >
                    <Icon icon={CalendarPlus} size={18} />
                    Tage starten
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {!rows.length && <p className="text-body text-ink-muted">Alles abgeglichen.</p>}
      {failed && (
        <p role="alert" className="text-label text-urgent">
          Hat nicht geklappt, bitte nochmal versuchen.
        </p>
      )}
      {rows.length > 0 && (
        <Button variant="primary" className="justify-center" icon={<Icon icon={Check} size={20} />} onClick={confirmAll}>
          Passt so
        </Button>
      )}
    </Sheet>
  )
}

function Name({ row, sub }: { row: BoughtRow; sub?: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <b>{row.name}</b>
      {(sub || row.specification) && <span className="hb-fresh-sub">{[row.specification, sub].filter(Boolean).join(' · ')}</span>}
    </span>
  )
}

/** Ablaufdatum mit − und + ändern, bis es zur Packung passt (Wunsch Jonathan 29.12.2026: nicht rechnen müssen; sofort sichtbar, gespeichert im Hintergrund); X = keine Tage */
function RunningRow({ row, today, onDays }: { row: BoughtRow & { fresh: FreshItem }; today: string; onDays: (days: number | null) => Promise<boolean> }) {
  const saved = daysBetween(row.fresh.started_on, row.fresh.expires_on)
  // eigener Zwischenwert, bis er gespeichert ist (bei schnellem Tippen kommen ältere Stände vom Server dazwischen)
  const [draft, setDraft] = useState<number | null>(null)
  const days = draft ?? saved
  const until = addDays(row.fresh.started_on, days)
  const step = async (next: number) => {
    setDraft(next)
    if (!(await onDays(next))) setDraft(null)
  }
  return (
    <li className="hb-bought-row">
      <span className="hb-remember-dot">
        <Icon icon={iconOf(freshIcon(row.fresh))} size={20} />
      </span>
      <Name row={row} sub={freshText(until, today)} />
      <span className="hb-bought-edit">
        <span className="hb-stepper" role="group" aria-label={`${row.name}: haltbar bis`}>
          <button type="button" className="hb-icon-btn" aria-label="Ein Tag weniger" disabled={days <= 1} onClick={() => step(days - 1)}>
            <Icon icon={Minus} size={18} />
          </button>
          <span className="hb-stepper-value" aria-live="polite">
            bis {packDate(until)}
          </span>
          <button type="button" className="hb-icon-btn" aria-label="Ein Tag mehr" disabled={days >= 365} onClick={() => step(days + 1)}>
            <Icon icon={Plus} size={18} />
          </button>
        </span>
        <button type="button" className="hb-icon-btn" aria-label={`${row.name}: keine Tage`} onClick={() => onDays(null)}>
          <Icon icon={X} size={18} />
        </button>
      </span>
    </li>
  )
}
