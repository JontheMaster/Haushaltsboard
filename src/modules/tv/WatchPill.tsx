import { Check, Tv } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { useEnabledModules } from '../useModules'
import { sendTv, useTvCommand, type TvType } from './Playstation'

/**
 * „Schauen“ oben rechts in der Kachel (15.12.2026, Wunsch Jonathan: wenig Platz, schick): Fernseher an und den Sender
 * oder Anbieter öffnen (Dart: Sport1 über Joyn; Sport: je nach Spiel). Der Launcher meldet sich erst, wenn der Stream
 * läuft (10 bis 30 s), darum zählt die Pille mit. Eine laufende PS4 stört nicht mehr
 * (Launcher 28.12.2026), das Bild kommt dann nach 36 bis 43 s.
 */
export function WatchPill({ type, payload, app, what }: { type: TvType; payload: Record<string, string>; app: string; what: string }) {
  const enabled = useEnabledModules()
  const [id, setId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const cmd = useTvCommand(id)
  const ok = cmd?.status === 'ok'
  const bad = failed || cmd?.status === 'error' || cmd?.status === 'expired' || cmd?.status === 'timeout'
  const done = ok || bad
  // Rückmeldung stehen lassen (15 s, wenn noch etwas zu tun ist), dann wieder der Knopf
  const plain = ok && (!cmd?.playback || cmd.playback === 'playing')
  useEffect(() => {
    if (!done) return
    const t = setTimeout(
      () => {
        setId(null)
        setFailed(false)
      },
      plain ? 10_000 : 15_000,
    )
    return () => clearTimeout(t)
  }, [done, plain])
  if (!enabled?.has('fernseher')) return null
  const busy = !!cmd && !done
  // watch_title: was die App getan hat (der Launcher drückt nie selbst OK)
  const pb = ok && cmd?.playback !== 'playing' ? cmd?.playback : undefined
  const label = ok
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
  const hint = bad
    ? cmd?.status === 'error'
      ? (cmd.error ?? 'Der Fernseher meldet einen Fehler.')
      : 'Keine Rückmeldung vom Fernseher.'
    : cmd?.status === 'delivered'
      ? `${app} startet, dauert bis zu einer Minute.`
      : pb
        ? pb === 'browser'
          ? 'Der Browser am Fernseher ist offen. Bleibt die Seite leer, geht es dort nicht.'
          : payload.provider === 'prime'
            ? 'Profil und Spiel am Fernseher wählen.'
            : 'Spiel am Fernseher wählen.'
        : undefined
  // was jetzt zu tun ist, muss lesbar dastehen (am Handy gibt es keinen Tooltip)
  const bubble = bad || pb ? hint : null
  return (
    <span className="hb-watch">
      <button
        type="button"
        className={`hb-dart-watch ${label ? '' : 'is-idle'} ${busy ? 'is-busy' : ''} ${ok ? 'is-ok' : ''} ${bad ? 'is-bad' : ''}`}
        title={hint}
        aria-label={hint ? `${label}. ${hint}` : (label ?? `Schau ${what} auf dem Fernseher`)}
        disabled={busy}
        onClick={async (e) => {
          e.stopPropagation()
          if (busy) return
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
      {bubble && (
        <span className="hb-watch-hint" role="status">
          {bubble}
        </span>
      )}
    </span>
  )
}
