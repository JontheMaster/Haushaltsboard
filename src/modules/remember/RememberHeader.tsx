import { BellRing, Check, Refrigerator, Repeat, Undo2 } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { Icon } from '../../components/Icon'
import { Sheet } from '../../components/Sheet'
import { useDevice } from '../../lib/device'
import { useMembers } from '../../lib/members'
import { useLongPress } from '../../lib/useLongPress'
import { iconOf } from '../nfc/nfcStore'
import { useEnabledModules } from '../useModules'
import { BoughtCard } from './BoughtCard'
import { FreshList } from './FreshList'
import { freshIcon } from './foodIcon'
import { freshText } from './logic'
import { logHabit, snoozeFresh, undoHabit, useDueNow, useRemember, type Habit } from './rememberStore'

const UNDO_MS = 5000

/**
 * Karten in der Wand-Kopfzeile bzw. oben am Handy:
 * - nach dem Einkauf: was in Bring! abgehakt wurde und wo Tage laufen (`BoughtCard`)
 * - was bald weg muss (eine Karte für alles, antippen = Liste mit „Aufgegessen“)
 * - „Mal wieder“: eine Gewohnheit nach der anderen, antippen = gemacht (5 s Rückgängig)
 * - an der Wand beides zugleich: eine gemeinsame Karte (sonst wird die Kopfzeile mit Musik und Timer zu voll), antippen = beide Listen
 * - an der Wand, wenn sonst nichts oben steht: leise, was gerade da oder offen ist
 * Lebensmittel-Karten lange drücken = einen Tag ausblenden, überall (5 s Rückgängig)
 */
