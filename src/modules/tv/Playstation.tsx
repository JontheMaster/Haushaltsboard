import { Gamepad2, Power, Tv } from 'lucide-react'
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { PageHeader } from '../../components/PageHeader'
import { supabase } from '../../lib/supabase'
import { berlinHHMM, useNow } from '../../lib/time'
import { setModuleConfig, useEnabledModules, useModuleConfig } from '../useModules'
import type { Watch } from '../../../supabase/functions/_shared/tvWatch'
import { tvFront, type Front, type Live } from '../../../supabase/functions/_shared/tvFront'
import { Toggle } from '../../components/Toggle'
import { ChannelSettings } from './Channels'

// PlayStation-Modus (Wunsch Jonathan 14.12.2026, docs/fernseher-steuerung.md): Board legt Befehle ab (RPC tv_request),
// der Fernseh-Launcher holt sie über die Edge Function `tv` und meldet den Stand zurück (tv_state, Realtime).

type TvState = {
  playstation: string | null
  screen: string | null
  foreground: string | null
  playstation_since: string | null
  updated_at: string
  /** Film oder Serie, die gerade am Fernseher läuft (Kinomodus) */
  watch: Watch | null
  /** Live-Sendung, die über das Board gestartet wurde (Dart, Sport) */
  live: Live | null
  /** was der Launcher schon kann, z. B. notice */
  supports: string[]
}
type TvCommand = {
  id: string
  type: string
  created_at: string
  delivered_at: string | null
  acked_at: string | null
  ok: boolean | null
  error: string | null
  /** Stand beim ack; bei watch_title `playback` = was die App getan hat (Launcher 20.12.2026) */
  state: { playback?: Playback } | null
}

/** watch_title: playing = läuft, title_page = Titelseite offen, search = Suche offen, app_only = nur die App, browser = Browser ist offen (Seite kann leer sein) */
export type Playback = 'playing' | 'title_page' | 'search' | 'app_only' | 'browser'

export type TvType = 'playstation' | 'power_on' | 'watch_live' | 'watch_title'

/** PS4-Anzeige höchstens so lange, falls der Fernseher das Ausschalten nicht meldet */
const MAX_ON_HOURS = 8

let state: { tv: TvState | null; commands: TvCommand[] } = { tv: null, commands: [] }
const listeners = new Set<() => void>()
let started = false

function load() {
  Promise.all([
    supabase.from('tv_state').select('playstation, screen, foreground, playstation_since, updated_at, watch, live, supports').eq('id', 1).maybeSingle(),
    supabase.from('tv_commands').select('id, type, created_at, delivered_at, acked_at, ok, error, state').neq('type', 'notice').order('created_at', { ascending: false }).limit(5),
  ]).then(([s, c]) => {
    state = { tv: (s.data as unknown as TvState | null) ?? null, commands: (c.data as TvCommand[] | null) ?? [] }
    listeners.forEach((l) => l())
  })
}

function start() {
  if (started) return
  started = true
  load()
  supabase
    .channel('tv-state')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tv_state' }, load)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tv_commands' }, load)
    .subscribe()
}

