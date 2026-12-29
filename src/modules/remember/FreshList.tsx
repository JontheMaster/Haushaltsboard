import { Check } from 'lucide-react'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { useToday } from '../../lib/time'
import { iconOf } from '../nfc/nfcStore'
import { freshIcon } from './foodIcon'
import { freshText, isDue } from './logic'
import { markGone, useRemember } from './rememberStore'

/** Alles, was gerade da oder offen ist, das Dringendste zuerst; „Aufgegessen“ nimmt es überall weg */
export function FreshList() {
  const { fresh, loaded } = useRemember()
  const today = useToday()
  const [failed, setFailed] = useState(false)
  if (loaded && !fresh.length) return <p className="text-body text-ink-muted">Gerade ist nichts gemerkt.</p>
  return (
    <>
      <ul className="hb-fresh-list">
        {fresh.map((f) => (
          <li key={f.id} className={isDue(f.warn_on, today) ? 'is-due' : ''}>
            <span className="hb-remember-dot">
              <Icon icon={iconOf(freshIcon(f))} size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b>{f.label}</b>
              <span className="hb-fresh-sub">
                {f.state === 'offen' ? 'Offen, ' : ''}
                {freshText(f.expires_on, today)}
              </span>
            </span>
            <button type="button" className="hb-remember-btn" onClick={async () => setFailed(!(await markGone(f.id)))}>
              <Icon icon={Check} size={18} />
              Aufgegessen
            </button>
          </li>
        ))}
      </ul>
      {failed && <p className="text-label text-urgent">Hat nicht geklappt, bitte nochmal versuchen.</p>}
    </>
  )
}