export function RememberHeader({ variant }: { variant: 'wall' | 'phone' }) {
  const wall = variant === 'wall'
  const { fresh: items } = useRemember()
  const { today, all, fresh, habits } = useDueNow(wall)
  const { me, byId } = useMembers()
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState<Habit | null>(null)
  const { showToast } = useDevice()

  // lange drücken: alles, was gerade läuft, meldet sich einen Tag nicht mehr (Wunsch Jonathan 30.12.2026)
  const press = useLongPress(async () => {
    const ids = items.map((f) => f.id)
    if (!(await snoozeFresh(ids, true))) return showToast?.('Ausblenden hat nicht geklappt.')
    showToast?.('Für einen Tag ausgeblendet', { label: 'Rückgängig', run: () => snoozeFresh(ids, false) })
  })
  const openList = () => {
    if (!press.fired.current) setOpen(true)
  }

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(null), UNDO_MS)
    return () => clearTimeout(t)
  }, [done])

  const habit = done ?? habits[0]
  const who = habit?.member && wall ? byId.get(habit.member)?.name : null
  const both = wall && !done && fresh.length > 0 && habits.length > 0
  const markDone = async (h: Habit) => {
    const ok = await logHabit(h.id, me.is_board ? h.member : me.id)
    if (ok) setDone(h)
  }

  return (
    <>
      <BoughtCard />

      {both && (
        <button
          type="button"
          className="hb-meal-card hb-fresh-card hb-slot-item"
          data-kind="meal"
          onPointerDown={press.onPointerDown}
          onContextMenu={(e) => e.preventDefault()}
          onClick={openList}
        >
          <span className="hb-recipe-img hb-meal-card-img hb-remember-img">
            <Icon icon={BellRing} size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="hb-meal-card-when">Nicht vergessen</span>
            <span className="hb-meal-card-title">{[...fresh, ...habits].map((x) => x.label).join(', ')}</span>
          </span>
        </button>
      )}

      {!both && !(wall && done) && fresh.length > 0 && (
        <button
          type="button"
          className="hb-meal-card hb-fresh-card hb-slot-item"
          data-kind="meal"
          onPointerDown={press.onPointerDown}
          onContextMenu={(e) => e.preventDefault()}
          onClick={openList}
        >
          <span className="hb-recipe-img hb-meal-card-img hb-remember-img">
            <Icon icon={iconOf(freshIcon(fresh[0]))} size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="hb-meal-card-when">{fresh.length === 1 ? `Muss weg, ${freshText(fresh[0].expires_on, today)}` : 'Muss bald weg'}</span>
            <span className="hb-meal-card-title">{fresh.map((f) => f.label).join(', ')}</span>
          </span>
        </button>
      )}

      {!both && habit && (
        <button
          key={`${habit.id}-${done ? 'done' : 'due'}`}
          type="button"
          className={`hb-meal-card hb-habit-card hb-slot-item ${done ? 'is-done' : ''}`}
          data-kind="meal"
          aria-label={done ? `${habit.label} gemacht, antippen macht es rückgängig` : `Mal wieder ${habit.label}, antippen heißt gemacht`}
          onClick={async () => {
            if (done) {
              setDone(null)
              await undoHabit(done.id)
            } else await markDone(habit)
          }}
        >
          <span className="hb-recipe-img hb-meal-card-img hb-remember-img">
            <Icon icon={done ? Check : iconOf(habit.icon)} size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="hb-meal-card-when">{done ? 'Gemacht' : `Mal wieder${who ? ` · ${who}` : ''}`}</span>
            <span className="hb-meal-card-title">{habit.label}</span>
          </span>
          <span className="hb-meal-card-go">
            <Icon icon={done ? Undo2 : Check} size={18} />
            {done ? 'Rückgängig' : 'Gemacht'}
          </span>
        </button>
      )}

      {wall && all.length > 0 && !fresh.length && (
        <button
          type="button"
          className="hb-meal-card hb-fresh-quiet hb-slot-item"
          data-kind="low"
          onPointerDown={press.onPointerDown}
          onContextMenu={(e) => e.preventDefault()}
          onClick={openList}
        >
          <span className="hb-recipe-img hb-meal-card-img hb-remember-img">
            <Icon icon={Refrigerator} size={24} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="hb-meal-card-when">Noch da</span>
            <span className="hb-meal-card-title">{all.map((f) => (f.state === 'offen' ? `${f.label} (offen)` : f.label)).join(', ')}</span>
          </span>
        </button>
      )}

      {open && (
        <Sheet title={habits.length && wall ? 'Nicht vergessen' : 'Noch da'} onClose={() => setOpen(false)}>
          {wall && habits.length > 0 && (
            <ul className="hb-fresh-list">
              {habits.map((h) => (
                <li key={h.id}>
                  <span className="hb-remember-dot">
                    <Icon icon={iconOf(h.icon)} size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b>{h.label}</b>
                    <span className="hb-fresh-sub">Mal wieder{h.member && byId.get(h.member) ? ` · ${byId.get(h.member)!.name}` : ''}</span>
                  </span>
                  <button type="button" className="hb-remember-btn" onClick={() => markDone(h)}>
                    <Icon icon={Check} size={18} />
                    Gemacht
                  </button>
                </li>
              ))}
            </ul>
          )}
          <FreshList />
        </Sheet>
      )}
    </>
  )
}

/** Karte im Morgen-Briefing: was weg muss und was mal wieder dran ist (nur anzeigen, Antippen schließt das Briefing) */
export function BriefingRememberCard({ style }: { style?: CSSProperties }) {
  const on = useEnabledModules()?.has('nichtvergessen') ?? false
  const { today, fresh, habits } = useDueNow(true)
  const { byId } = useMembers()
  if (!on || (!fresh.length && !habits.length)) return null
  return (
    <div className="hb-brief-card is-remember" style={style}>
      <span className="hb-brief-badge">
        <Icon icon={fresh.length ? BellRing : Repeat} size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <h2>Nicht vergessen</h2>
        <ul>
          {habits.slice(0, 2).map((h) => (
            <li key={h.id} className="truncate">
              Mal wieder {h.label}
              {h.member && byId.get(h.member) ? ` · ${byId.get(h.member)!.name}` : ''}
            </li>
          ))}
          {fresh.slice(0, 3).map((f) => (
            <li key={f.id} className="truncate">
              {f.label}, {freshText(f.expires_on, today)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
