import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { Toggle } from '../../components/Toggle'
import { setModuleConfig, setModuleEnabled, useEnabledModules } from '../useModules'
import type { FollowKey } from './logic'
import { useSport } from './sportStore'

const GROUPS: { title: string; items: { key: FollowKey; label: string }[] }[] = [
  {
    title: 'Fußball',
    items: [
      { key: 'fb-de', label: 'Deutschland (Männer)' },
      { key: 'fb-bayern', label: 'FC Bayern in der Champions League' },
      { key: 'fb-cl-de', label: 'Andere deutsche Vereine in der Champions League' },
    ],
  },
  {
    title: 'Basketball',
    items: [
      { key: 'bb-de', label: 'Deutschland (Männer)' },
      { key: 'bb-nuernberg', label: 'Nürnberg Falcons' },
      { key: 'bb-bayreuth', label: 'medikamente per klick Bayreuth' },
    ],
  },
  { title: 'Handball', items: [{ key: 'hb-de', label: 'Deutschland bei der WM (Männer)' }] },
  { title: 'Eishockey', items: [{ key: 'eh-de', label: 'Deutschland bei der WM (Männer)' }] },
  { title: 'Fußball- und Basketball-Turniere', items: [{ key: 'turnier', label: 'Bei WM und EM alle Spiele zeigen, nicht nur Deutschland' }] },
]

/** Alle Funktionen → Sport: wem ihr folgt (gilt für beide und die Wand), Dart, Quellen */
export function SportSettings({ onBack }: { onBack: () => void }) {
  const { follow } = useSport()
  const enabled = useEnabledModules()
  const [pending, setPending] = useState<string[] | null>(null)
  const [error, setError] = useState(false)
  const current = pending ?? follow

  async function toggle(key: FollowKey, on: boolean) {
    const next = on ? [...new Set([...current, key])] : current.filter((k) => k !== key)
    setPending(next)
    const ok = await setModuleConfig('sport', { follow: next })
    setError(!ok)
    if (!ok) setPending(null)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Sport" onBack={onBack} />
      {error && (
        <p role="status" className="rounded-md bg-urgent-soft px-3 py-2 text-label text-urgent">
          Speichern hat nicht geklappt. Prüf die Verbindung.
        </p>
      )}
      <p className="text-label text-ink-muted">
        Gilt für euch beide und die Wand. Dort stehen die Spiele von zwei Stunden vor Beginn bis anderthalb Stunden nach dem Ende.
      </p>
      {GROUPS.map((g) => (
        <section key={g.title} className="hb-tile hb-tile-static gap-3 p-4">
          <h3 className="font-display text-[18px] font-semibold text-ink">{g.title}</h3>
          {g.items.map((i) => (
            <Toggle key={i.key} label={i.label} checked={current.includes(i.key)} onChange={(on) => toggle(i.key, on)} />
          ))}
          {g.items[0].key === 'turnier' && <p className="text-label text-ink-muted">Nach dem Einschalten erscheinen die Spiele innerhalb von sechs Stunden.</p>}
        </section>
      ))}
      <section className="hb-tile hb-tile-static gap-3 p-4">
        <h3 className="font-display text-[18px] font-semibold text-ink">Dart</h3>
        <Toggle label="PDC-Turniere" checked={enabled?.has('dart') ?? false} onChange={async (on) => setError(!(await setModuleEnabled('dart', on)))} />
        <p className="text-label text-ink-muted">An der Wand abends ab 16 Uhr, am Wochenende auch nachmittags.</p>
      </section>
      <p className="text-label text-ink-muted">
        Daten: ESPN (Fußball), 2. Basketball Bundesliga, FIBA, Wikipedia und Sport1 (Handball und Eishockey), TheSportsDB (Dart), Sender von
        fussballgucken.info. Fußball, ProA, Handball und Eishockey laufen jede Minute mit, Basketball-Länderspiele mit etwa fünf Minuten Verzug. Welcher Sender
        ein Fußballspiel zeigt, steht oft erst wenige Tage vorher fest. Du kannst ihn im Spiel auch selbst wählen.
      </p>
    </div>
  )
}