export function useTv() {
  useEffect(start, [])
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/** Befehl an den Fernseher schicken (RPC tv_request); liefert die id oder null bei Fehler */
export async function sendTv(type: TvType, payload?: Record<string, string>): Promise<string | null> {
  const { data, error } = await supabase.rpc('tv_request', { p_type: type, p_source: 'app', ...(payload ? { p_payload: payload } : {}) })
  load()
  return error ? null : (data as string)
}

/**
 * So lange wartet das Board nach dem Abholen auf die Rückmeldung. Der Launcher meldet sich bei watch_live erst,
 * wenn der Stream läuft: Joyn offen ca. 10 s, Kaltstart knapp 30 s; Fehler kommen spätestens nach ca. 56 s
 * (gemessen 28.12.2026). Darum nicht verkürzen.
 */
const ACK_WAIT_MS = 60_000

export type TvCommandStatus = 'waiting' | 'delivered' | 'ok' | 'error' | 'expired' | 'timeout'

/** Stand eines eben geschickten Befehls (aus den letzten 5); `waitedS` = Sekunden seit dem Abholen */
export function useTvCommand(id: string | null): { status: TvCommandStatus; error?: string; waitedS?: number; playback?: Playback } | null {
  const { commands } = useTv()
  const now = useNow(1_000).getTime()
  if (!id) return null
  const c = commands.find((x) => x.id === id)
  if (!c) return { status: 'waiting' }
  if (c.acked_at) return c.ok ? { status: 'ok', playback: c.state?.playback } : { status: 'error', error: c.error ?? undefined }
  if (c.delivered_at) {
    const waited = now - Date.parse(c.delivered_at)
    return waited > ACK_WAIT_MS ? { status: 'timeout' } : { status: 'delivered', waitedS: Math.max(0, Math.round(waited / 1000)) }
  }
  return now - Date.parse(c.created_at) > 60_000 ? { status: 'expired' } : { status: 'waiting' }
}

/** Läuft die PlayStation gerade? (Modul an, Stand „on“, nicht älter als MAX_ON_HOURS) */
export function usePlaystationSince(): string | null {
  const enabled = useEnabledModules()
  const { tv } = useTv()
  const now = useNow(60_000).getTime()
  if (!enabled?.has('fernseher') || tv?.playstation !== 'on' || !tv.playstation_since) return null
  return now - Date.parse(tv.playstation_since) < MAX_ON_HOURS * 3600_000 ? tv.playstation_since : null
}

/**
 * Was ist gerade am Fernseher zu sehen (Wunsch Jonathan 28.12.2026)? Bestimmt das Symbol unten links: Controller, Dartscheibe
 * oder Fernseher; Film und Serie kommen aus useCinema. Vorschau im Browser: ?tv=dart, ?tv=tv oder ?tv=ps
 */
export function useTvFront(): Front | null {
  const enabled = useEnabledModules()
  const { tv } = useTv()
  const now = useNow(30_000).getTime()
  const preview = new URLSearchParams(location.search).get('tv')
  if (preview === 'dart' || preview === 'tv' || preview === 'ps') {
    const at = new Date(now).toISOString()
    return { kind: preview, since: at, over: at }
  }
  return enabled?.has('fernseher') ? tvFront(tv, now) : null
}

/**
 * Kleiner gezeichneter PS4-Controller unten links an Wand und Handy, solange die PlayStation läuft (Wunsch Jonathan
 * 14.12.2026: wie der Ast, an derselben Stelle; PlayStation geht vor, der Ast wartet so lange). Wächst herein, rüttelt
 * einmal, die Leuchtleiste glimmt ganz leise. Ohne Text (Wunsch Jonathan), die Uhrzeit steht nur im Vorlese-Text.
 */
export function PlaystationCorner({ variant, hidden = false }: { variant: 'wall' | 'phone'; hidden?: boolean }) {
  const front = useTvFront()
  const on = front?.kind === 'ps' ? front.since : null
  // läuft danach ein Film, sitzt dort das Popcorn
  const since = hidden ? null : on
  // nach dem Ausschalten noch kurz da, damit er ausblenden kann
  const [shown, setShown] = useState<string | null>(since)
  useEffect(() => {
    if (since) return setShown(since)
    const t = setTimeout(() => setShown(null), 600)
    return () => clearTimeout(t)
  }, [since])
  // Handy: erst über der Reiterleiste anfangen (wie der Ast)
  const [bottom, setBottom] = useState<number | undefined>(undefined)
  useLayoutEffect(() => {
    if (variant !== 'phone' || !shown) return
    const bar = document.querySelector('.hb-tabbar')
    const measure = () => setBottom(bar ? bar.getBoundingClientRect().height : undefined)
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [variant, shown])
  if (!shown) return null
  return (
    <div
      className={`hb-ps is-${variant} ${since ? '' : 'is-leaving'}`}
      style={bottom !== undefined ? { bottom } : undefined}
      role="status"
      aria-label={`PlayStation läuft seit ${berlinHHMM(shown)}`}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <g className="hb-ps-body">
          {/* Gehäuse mit zwei Griffen */}
          <path d="M18 66 C 20 54, 32 50, 43 52 L 77 52 C 88 50, 100 54, 102 66 L 109 94 C 111 106, 99 113, 90 104 L 82 94 L 38 94 L 30 104 C 21 113, 9 106, 11 94 Z" />
          {/* Touchpad */}
          <rect x="46" y="57" width="28" height="15" rx="3" className="hb-ps-pad" />
          {/* Sticks */}
          <circle cx="44" cy="83" r="6.5" className="hb-ps-stick" />
          <circle cx="76" cy="83" r="6.5" className="hb-ps-stick" />
          {/* Steuerkreuz */}
          <path d="M26 64 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4 v-4 h4 z" className="hb-ps-dpad" />
        </g>
        {/* Tasten in den bekannten Farben */}
        <g className="hb-ps-buttons">
          <path d="M92 60.5 l3.2 5.4 h-6.4 z" className="is-triangle" />
          <circle cx="98.5" cy="70" r="3" className="is-circle" />
          <path d="M89.6 76.6 l4.8 4.8 M94.4 76.6 l-4.8 4.8" className="is-cross" />
          <rect x="82.6" y="67.2" width="5.6" height="5.6" rx="0.6" className="is-square" />
        </g>
        {/* Leuchtleiste oben, glimmt leise */}
        <rect x="46" y="48.5" width="28" height="3.6" rx="1.8" className="hb-ps-light" />
      </svg>
    </div>
  )
}

const TYPE_LABEL: Record<string, string> = { playstation: 'PlayStation', power_on: 'Fernseher an', watch_live: 'Live schauen', watch_title: 'Titel öffnen' }

function commandStatus(c: TvCommand, now: number): string {
  if (c.acked_at) return c.ok ? 'hat geklappt' : `Fehler: ${c.error ?? 'unbekannt'}`
  if (c.delivered_at) return now - Date.parse(c.delivered_at) > ACK_WAIT_MS ? 'abgeholt, keine Rückmeldung' : 'vom Fernseher abgeholt'
  return now - Date.parse(c.created_at) > 60_000 ? 'nicht abgeholt (verfallen)' : 'wartet auf den Fernseher'
}

/** Alle Funktionen → Fernseher: Knöpfe, Stand und letzte Befehle */
export function TvSettings({ onBack }: { onBack: () => void }) {
  const { tv, commands } = useTv()
  const since = usePlaystationSince()
  const now = useNow(5_000).getTime()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const send = async (type: 'playstation' | 'power_on') => {
    setBusy(true)
    const id = await sendTv(type)
    setBusy(false)
    setMessage(!id ? 'Hat nicht geklappt.' : type === 'playstation' ? 'Unterwegs zum Fernseher.' : 'Fernseher wird eingeschaltet.')
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Fernseher" onBack={onBack} />
      <section className="hb-tile hb-tile-static gap-3">
        <p className="text-body text-ink">
          {since ? (
            <>
              PlayStation läuft seit <b>{berlinHHMM(since)}</b>.
            </>
          ) : (
            'PlayStation ist aus.'
          )}
          {tv?.updated_at ? <span className="text-ink-muted"> Stand vom Fernseher: {berlinHHMM(tv.updated_at)}</span> : null}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon={<Icon icon={Gamepad2} size={20} />} disabled={busy} onClick={() => send('playstation')}>
            Starte PlayStation
          </Button>
          <Button variant="ghost" icon={<Icon icon={Power} size={20} />} disabled={busy} onClick={() => send('power_on')}>
            Schalte Fernseher ein
          </Button>
        </div>
        {message && <p className="text-label text-ink-muted">{message}</p>}
        <p className="text-label text-ink-muted">
          Der Fernseher geht an und schaltet auf die PlayStation. Die PS4 selbst schaltest du am Controller ein. Per Alexa: „Alexa, sag unserem Haushalt, es ist
          Zeit für Playstation“. Solange sie läuft, steht unten rechts an Wand und Handy ein kleiner Hinweis.
        </p>
      </section>
      <NoticeSettings supports={tv?.supports ?? []} />
      <ChannelSettings />
      {commands.length > 0 && (
        <section className="hb-tile hb-tile-static gap-2">
          <h3 className="flex items-center gap-2 font-semibold text-ink">
            <Icon icon={Tv} size={18} /> Letzte Befehle
          </h3>
          {commands.map((c) => (
            <p key={c.id} className="text-label text-ink">
              {berlinHHMM(c.created_at)} · {TYPE_LABEL[c.type] ?? c.type} · <span className="text-ink-muted">{commandStatus(c, now)}</span>
            </p>
          ))}
        </section>
      )}
    </div>
  )
}

const NOTICE_DEFAULTS = { notices: {} as Record<string, boolean>, notice_wake: true }
const NOTICES = [
  { key: 'timer', label: 'Timer ist fertig' },
  { key: 'leave', label: 'Jemand muss bald los' },
  { key: 'drive', label: 'Jemand ist gleich zuhause' },
]

/** Hinweise am Fernseher (Wunsch Jonathan 28.12.2026): die Datenbank schickt sie (private.tv_notice), der Launcher blendet sie ein */
function NoticeSettings({ supports }: { supports: string[] }) {
  const cfg = useModuleConfig('fernseher', NOTICE_DEFAULTS)
  const on = (key: string) => cfg.notices[key] !== false
  return (
    <section className="hb-tile hb-tile-static gap-3">
      <h3 className="font-semibold text-ink">Hinweise am Fernseher</h3>
      {!supports.includes('notice') && (
        <p className="text-label text-ink-muted">Der Fernseher kann das noch nicht. Es geht los, sobald der Launcher aktualisiert ist.</p>
      )}
      {NOTICES.map((n) => (
        <Toggle key={n.key} label={n.label} checked={on(n.key)} onChange={(v) => setModuleConfig('fernseher', { notices: { ...cfg.notices, [n.key]: v } })} />
      ))}
      {on('timer') && (
        <Toggle label="Für Timer kurz einschalten" checked={cfg.notice_wake !== false} onChange={(v) => setModuleConfig('fernseher', { notice_wake: v })} />
      )}
      <p className="text-label text-ink-muted">
        Ist der Fernseher aus, weckt ihn nur ein fertiger Timer. Nach etwa 3 Minuten geht er von selbst wieder aus. Nachts bleibt er aus. „Jemand muss bald
        los“ gilt nur für Personen, die die Mitteilung „Losgehen“ eingeschaltet haben.
      </p>
    </section>
  )
}
