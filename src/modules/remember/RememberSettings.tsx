import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/Button'
import { Choice } from '../../components/Choice'
import { Icon } from '../../components/Icon'
import { PageHeader } from '../../components/PageHeader'
import { Sheet } from '../../components/Sheet'
import { Toggle } from '../../components/Toggle'
import { useMembers } from '../../lib/members'
import { currentSubscription, enablePush, isInstalled, isIOS, pushSupported } from '../../lib/push'
import { useToday } from '../../lib/time'
import { iconOf, setBringStart, useNfcActions } from '../nfc/nfcStore'
import { setModuleConfig, useModuleConfig } from '../useModules'
import { FreshList } from './FreshList'
import { lastText, RHYTHMS, rhythmLabel } from './logic'
import { deleteHabit, saveHabit, useRemember, type Habit } from './rememberStore'

const DEFAULTS: { push: string[] } = { push: [] }
const INPUT = 'h-7 w-full rounded-md border border-line bg-surface-sunken px-4 text-body text-ink placeholder:text-ink-muted focus-visible:focus-ring'
const HABIT_ICONS = ['CupSoda', 'Apple', 'Banana', 'Salad', 'Soup', 'Sandwich', 'Coffee', 'Utensils', 'Dumbbell', 'Bath', 'Flower2', 'Sparkles']

