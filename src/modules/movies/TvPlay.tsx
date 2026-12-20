import { Check, Play, Tv } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { usePlaystationSince, useTvCommand } from '../tv/Playstation'
import { useEnabledModules } from '../useModules'
import { playOnTv } from './movieStore'

// Film oder Serie am Fernseher öffnen (Wunsch Jonathan 20.12.2026), wie „Jetzt schauen“ beim Dart:
// Function `movies` sucht den Dienst aus euren Abos und legt den Befehl watch_title ab, der Launcher öffnet die App.

type Play = {
  /** Knopf zeigen? (Modul Fernseher an) */
  available: boolean
  busy: boolean
  ok: boolean
  bad: boolean
  /** kurzer Text am Knopf, null = Ruhezustand */
  label: string | null
  /** längerer Hinweis (Fehler, Leihen, PlayStation) */
  hint: string | undefined
  start: () => void
}

function useTvPlay(movieId: string | null, service: string | null): Play {
  const enabled = useEnabledModules()
  const psSince = usePlaystationSince()
  const [id, setId] = useState<string | null>(null)
  const [service2, setService2] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const [psWarn, setPsWarn] = useState(false)
  const [sending, setSending] = useState(false)
  const cmd = useTvCommand(id)
  const ok = cmd?.status === 'ok'
  const bad = !!failed || cmd?.status === 'error' || cmd?.status === 'expired' || cmd?.status === 'timeout'
  const done = ok || bad
  // Rückmeldung 10 s stehen lassen (Fehler mit Text 15 s), dann wieder der Knopf
  useEffect(() => {
    if (!done && !psWarn) return
    const t = setTimeout(
      () => {
        setId(null)
        setFailed(null)
        setPsWarn(false)
      },
      failed ? 15_000 : 10_000,
    )
    return () => clearTimeout(t)
  }, [done, psWarn, failed])
  const busy = sending || (!!cmd && !done)
  const label = psWarn ? 'Erst PS aus' : ok ? 'Läuft' : bad ? 'Klappt nicht' : cmd?.status === 'delivered' ? `${cmd.waitedS ?? 0} s` : busy ? 'Weckt …' : null
  const hint = psWarn
    ? 'Die PlayStation ist an und holt sich den Fernseher zurück.'
    : failed
      ? failed
      : bad
        ? cmd?.status === 'error'
          ? `Fernseher: ${cmd.error ?? 'Fehler'}`
          : 'Keine Rückmeldung vom Fernseher.'
        : cmd?.status === 'delivered'
          ? `${service2 ?? 'Die App'} startet, das dauert bis zu einer Minute.`
          : undefined
  return {
    available: !!enabled?.has('fernseher') && !!movieId,
    busy,
    ok,
    bad: bad || psWarn,
    label,
    hint,
    start: async () => {
      if (busy || !movieId) return
      if (psSince && !psWarn) return setPsWarn(true)
      setPsWarn(false)
      setFailed(null)
      setSending(true)
      const r = await playOnTv(movieId, service)
      setSending(false)
      if (r.ok && r.command_id) {
        setService2(r.service ?? null)
        setId(r.command_id)
      } else setFailed(r.message)
    },
  }
}

/** Runder Fernseher-Knopf (Karte „Filmabend“, Kachel „Unsere Serie“); zeigt Text nur beim Starten und danach */
export function TvPlayRound({ movieId, service = null, what }: { movieId: string | null; service?: string | null; what: string }) {
  const p = useTvPlay(movieId, service)
  if (!p.available) return null
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        className={`hb-dart-watch ${p.label ? '' : 'is-idle'} ${p.busy ? 'is-busy' : ''} ${p.ok ? 'is-ok' : ''} ${p.bad ? 'is-bad' : ''}`}
        title={p.hint}
        aria-label={p.hint ? `${p.label}. ${p.hint}` : (p.label ?? `${what} auf dem Fernseher`)}
        disabled={p.busy}
        onClick={(e) => {
          e.stopPropagation()
          p.start()
        }}
      >
        <span className="hb-dart-watch-icon">
          <Icon icon={p.ok ? Check : Tv} size={p.label ? 15 : 18} />
        </span>
        {p.label && <span>{p.label}</span>}
      </button>
    </span>
  )
}

/** Großer Knopf (Filmkarte, Bereich Serien): „Nächste Folge“ / „Am Fernseher starten“, Hinweis darunter */
export function TvPlayButton({
  movieId,
  service = null,
  children,
  size,
  variant = 'primary',
}: {
  movieId: string
  service?: string | null
  children: string
  size?: 'lg'
  variant?: 'primary' | 'default'
}) {
  const p = useTvPlay(movieId, service)
  if (!p.available) return null
  return (
    <span className="flex flex-col gap-1">
      <Button variant={variant} size={size} icon={<Icon icon={p.ok ? Check : p.busy ? Tv : Play} size={size ? 20 : 18} />} onClick={p.start} disabled={p.busy}>
        {p.label ?? children}
      </Button>
      {p.hint && <span className={`text-label ${p.bad ? 'text-urgent' : 'text-ink-muted'}`}>{p.hint}</span>}
    </span>
  )
}
