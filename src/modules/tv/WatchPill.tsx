import { Check, Tv } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { useEnabledModules } from '../useModules'
import { sendTv, usePlaystationSince, useTvCommand, type TvType } from './Playstation'

/**
 * „Schauen“ oben rechts in der Kachel (15.12.2026, Wunsch Jonathan: wenig Platz, schick): Fernseher an und den Sender
 * oder Anbieter öffnen (Dart: Sport1 über Joyn; Sport: je nach Spiel). Der Launcher meldet sich erst, wenn der Stream
 * läuft (ca. 37 s), darum zählt die Pille mit. Läuft die PS4, holt sie sich per HDMI-CEC den Bildschirm zurück: dann ein
 * Hinweis statt des Befehls.
 */
export function WatchPill({ type, payload, app, what }: { type: TvType; payload: Record<string, string>; app: string; what: string }) {
  const enabled = useEnabledModules()
  const psSince = usePlaystationSince()
  const [id, setId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [psWarn, setPsWarn] = useState(false)
  const cmd = useTvCommand(id)
  const ok = cmd?.status === 'ok'
  const bad = failed || cmd?.status === 'error' || cmd?.status === 'expired' || cmd?.status === 'timeout'
  const done = ok || bad
  // Rückmeldung 10 s stehen lassen, dann wieder der Knopf
  useEffect(() => {
    if (!done && !psWarn) return
    const t = setTimeout(() => {
      setId(null)
      setFailed(false)
      setPsWarn(false)
    }, 10_000)
    return () => clearTimeout(t)
  }, [done, psWarn])
  if (!enabled?.has('fernseher')) return null
  const busy = !!cmd && !done
  // watch_title: was die App getan hat (der Launcher drückt nie selbst OK)
  const pb = ok && cmd?.playback !== 'playing' ? cmd?.playback : undefined
  const label = psWarn
    ? 'Erst PS aus'
    : ok
      ? !pb
        ? 'Läuft'
        : pb === 'title_page'
          ? 'OK drücken'
          : pb === 'browser'
            ? 'Im Browser'
            : 'Spiel wählen'
      : bad
        ? 'Klappt nicht'
        : cmd?.status === 'delivered'
          ? `${cmd.waitedS ?? 0} s`
          : cmd
            ? 'Weckt …'
            : null
  const hint = psWarn
    ? 'Die PlayStation ist an und holt sich den Fernseher zurück.'
    : bad
      ? cmd?.status === 'error'
        ? `Fernseher: ${cmd.error ?? 'Fehler'}`
        : 'Keine Rückmeldung vom Fernseher.'
      : cmd?.status === 'delivered'
        ? `${app} startet, dauert bis zu einer Minute.`
        : pb
          ? `${app} ist offen, das Spiel bitte dort auswählen.`
          : undefined
  return (
    <button
      type="button"
      className={`hb-dart-watch ${label ? '' : 'is-idle'} ${busy ? 'is-busy' : ''} ${ok ? 'is-ok' : ''} ${bad || psWarn ? 'is-bad' : ''}`}
      title={hint}
      aria-label={hint ? `${label}. ${hint}` : (label ?? `Schau ${what} auf dem Fernseher`)}
      disabled={busy}
      onClick={async (e) => {
        e.stopPropagation()
        if (busy) return
        if (psSince && !psWarn) return setPsWarn(true)
        setPsWarn(false)
        setFailed(false)
        const next = await sendTv(type, payload)
        if (next) setId(next)
        else setFailed(true)
      }}
    >
      <span className="hb-dart-watch-icon">
        <Icon icon={ok ? Check : Tv} size={label ? 15 : 18} />
      </span>
      {label && <span>{label}</span>}
    </button>
  )
}