/** Alle Funktionen → Nicht vergessen: was gerade da ist, Gewohnheiten anlegen, Mitteilung pro Person */
export function RememberSettings({ onBack }: { onBack: () => void }) {
  const { habits } = useRemember()
  const { me, byId } = useMembers()
  const today = useToday()
  const [edit, setEdit] = useState<Habit | 'new' | null>(null)
  const { push } = useModuleConfig('nichtvergessen', DEFAULTS)
  const [pending, setPending] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const on = pending ?? push.includes(me.id)

  async function togglePush(next: boolean) {
    setError(null)
    setPending(next)
    let problem: string | null = null
    if (next && !(await currentSubscription())) {
      // Handy noch nicht für Mitteilungen angemeldet: jetzt anmelden (wie bei den Erinnerungen)
      if (isIOS() && !isInstalled()) problem = 'Am iPhone gehen Mitteilungen nur in der installierten App (Teilen → „Zum Home-Bildschirm“).'
      else problem = pushSupported() ? await enablePush(me.id) : 'Dieser Browser kann keine Mitteilungen.'
    }
    if (!problem) {
      const ok = await setModuleConfig('nichtvergessen', { push: next ? [...new Set([...push, me.id])] : push.filter((id) => id !== me.id) })
      if (!ok) problem = 'Speichern hat nicht geklappt.'
    }
    setPending(null)
    setError(problem)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Nicht vergessen" onBack={onBack} />

      <section className="hb-tile hb-tile-static gap-3 p-4">
        <h3 className="font-display text-[18px] font-semibold text-ink">Noch da</h3>
        <FreshList />
        <p className="text-label text-ink-muted">Einträge starten beim Abhaken in Bring! oder über einen NFC-Sticker.</p>
      </section>

      <BringStart />

      <section className="hb-tile hb-tile-static gap-3 p-4">
        <h3 className="font-display text-[18px] font-semibold text-ink">Mal wieder</h3>
        {habits.length > 0 ? (
          <ul className="hb-fresh-list">
            {habits.map((h) => (
              <li key={h.id}>
                <button type="button" className="hb-habit-row" onClick={() => setEdit(h)}>
                  <span className="hb-remember-dot">
                    <Icon icon={iconOf(h.icon)} size={20} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b>{h.label}</b>
                    <span className="hb-fresh-sub">
                      {rhythmLabel(h.every_days)} · {h.member ? (byId.get(h.member)?.name ?? '') : 'Beide'} · zuletzt {lastText(h.last, today)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-ink-muted">
            Etwas, das du gern öfter machen würdest, z. B. Smoothie. Ist es wieder dran, steht es im Morgen-Briefing und oben auf dem Board.
          </p>
        )}
        <Button icon={<Icon icon={Plus} size={20} />} onClick={() => setEdit('new')}>
          Eintrag anlegen
        </Button>
      </section>

      {!me.is_board && (
        <section className="hb-tile hb-tile-static gap-3 p-4">
          <h3 className="font-display text-[18px] font-semibold text-ink">Mitteilung</h3>
          <Toggle label="Wenn etwas bald weg muss" checked={on} onChange={togglePush} />
          <p className="text-label text-ink-muted">Einmal pro Sache, morgens um 9 Uhr. Gilt nur für dich ({me.name}).</p>
          {error && <p className="rounded-md bg-urgent-soft px-3 py-2 text-label text-urgent">{error}</p>}
        </section>
      )}

      {edit && <HabitSheet habit={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

/** Lebensmittel, deren Haltbarkeit beim Abhaken in Bring! losläuft (Tags „Ist da oder offen“, ein Sticker ist nicht nötig) */
function BringStart() {
  const { actions, reload } = useNfcActions()
  const [failed, setFailed] = useState(false)
  const foods = (actions ?? []).filter((a) => a.type === 'fresh' && a.enabled && a.params?.state !== 'offen')
  return (
    <section className="hb-tile hb-tile-static gap-3 p-4">
      <h3 className="font-display text-[18px] font-semibold text-ink">Beim Einkaufen starten</h3>
      <p className="text-body text-ink-muted">Hakt ihr es in Bring! ab, laufen die Tage von selbst los.</p>
      {foods.map((a) => (
        <Toggle
          key={a.id}
          label={`${String(a.params?.title || a.label)}, hält ${Number(a.params?.days) || 0} Tage`}
          checked={a.params?.bring === true}
          onChange={async (on) => {
            setFailed(!(await setBringStart(a, on)))
            reload()
          }}
        />
      ))}
      {failed && <p className="text-label text-urgent">Hat nicht geklappt, bitte nochmal versuchen.</p>}
      <p className="text-label text-ink-muted">
        Mehr Lebensmittel und die Tage: Alle Funktionen → NFC-Tags → „Ist da oder offen“, „Wenn wir es kaufen“. Einen Sticker brauchst du dafür nicht.
      </p>
    </section>
  )
}

function HabitSheet({ habit, onClose }: { habit: Habit | null; onClose: () => void }) {
  const { me } = useMembers()
  const [label, setLabel] = useState(habit?.label ?? '')
  const [icon, setIcon] = useState(habit?.icon ?? 'CupSoda')
  const [every, setEvery] = useState(habit?.every_days ?? 3)
  // gehört der Eintrag der anderen Person, bleibt er bei ihr
  const owner = habit?.member ?? me.id
  const [shared, setShared] = useState(habit ? !habit.member : false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<boolean>) {
    setBusy(true)
    const ok = await action()
    setBusy(false)
    if (ok) onClose()
    else setError('Hat nicht geklappt, bitte nochmal versuchen.')
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!label.trim()) return setError('Gib einen Namen ein.')
    run(() => saveHabit(habit?.id ?? null, { label: label.trim(), icon, every_days: every, member: shared || me.is_board ? null : owner }))
  }

  return (
    <Sheet title={habit ? 'Eintrag ändern' : 'Mal wieder'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <label className="flex flex-col gap-2">
          <span className="text-label text-ink">Was</span>
          <input autoFocus={!habit} value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="z. B. Smoothie" className={INPUT} />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-label text-ink">Symbol</legend>
          <div className="flex flex-wrap gap-2">
            {HABIT_ICONS.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={icon === name}
                aria-label={name}
                className={`hb-nfc-pick ${icon === name ? 'is-on' : ''}`}
                onClick={() => setIcon(name)}
              >
                <Icon icon={iconOf(name)} size={20} />
              </button>
            ))}
          </div>
        </fieldset>
        <Choice<string>
          label="Wie oft"
          options={RHYTHMS.map((r) => ({ value: String(r.days), label: r.label }))}
          isSelected={(v) => v === String(every)}
          onSelect={(v) => setEvery(Number(v))}
        />
        {!me.is_board && (
          <Choice<string>
            label="Für wen"
            options={[
              { value: 'one', label: owner === me.id ? 'Für mich' : 'Wie bisher' },
              { value: 'both', label: 'Für beide' },
            ]}
            isSelected={(v) => (v === 'both') === shared}
            onSelect={(v) => setShared(v === 'both')}
          />
        )}
        {error && (
          <p role="alert" className="rounded-md bg-urgent-soft px-4 py-3 text-label text-urgent">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={busy}>
            Speichern
          </Button>
          {habit && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              icon={<Icon icon={Trash2} size={18} />}
              onClick={() => confirm(`„${habit.label}“ löschen?`) && run(() => deleteHabit(habit.id))}
            >
              Löschen
            </Button>
          )}
        </div>
      </form>
    </Sheet>
  )
}
